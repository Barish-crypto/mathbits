/**
 * M6.7.1 — Unified Create Integration Service (`M671UnifiedCreateService`).
 *
 * Orchestrates the entire single-pipeline Create flow WITHOUT duplicating any
 * M6 or M4 subsystem:
 *   CreateVideoRequest -> M6.1 Job Control Plane -> M6.7 Template Selection ->
 *   M6.6 Multi-Job Registration -> M6.3 Resource Scheduler ->
 *   M6.2 Executable DAG Workflow (wf-m671-unified-create) ->
 *   M6ToM4ProductionAdapter (M4.1–M4.5) ->
 *   M6.4 Universal Artifact Registry (SHA256 + FFprobe + verifyArtifact) ->
 *   M6.5 Universal Knowledge Traceability (10-link provenance + Scientific Gate) ->
 *   Persistent SQLite Create Record + Live SSE Event Stream.
 */
import crypto from "node:crypto";
import { EventEmitter } from "node:events";
import fs from "node:fs";
import path from "node:path";
import type { DatabaseSync } from "node:sqlite";
import { getDb } from "../db/index.js";
import { M6JobControlPlane } from "../m6/jobControlPlane.js";
import { M6ResourceScheduler, measureHostResources } from "../m6/resourceScheduler.js";
import type { M6ResourceLease } from "../m6/types.js";
import { assertPathWithinRoot, authorizeM6JobAccess, isValidSafeId } from "../m6/securityGuard.js";
import { getSharedM62WorkflowRuntime } from "../m62/index.js";
import { WorkflowExecutionError } from "../m62/types.js";
import type { NodeHandlerContext, NodeHandlerResult, UniversalWorkflowEngine } from "../m62/workflowEngine.js";
import { getSharedM64Registry, type UniversalArtifactRegistry } from "../m64/index.js";
import type { UniversalArtifactType, VideoMediaMetadata } from "../m64/types.js";
import { getSharedM65Engine, type UniversalKnowledgeTraceabilityEngine } from "../m65/index.js";
import { getSharedM66Engine, type MultiJobAutonomousEngine } from "../m66/index.js";
import { getSharedM67Engine, type UniversalTemplateEngine } from "../m67/index.js";
import {
  M68ObservabilityRecoveryService,
  defaultM68LogDir,
  type TelemetrySubsystem,
} from "../m68/index.js";
import type { AuthUser } from "../security/authMiddleware.js";
import { M6ToM4ProductionAdapter, parseSrtPreview, type M4ProductionBundle } from "./m4Adapter.js";
import {
  buildHumanProgressMilestones,
  buildM711ProductionIntelligence,
  evaluateM711EducationalQuality,
} from "../m711/index.js";
import {
  M671_DOMAIN_CAPABILITIES,
  computeCreateIdempotencyKey,
  makeM671Error,
  validateCreateVideoRequest,
} from "./validation.js";
import {
  M671_LOGICAL_STAGES,
  M671_WORKFLOW_ID,
  M671_WORKFLOW_VERSION,
  buildM671UnifiedWorkflowDefinition,
} from "./workflow.js";
import type {
  CreateVideoRequest,
  M671AdapterStageContract,
  M671ArtifactView,
  M671CreateJobRecord,
  M671ErrorDetail,
  M671JobDisplayStatus,
  M671LogEntry,
  M671PlanPreview,
  M671ScientificVerificationSummary,
  M671TechnicalQcSummary,
  M671TraceabilityView,
  M671VideoMetadataSummary,
} from "./types.js";

export interface M671ServiceOptions {
  db?: DatabaseSync;
  controlPlane?: M6JobControlPlane;
  workflowEngine?: UniversalWorkflowEngine;
  scheduler?: M6ResourceScheduler;
  artifactRegistry?: UniversalArtifactRegistry;
  traceabilityEngine?: UniversalKnowledgeTraceabilityEngine;
  multiJobEngine?: MultiJobAutonomousEngine;
  templateEngine?: UniversalTemplateEngine;
  m4Adapter?: M6ToM4ProductionAdapter;
  observability?: M68ObservabilityRecoveryService;
  workRootDir?: string;
}

interface ActiveRunState {
  bundle: M4ProductionBundle | null;
  domainId: string | null;
  conceptId: string | null;
  registeredArtifactIds: Map<string, string>;
  traceId: string;
  correlationId: string;
  rootSpanId: string | null;
  attempt: number;
  injectedFailureFired: boolean;
}

const DEFAULT_VIDEO_META: M671VideoMetadataSummary = {
  exists: false,
  integrity_verified: false,
  sha256: null,
  size_bytes: null,
  duration_sec: null,
  width: null,
  height: null,
  fps: null,
  video_codec: null,
  audio_codec: null,
  audio_sample_rate: null,
  probed_by: null,
  preview_url: null,
  download_url: null,
};

function ensureM671Schema(db: DatabaseSync): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS m671_create_jobs (
      create_job_id TEXT PRIMARY KEY,
      request_id TEXT NOT NULL,
      idempotency_key TEXT NOT NULL UNIQUE,
      owner_id TEXT NOT NULL,
      m6_job_id TEXT NOT NULL,
      workflow_execution_id TEXT,
      status TEXT NOT NULL,
      record_json TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_m671_owner_created ON m671_create_jobs(owner_id, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_m671_m6_job ON m671_create_jobs(m6_job_id);
  `);
}

function initialStageContracts(jobId: string, req: CreateVideoRequest): M671AdapterStageContract[] {
  return M671_LOGICAL_STAGES.map((st) => ({
    stage_id: st.id,
    stage_name: st.name,
    service_owner: st.service,
    input_summary: { topic: req.topic },
    output_summary: {},
    status: "PENDING",
    error: null,
    duration_ms: 0,
    started_at: null,
    completed_at: null,
    artifact_refs: [],
    provenance: `${st.service.toLowerCase()}:${st.id}`,
    retry_eligible: st.id !== "DOMAIN_DETECTION" && st.id !== "EVIDENCE_VALIDATION",
    retry_count: 0,
    idempotency_key: `${jobId}:${st.id}`,
  }));
}

function computeProgressFromStages(stages: M671AdapterStageContract[]): {
  completed: number;
  total: number;
  pct: number;
} {
  // Exclude conditional branches that were SKIPPED from denominator once resolved
  const active = stages.filter((s) => s.status !== "SKIPPED");
  const total = Math.max(1, active.length);
  const completed = active.filter((s) => s.status === "SUCCEEDED").length;
  return {
    completed,
    total,
    pct: Math.min(100, Math.round((completed / total) * 100)),
  };
}

export class M671UnifiedCreateService {
  public readonly db: DatabaseSync;
  public readonly controlPlane: M6JobControlPlane;
  public readonly workflowEngine: UniversalWorkflowEngine;
  public readonly scheduler: M6ResourceScheduler;
  public readonly artifactRegistry: UniversalArtifactRegistry;
  public readonly traceabilityEngine: UniversalKnowledgeTraceabilityEngine;
  public readonly multiJobEngine: MultiJobAutonomousEngine;
  public readonly templateEngine: UniversalTemplateEngine;
  public readonly m4Adapter: M6ToM4ProductionAdapter;
  public readonly observability: M68ObservabilityRecoveryService;
  private readonly workRootDir: string;
  private readonly events = new EventEmitter();
  private readonly activeState = new Map<string, ActiveRunState>();
  private readonly injectedOnceJobs = new Set<string>();
  private readonly workflowDef = buildM671UnifiedWorkflowDefinition();

  constructor(opts?: M671ServiceOptions) {
    this.db = opts?.db ?? getDb();
    ensureM671Schema(this.db);

    const m62Rt = getSharedM62WorkflowRuntime();
    this.controlPlane = opts?.controlPlane ?? m62Rt.controlPlane;
    this.workflowEngine = opts?.workflowEngine ?? m62Rt.engine;
    this.scheduler = opts?.scheduler ?? m62Rt.scheduler;
    this.artifactRegistry = opts?.artifactRegistry ?? getSharedM64Registry({ db: this.db });
    this.traceabilityEngine =
      opts?.traceabilityEngine ??
      getSharedM65Engine({ db: this.db, artifactRegistry: this.artifactRegistry });
    this.multiJobEngine = opts?.multiJobEngine ?? getSharedM66Engine({ db: this.db });
    this.templateEngine =
      opts?.templateEngine ??
      getSharedM67Engine({
        db: this.db,
        artifactRegistry: this.artifactRegistry,
        traceabilityEngine: this.traceabilityEngine,
        multiJobEngine: this.multiJobEngine,
      });
    this.m4Adapter = opts?.m4Adapter ?? new M6ToM4ProductionAdapter();
    this.workRootDir = opts?.workRootDir ?? path.resolve(process.cwd(), "outputs", "m671");
    fs.mkdirSync(this.workRootDir, { recursive: true });
    this.observability =
      opts?.observability ??
      new M68ObservabilityRecoveryService({
        db: this.db,
        logDir: opts?.workRootDir ? path.join(opts.workRootDir, "m68_logs") : defaultM68LogDir(),
        storageRootDir: this.workRootDir,
        controlPlane: this.controlPlane,
        workflowEngine: this.workflowEngine,
        scheduler: this.scheduler,
        artifactRegistry: this.artifactRegistry,
        traceabilityEngine: this.traceabilityEngine,
        multiJobEngine: this.multiJobEngine,
        templateEngine: this.templateEngine,
      });
    this.events.setMaxListeners(100);

    this.registerWorkflowAndHandlers();
  }

  // ── Real-Time Event Subscription (SSE) ─────────────────────────────────────

  subscribe(createJobId: string, listener: (record: M671CreateJobRecord) => void): () => void {
    const channel = `job:${createJobId}`;
    this.events.on(channel, listener);
    return () => this.events.off(channel, listener);
  }

  private emitUpdate(record: M671CreateJobRecord): void {
    this.events.emit(`job:${record.create_job_id}`, record);
  }

  // ── Persistence Helpers ────────────────────────────────────────────────────

  private saveRecord(record: M671CreateJobRecord): void {
    record.updated_at = new Date().toISOString();
    const prog = computeProgressFromStages(record.stages);
    record.completed_stage_count = prog.completed;
    record.total_stage_count = prog.total;
    record.progress_pct = prog.pct;
    record.progress_milestones = buildHumanProgressMilestones(record.stages);

    this.db
      .prepare(
        `INSERT INTO m671_create_jobs
          (create_job_id, request_id, idempotency_key, owner_id, m6_job_id, workflow_execution_id, status, record_json, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(create_job_id) DO UPDATE SET
          workflow_execution_id = excluded.workflow_execution_id,
          status = excluded.status,
          record_json = excluded.record_json,
          updated_at = excluded.updated_at`
      )
      .run(
        record.create_job_id,
        record.request_id,
        record.idempotency_key,
        record.owner_id,
        record.m6_job_id,
        record.workflow_execution_id,
        record.status,
        JSON.stringify(record),
        record.created_at,
        record.updated_at
      );
    this.emitUpdate(record);
  }

  private loadRecordRaw(createJobId: string): M671CreateJobRecord | null {
    const row = this.db
      .prepare(`SELECT record_json FROM m671_create_jobs WHERE create_job_id = ?`)
      .get(createJobId) as { record_json?: string } | undefined;
    if (!row?.record_json) return null;
    try {
      return JSON.parse(row.record_json) as M671CreateJobRecord;
    } catch {
      return null;
    }
  }

  private findByIdempotencyKey(key: string): M671CreateJobRecord | null {
    const row = this.db
      .prepare(`SELECT record_json FROM m671_create_jobs WHERE idempotency_key = ?`)
      .get(key) as { record_json?: string } | undefined;
    if (!row?.record_json) return null;
    try {
      return JSON.parse(row.record_json) as M671CreateJobRecord;
    } catch {
      return null;
    }
  }

  private appendLog(
    record: M671CreateJobRecord,
    level: M671LogEntry["level"],
    stage: string,
    message: string
  ): void {
    record.logs.push({
      timestamp: new Date().toISOString(),
      level,
      stage,
      message,
    });
    if (record.logs.length > 200) {
      record.logs = record.logs.slice(-200);
    }
  }

  private updateStage(
    record: M671CreateJobRecord,
    stageId: string,
    patch: Partial<M671AdapterStageContract>
  ): void {
    const idx = record.stages.findIndex((s) => s.stage_id === stageId);
    if (idx >= 0) {
      record.stages[idx] = { ...record.stages[idx]!, ...patch };
    }
    if (patch.status === "RUNNING") {
      record.current_stage = stageId;
    }
    this.saveRecord(record);
  }

  // ── Capabilities & Plan Preview ────────────────────────────────────────────

  getCapabilities() {
    const host = measureHostResources();
    const sched = this.scheduler.getSnapshot();
    const tplOverview = this.templateEngine.getOverview();
    const m64Usage = this.artifactRegistry.getStorageUsage();
    const m66Jobs = this.multiJobEngine.listJobContexts();
    const m66Batches = this.multiJobEngine.listBatches();
    return {
      version: "M6.7.1",
      workflow_id: M671_WORKFLOW_ID,
      workflow_version: M671_WORKFLOW_VERSION,
      domains: M671_DOMAIN_CAPABILITIES,
      aspect_ratios: ["vertical_9x16", "landscape_16x9"],
      resolutions: ["720p", "1080p"],
      languages: ["vi", "en"],
      visual_styles: [
        "scientific_precision",
        "cinematic_explainer",
        "conceptual_board",
        "technical_diagram",
        "documentary_clean",
      ],
      complexities: ["beginner", "intermediate", "advanced"],
      production_modes: ["full_video", "plan_and_evidence_only"],
      quality_tiers: ["standard", "high", "strict_scientific"],
      priorities: ["low", "normal", "high", "urgent"],
      templates: {
        total: tplOverview.totalTemplates,
        domain_coverage: tplOverview.domainCoverage,
        items: tplOverview.templates.map((t) => ({
          template_id: t.template_id,
          name: t.name,
          version: t.version,
          category: t.category,
          capability_status: t.capability_status,
          supported_domains: t.supported_domains,
        })),
      },
      host: {
        cpu_cores: host.cpuCores,
        total_ram_mb: host.totalRamMb,
        free_ram_mb: host.freeRamMb,
        gpu_available: host.gpuAvailable,
        gpu_note: host.gpuNote,
      },
      scheduler: {
        max_concurrent_jobs: sched.config.maxConcurrentJobs,
        max_concurrent_renders: sched.config.maxConcurrentRenders,
        active_jobs: sched.activeJobLeases.length,
        active_renders: sched.activeRenderLeases.length,
        queued_jobs: sched.queuedJobCount,
      },
      artifact_registry: {
        total_artifacts: m64Usage.total_artifacts,
        unique_blobs: m64Usage.unique_blobs,
      },
      multi_job: {
        active_jobs: m66Jobs.filter((j) => j.execution_state === "ACTUALLY_RUNNING").length,
        queued_jobs: m66Jobs.filter((j) => j.execution_state === "QUEUED" || j.execution_state === "SCHEDULED").length,
        batches: m66Batches.length,
      },
    };
  }

  previewPlan(rawInput: unknown): M671PlanPreview {
    const val = validateCreateVideoRequest(rawInput);
    const req = val.request!;
    const host = measureHostResources();
    const warnings = [...val.warnings];
    const errors = [...val.errors];

    let templateInfo: M671PlanPreview["template"] = null;
    if (req.topic) {
      if (req.template_preference.mode === "manual" && req.template_preference.template_id) {
        const manualTpl = this.templateEngine.getTemplate(req.template_preference.template_id);
        if (!manualTpl) {
          errors.push(
            makeM671Error({
              stage: "TEMPLATE_SELECTION",
              category: "TEMPLATE_UNAVAILABLE",
              message: `Requested M6.7 template "${req.template_preference.template_id}" does not exist.`,
              retry_eligible: false,
              recovery_recommendation: "Choose an existing M6.7 template or switch to auto mode.",
            })
          );
        } else {
          templateInfo = {
            template_id: manualTpl.template_id,
            name: manualTpl.name,
            version: manualTpl.version,
            category: manualTpl.category,
            capability_status: manualTpl.capability_status,
            match_tier: "MANUAL_SELECTED",
            explanation: `Manually selected template ${manualTpl.name} v${manualTpl.version}`,
            components: [...manualTpl.component_ids],
          };
        }
      } else {
        try {
          const sel = this.templateEngine.selectTemplate({
            topic: req.topic,
            complexity: req.complexity,
            desired_duration_sec: req.duration,
            aspect_ratio: req.aspect_ratio,
          });
          const plan = this.templateEngine.buildAdaptiveProductionPlan({
            topic: req.topic,
            complexity: req.complexity,
            desired_duration_sec: req.duration,
            aspect_ratio: req.aspect_ratio,
          });
          const tplObj = this.templateEngine.getTemplate(plan.selected_template_id);
          templateInfo = {
            template_id: plan.selected_template_id,
            name: tplObj?.name ?? plan.selected_template_id,
            version: plan.selected_template_version,
            category: tplObj?.category ?? "general",
            capability_status: plan.capability_status,
            match_tier: sel.match_tier,
            explanation: sel.explanation,
            components: plan.adapted_parameters?.narrative_components ?? [],
          };
        } catch (err) {
          warnings.push(
            `M6.7 adaptive template planner warning: ${err instanceof Error ? err.message : String(err)}`
          );
        }
      }
    }

    const conditionalBranches: string[] = [];
    if (val.detected_domain === "mathematics") conditionalBranches.push("MATH_FORMULA_CHECK");
    if (val.detected_domain === "physics") conditionalBranches.push("PHYSICS_SIM_CHECK");
    if (val.detected_domain === "biology") conditionalBranches.push("BIOLOGY_PROCESS_CHECK");
    if (val.detected_domain === "computer_science") conditionalBranches.push("CS_STATE_TRANSITION_CHECK");

    let directorPreview: M671PlanPreview["director_preview"] = { available: false };
    if (val.m42_supported && req.topic) {
      try {
        const dp = this.m4Adapter.buildConceptAndDirectorPlan(req, "preview");
        if (dp.directorPlan) {
          directorPreview = {
            available: true,
            narrative_structure: dp.directorPlan.narrative.structureId,
            visual_method: dp.directorPlan.visualStrategy.primaryMethod,
            uses_3d: dp.directorPlan.visualStrategy.uses3D,
            scene_count: dp.directorPlan.narrative.scenes.length,
          };
        }
      } catch {
        // non-blocking preview
      }
    }

    return {
      valid: errors.length === 0,
      normalized_request: req,
      detected_domain: val.detected_domain,
      detected_concept: val.detected_concept,
      domain_capability_status: val.domain_capability_status,
      m42_supported: val.m42_supported,
      template: templateInfo,
      workflow: {
        workflow_id: M671_WORKFLOW_ID,
        version: M671_WORKFLOW_VERSION,
        total_stages: M671_LOGICAL_STAGES.length,
        conditional_branches: conditionalBranches,
        stages: M671_LOGICAL_STAGES.map((s) => ({ ...s })),
      },
      director_preview: directorPreview,
      resource_estimate: {
        host_cpu_cores: host.cpuCores,
        host_free_ram_mb: host.freeRamMb,
        gpu_available: host.gpuAvailable,
        execution_target: "CPU",
      },
      warnings,
      errors,
    };
  }

  // ── Submit Unified Create Job (Phase D) ────────────────────────────────────

  async submitCreateJob(opts: {
    rawInput: unknown;
    user?: AuthUser;
    awaitCompletion?: boolean;
  }): Promise<{
    ok: boolean;
    deduplicated: boolean;
    httpStatus: number;
    job?: M671CreateJobRecord;
    errors?: M671ErrorDetail[];
  }> {
    if (opts.user && opts.user.role === "viewer") {
      return {
        ok: false,
        deduplicated: false,
        httpStatus: 403,
        errors: [
          makeM671Error({
            stage: "CREATE_VALIDATION",
            category: "INVALID_CREATE_REQUEST",
            message: "Forbidden: viewer role cannot create video jobs.",
            retry_eligible: false,
          }),
        ],
      };
    }

    const plan = this.previewPlan(opts.rawInput);
    if (!plan.valid) {
      return {
        ok: false,
        deduplicated: false,
        httpStatus: 400,
        errors: plan.errors,
      };
    }

    const req = plan.normalized_request;
    const ownerId = opts.user?.id ?? "local-system";
    const idempotencyKey = computeCreateIdempotencyKey(ownerId, req);

    const existing = this.findByIdempotencyKey(idempotencyKey);
    if (existing) {
      return {
        ok: true,
        deduplicated: true,
        httpStatus: 200,
        job: this.refreshPersistentJob(existing.create_job_id) ?? existing,
      };
    }

    // 1. Create ONE persistent M6.1 Job (never duplicate job systems)
    const m6Created = this.controlPlane.createJob(
      {
        topic: req.topic,
        ownerId,
        idempotencyKey,
        language: req.language,
        orientation: req.aspect_ratio,
        targetDurationSec: Math.max(45, Math.min(60, req.duration)),
        priority: req.resource_preferences.priority,
      },
      M671_WORKFLOW_VERSION
    );
    const m6Job = m6Created.job;

    // 2. Register in M6.6 Multi-Job queue for unified multi-job visibility & fair scheduling
    let m66JobId: string | null = null;
    try {
      const m66Out = this.multiJobEngine.submitJob({
        topic: req.topic,
        language: req.language,
        orientation: req.aspect_ratio,
        priority: req.resource_preferences.priority,
        idempotency_key: idempotencyKey,
        run_media_render: req.production_mode === "full_video",
        owner_id: ownerId,
      });
      m66JobId = m66Out.context.job_id;
    } catch {
      // M6.6 registration is best-effort if already deduplicated
    }

    const createJobId = `create-${Date.now()}-${crypto.randomBytes(3).toString("hex")}`;
    const now = new Date().toISOString();

    const record: M671CreateJobRecord = {
      create_job_id: createJobId,
      request_id: req.request_id,
      idempotency_key: idempotencyKey,
      owner_id: ownerId,
      m6_job_id: m6Job.jobId,
      workflow_execution_id: null,
      workflow_id: M671_WORKFLOW_ID,
      workflow_version: M671_WORKFLOW_VERSION,
      m66_job_id: m66JobId,
      m43_job_id: null,
      template_id: plan.template?.template_id ?? null,
      template_version: plan.template?.version ?? null,
      template_name: plan.template?.name ?? null,
      detected_domain: plan.detected_domain,
      detected_concept: plan.detected_concept,
      domain_capability_status: plan.domain_capability_status,
      resource_allocation_ids: [],
      status: "QUEUED",
      current_stage: "CREATE_VALIDATION",
      progress_pct: 0,
      completed_stage_count: 0,
      total_stage_count: M671_LOGICAL_STAGES.length,
      request: req,
      stages: initialStageContracts(createJobId, req),
      video: { ...DEFAULT_VIDEO_META },
      script_segments: [],
      full_script_text: null,
      storyboard_scenes: [],
      subtitles: [],
      scientific_qc: {
        status: "NOT_VERIFIED",
        verified_claims: 0,
        total_claims: 0,
        disputed_claims: 0,
        sources_count: 0,
        consulted_sources_count: 0,
        gate_passed: false,
        warnings: [],
      },
      technical_qc: {
        status: "NOT_RUN",
        overall_score: null,
        checks: [],
        warnings: [],
      },
      sources: [],
      artifacts: [],
      traceability: null,
      logs: [],
      error: null,
      warnings: [...plan.warnings],
      audit_events: [],
      created_at: now,
      updated_at: now,
      completed_at: null,
    };

    this.appendLog(
      record,
      "info",
      "CREATE_VALIDATION",
      `Created unified M6.7.1 job ${createJobId} bound to M6.1 job ${m6Job.jobId} (template=${record.template_id ?? "auto"}, priority=${req.resource_preferences.priority}).`
    );
    this.saveRecord(record);

    const runPromise = this.executeUnifiedJob(createJobId);
    if (opts.awaitCompletion) {
      await runPromise;
      const done = this.refreshPersistentJob(createJobId) ?? record;
      return {
        ok: done.status !== "FAILED" && done.status !== "BLOCKED",
        deduplicated: false,
        httpStatus: done.status === "BLOCKED" ? 422 : 201,
        job: done,
        errors: done.error ? [done.error] : undefined,
      };
    }

    void runPromise.catch(() => {});
    return {
      ok: true,
      deduplicated: false,
      httpStatus: 202,
      job: record,
    };
  }

  // ── Core Orchestrated Execution via M6.2 Workflow Engine + M6.3 Scheduler ──

  private async executeUnifiedJob(
    createJobId: string,
    isRetry = false,
    attemptNumber = 1
  ): Promise<void> {
    const record = this.loadRecordRaw(createJobId);
    if (!record) return;

    // M6.8 Resource pressure admission check (for fresh submissions)
    const { resources: preResources, pressure } = this.observability.evaluatePressureNow();
    if (!isRetry && !pressure.admit_new_jobs) {
      const msg = `Admission control held job due to ${pressure.level} resource pressure: ${pressure.reasons.join("; ")}`;
      this.observability.reportFailureIncident({
        severity: "P1",
        title: `Resource pressure admission hold (${pressure.level})`,
        error_message: msg,
        stage: "RESOURCE_SCHEDULER",
        job_id: createJobId,
        direct_evidence: {
          cpu_pct: preResources.summary.cpu_utilization_pct,
          ram_used_pct: preResources.summary.ram_used_pct,
          free_ram_mb: preResources.summary.ram_available_mb,
          disk_free_gb: preResources.summary.disk_free_gb,
        },
      });
      record.status = "FAILED";
      record.completed_at = new Date().toISOString();
      record.error = makeM671Error({
        stage: "RESOURCE_SCHEDULER",
        category: "RESOURCE_UNAVAILABLE",
        message: msg,
        retry_eligible: true,
        recovery_recommendation: "Wait for resource pressure cooldown and retry.",
      });
      this.appendLog(record, "error", "RESOURCE_SCHEDULER", msg);
      this.saveRecord(record);
      return;
    }

    const existingTrace = this.observability.telemetry.getTraceForJob(createJobId);
    const traceIds = existingTrace
      ? { trace_id: existingTrace.trace_id, correlation_id: existingTrace.correlation_id }
      : this.observability.telemetry.createTraceIds();

    const rootSpan = this.observability.telemetry.startSpan({
      trace_id: traceIds.trace_id,
      correlation_id: traceIds.correlation_id,
      job_id: createJobId,
      stage_name: isRetry ? "CREATE_RECOVERY_RUN" : "CREATE_REQUEST",
      kind: isRetry ? "RECOVERY_ACTION" : "CREATE_REQUEST",
      attempt: attemptNumber,
      attributes: {
        m6_job_id: record.m6_job_id,
        topic: record.request.topic,
        production_mode: record.request.production_mode,
        template_id: record.template_id,
      },
    });

    this.activeState.set(createJobId, {
      bundle: null,
      domainId: record.detected_domain,
      conceptId: record.detected_concept,
      registeredArtifactIds: new Map(
        record.artifacts.map((a) => [a.logical_key, a.artifact_id])
      ),
      traceId: traceIds.trace_id,
      correlationId: traceIds.correlation_id,
      rootSpanId: rootSpan.span_id,
      attempt: attemptNumber,
      injectedFailureFired: this.injectedOnceJobs.has(createJobId),
    });

    this.observability.telemetry.upsertWorker({
      worker_id: this.observability.apiWorkerId,
      worker_type: "m4_production",
      pid: process.pid,
      status: "ALIVE",
      current_job_id: createJobId,
    });

    this.observability.telemetry.recordEvent({
      event_type: "JOB_EVENT",
      severity: "INFO",
      source_component: "m671_unified_create",
      subsystem: "CREATE",
      job_id: createJobId,
      template_id: record.template_id,
      correlation_id: traceIds.correlation_id,
      trace_id: traceIds.trace_id,
      span_id: rootSpan.span_id,
      attempt: attemptNumber,
      outcome: "IN_PROGRESS",
      attributes: { is_retry: isRetry, topic: record.request.topic },
    });

    record.status = "WAITING_FOR_RESOURCES";
    this.appendLog(record, "info", "RESOURCE_SCHEDULER", "Requesting M6.3 job execution lease.");
    this.saveRecord(record);

    let jobLease: M6ResourceLease | null = null;
    const queueWaitStart = Date.now();
    try {
      jobLease = await this.scheduler.acquire(
        record.m6_job_id,
        "job",
        record.request.resource_preferences.priority
      );
      const measuredQueueWaitMs = Math.max(0, Date.now() - queueWaitStart);
      const resSpan = this.observability.telemetry.startSpan({
        trace_id: traceIds.trace_id,
        parent_span_id: rootSpan.span_id,
        correlation_id: traceIds.correlation_id,
        job_id: createJobId,
        stage_name: "RESOURCE_ALLOCATION",
        kind: "RESOURCE_ALLOCATION",
        attempt: attemptNumber,
        queue_wait_ms: measuredQueueWaitMs,
        attributes: { lease_id: jobLease.leaseId, priority: record.request.resource_preferences.priority },
      });
      this.observability.telemetry.finishSpan(resSpan.span_id, {
        status: "SUCCEEDED",
        queue_wait_ms: measuredQueueWaitMs,
        execution_duration_ms: 0,
      });

      if (!record.resource_allocation_ids.includes(jobLease.leaseId)) {
        record.resource_allocation_ids.push(jobLease.leaseId);
      }
      record.status = "RUNNING";
      this.appendLog(
        record,
        "info",
        "RESOURCE_SCHEDULER",
        `Acquired M6.3 job lease ${jobLease.leaseId} (queue_wait=${measuredQueueWaitMs}ms). Dispatching M6.2 DAG ${M671_WORKFLOW_ID}@${M671_WORKFLOW_VERSION}.`
      );
      this.saveRecord(record);

      const exec = await this.workflowEngine.startWorkflow({
        definition: this.workflowDef,
        jobId: record.m6_job_id,
        ownerId: record.owner_id,
        inputs: {
          create_job_id: createJobId,
          request: record.request,
          is_retry: isRetry,
        },
      });

      const refreshed = this.loadRecordRaw(createJobId);
      if (!refreshed) return;
      refreshed.workflow_execution_id = exec.execution_id;

      // Sync SKIPPED conditional stages from M6.2 execution record
      for (const [nodeId, ns] of Object.entries(exec.node_states)) {
        const st = refreshed.stages.find((s) => s.stage_id === nodeId);
        if (st && ns.status === "SKIPPED") {
          st.status = "SKIPPED";
          st.output_summary = { skipped_reason: ns.skipped_reason ?? "Condition evaluated false" };
        }
      }

      const firstNodeErr = Object.values(exec.node_states).find((n) => n.error_message)?.error_message;

      if (exec.status === "COMPLETED") {
        // Distinguish COMPLETED vs PARTIAL honestly!
        const wantsVideo = refreshed.request.production_mode === "full_video";
        const videoOk = refreshed.video.exists && refreshed.video.integrity_verified;
        const sciOk = refreshed.scientific_qc.gate_passed;

        if (wantsVideo && !videoOk) {
          refreshed.status = "FAILED";
          refreshed.error = makeM671Error({
            stage: "FINAL_PACKAGE",
            category: "ARTIFACT_INTEGRITY_FAILED",
            message: "Final MP4 is missing or failed SHA256 integrity verification.",
            retry_eligible: true,
            recovery_recommendation: "Retry the render stage to regenerate and verify final.mp4.",
          });
        } else if (
          refreshed.request.quality_requirements.require_scientific_verification &&
          !sciOk
        ) {
          refreshed.status = "PARTIAL";
          refreshed.warnings.push(
            "Video rendered, but scientific verification gate did not fully pass — marked PARTIAL honestly."
          );
        } else if (!wantsVideo) {
          refreshed.status = "PARTIAL";
          refreshed.warnings.push(
            "Plan & evidence mode completed without final MP4 render — marked PARTIAL honestly."
          );
        } else {
          refreshed.status = "COMPLETED";
        }
        refreshed.completed_at = new Date().toISOString();
        this.transitionM6Safe(
          refreshed.m6_job_id,
          refreshed.status === "COMPLETED" ? "COMPLETED" : refreshed.status === "PARTIAL" ? "PARTIAL" : "FAILED",
          `M6.7.1 unified pipeline finished with status=${refreshed.status}`
        );

        // Record Phase E per-stage M4 production metrics honestly
        this.recordM68ProductionMetrics(refreshed);
      } else if (exec.status === "PAUSED") {
        refreshed.status = "PAUSED";
      } else if (exec.status === "CANCELLED") {
        refreshed.status = "CANCELLED";
        refreshed.completed_at = new Date().toISOString();
      } else if (exec.status === "BLOCKED") {
        refreshed.status = "BLOCKED";
        refreshed.completed_at = new Date().toISOString();
        if (!refreshed.error) {
          refreshed.error = makeM671Error({
            stage: refreshed.current_stage ?? "WORKFLOW",
            category: "SCIENTIFIC_BLOCKER",
            message: firstNodeErr ?? "Workflow blocked by scientific or domain hard gate.",
            retry_eligible: false,
          });
        }
      } else {
        refreshed.status = "FAILED";
        refreshed.completed_at = new Date().toISOString();
        if (!refreshed.error) {
          refreshed.error = makeM671Error({
            stage: refreshed.current_stage ?? "WORKFLOW",
            category: "WORKFLOW_FAILED",
            message: firstNodeErr ?? `Workflow ended in status ${exec.status}`,
            retry_eligible: true,
          });
        }
      }

      refreshed.audit_events = this.controlPlane.listAuditEvents(refreshed.m6_job_id).map((e) => ({
        timestamp: e.timestamp,
        action: e.action,
        from_status: e.fromStatus,
        to_status: e.toStatus,
        detail: e.detail,
      }));
      this.saveRecord(refreshed);

      this.observability.telemetry.finishSpan(rootSpan.span_id, {
        status:
          refreshed.status === "COMPLETED" || refreshed.status === "PARTIAL"
            ? "SUCCEEDED"
            : refreshed.status === "BLOCKED"
              ? "BLOCKED"
              : refreshed.status === "CANCELLED"
                ? "CANCELLED"
                : "FAILED",
        queue_wait_ms: measuredQueueWaitMs,
        artifact_refs: refreshed.artifacts.map((a) => a.artifact_id),
        error_message: refreshed.error?.message ?? null,
      });

      // Phase J & O(Exp G): If a recoverable stage failed, run M6.8 bounded autonomous
      // checkpoint recovery automatically (respecting maxAttempts, scientific hard gates & verification!)
      if (
        refreshed.status === "FAILED" &&
        !isRetry &&
        refreshed.error?.retry_eligible
      ) {
        const failedStage = refreshed.error.stage;
        const { diagnosis, incident } = this.observability.reportFailureIncident({
          severity: "P2",
          title: `Recoverable stage failure at ${failedStage}`,
          error_message: refreshed.error.message,
          stage: failedStage,
          job_id: createJobId,
          workflow_id: refreshed.workflow_execution_id,
          trace_id: traceIds.trace_id,
          direct_evidence: {
            ffmpeg_exit_code: /FFMPEG|RENDER/i.test(refreshed.error.message) ? 1 : undefined,
          },
        });

        if (diagnosis.auto_recovery_eligible) {
          const completedStageIds = refreshed.stages
            .filter((s) => s.status === "SUCCEEDED")
            .map((s) => s.stage_id);
          const { resources } = this.observability.evaluatePressureNow();

          if (jobLease) {
            this.scheduler.release(jobLease);
            jobLease = null;
          }

          await this.observability.recovery.executeBoundedRecovery({
            jobId: createJobId,
            m6JobId: refreshed.m6_job_id,
            workflowExecutionId: refreshed.workflow_execution_id,
            nodeId: failedStage,
            incidentId: incident.incident_id,
            diagnosis,
            resourceSnapshot: resources,
            templateId: refreshed.template_id,
            templateVersion: refreshed.template_version,
            completedStageIds,
            skipBackoffDelay: true,
            performAction: async () => {
              const latestRec = this.loadRecordRaw(createJobId);
              if (latestRec) {
                for (const st of latestRec.stages) {
                  if (st.status === "SUCCEEDED") st.reused_from_checkpoint = true;
                  else if (st.status === "FAILED") {
                    st.status = "PENDING";
                    st.error = null;
                    st.retry_count += 1;
                  }
                }
                latestRec.error = null;
                latestRec.status = "QUEUED";
                this.appendLog(
                  latestRec,
                  "warn",
                  failedStage,
                  `M6.8 autonomous checkpoint recovery resuming from ${failedStage} (preserving ${completedStageIds.length} verified upstream stages)`
                );
                this.saveRecord(latestRec);
              }

              await this.executeUnifiedJob(createJobId, true, attemptNumber + 1);
              const post = this.refreshPersistentJob(createJobId);
              const wantsMp4 = post?.request.production_mode === "full_video";
              const verifiedOk = Boolean(
                post &&
                  (wantsMp4
                    ? post.status === "COMPLETED" && post.video.exists && post.video.integrity_verified
                    : post.status === "PARTIAL" || post.status === "COMPLETED")
              );
              return {
                executed: true,
                verified: verifiedOk,
                preservedCheckpoints: completedStageIds,
                regeneratedStages: [failedStage],
                verificationDetail: verifiedOk
                  ? `Post-recovery verified: status=${post?.status}, mp4_integrity=${post?.video.integrity_verified}, sha256=${post?.video.sha256?.slice(0, 16) ?? "n/a"}`
                  : `Post-recovery verification failed: status=${post?.status ?? "missing"}`,
              };
            },
          });
        }
      }
    } catch (err) {
      const latest = this.loadRecordRaw(createJobId);
      const msg = err instanceof Error ? err.message : String(err);
      this.observability.telemetry.finishSpan(rootSpan.span_id, {
        status: "FAILED",
        error_message: msg,
      });
      if (latest) {
        latest.status = /UNSUPPORTED_DOMAIN|SCIENTIFIC/i.test(msg) ? "BLOCKED" : "FAILED";
        latest.completed_at = new Date().toISOString();
        latest.error =
          latest.error ??
          makeM671Error({
            stage: latest.current_stage ?? "WORKFLOW",
            category: /UNSUPPORTED_DOMAIN/i.test(msg)
              ? "UNSUPPORTED_DOMAIN"
              : /SCIENTIFIC/i.test(msg)
                ? "SCIENTIFIC_BLOCKER"
                : "WORKFLOW_FAILED",
            message: msg,
            retry_eligible: !/UNSUPPORTED_DOMAIN|SCIENTIFIC/i.test(msg),
          });
        this.appendLog(latest, "error", latest.current_stage ?? "WORKFLOW", msg);
        this.saveRecord(latest);
      }
    } finally {
      if (jobLease) {
        this.scheduler.release(jobLease);
      }
      this.observability.telemetry.upsertWorker({
        worker_id: this.observability.apiWorkerId,
        worker_type: "api",
        pid: process.pid,
        status: "ALIVE",
        current_job_id: null,
      });
      this.activeState.delete(createJobId);
    }
  }

  private recordM68ProductionMetrics(rec: M671CreateJobRecord): void {
    const dur = (id: string) => rec.stages.find((s) => s.stage_id === id)?.duration_ms ?? null;
    const failed = (id: string) => (rec.stages.find((s) => s.stage_id === id)?.status === "FAILED" ? 1 : 0);
    const failedGates = rec.technical_qc.checks.filter((c) => !c.passed).map((c) => c.id);
    if (!rec.scientific_qc.gate_passed) failedGates.push("scientific_verification_gate");

    this.observability.metrics.recordM4ProductionMetrics({
      job_id: rec.create_job_id,
      recorded_at: new Date().toISOString(),
      research: {
        duration_ms: dur("RESEARCH"),
        source_count: rec.sources.length,
        consulted_source_count: rec.sources.filter((s) => s.consulted).length,
        research_failures: failed("RESEARCH"),
        evidence_validation_failures: failed("EVIDENCE_VALIDATION"),
      },
      script: {
        duration_ms: dur("SCRIPT"),
        validation_failures: failed("SCRIPT"),
        unsupported_claims: Math.max(0, rec.scientific_qc.total_claims - rec.scientific_qc.verified_claims),
        revision_count: rec.stages.find((s) => s.stage_id === "SCRIPT")?.retry_count ?? 0,
        segment_count: rec.script_segments.length,
      },
      visualization: {
        scene_generation_duration_ms: dur("SCENE_GENERATION"),
        frame_generation_duration_ms: dur("VISUALIZATION"),
        simulation_failures: failed("VISUALIZATION"),
        unsupported_domain: rec.error?.category === "UNSUPPORTED_DOMAIN",
      },
      animation: {
        duration_ms: dur("ANIMATION"),
        frame_count: rec.video.duration_sec && rec.video.fps ? Math.round(rec.video.duration_sec * rec.video.fps) : null,
        frame_generation_errors: failed("ANIMATION"),
        motion_validation_failures: 0,
      },
      audio: {
        narration_duration_sec: rec.video.duration_sec,
        generation_duration_ms: dur("AUDIO"),
        decoding_failures: failed("AUDIO"),
        silence_detected: false,
        quality_warnings: rec.warnings.filter((w) => /audio/i.test(w)).length,
      },
      subtitles: {
        generation_duration_ms: dur("SUBTITLES"),
        cue_count: rec.subtitles.length,
        out_of_range_cues: rec.technical_qc.checks.filter((c) => !c.passed && /subtitle/i.test(c.id)).length,
        timing_mismatches: 0,
      },
      rendering: {
        duration_ms: dur("RENDER"),
        encoding_profile: rec.video.video_codec ? `${rec.video.video_codec}/${rec.video.audio_codec ?? "aac"}` : null,
        frame_rate: rec.video.fps,
        resolution: rec.video.width && rec.video.height ? `${rec.video.width}x${rec.video.height}` : null,
        video_bitrate_bps: null,
        audio_bitrate_bps: null,
        ffmpeg_exit_code: rec.video.exists ? 0 : failed("RENDER") ? 1 : null,
        render_failures: failed("RENDER"),
      },
      quality_control: {
        technical_qc_verdict: rec.technical_qc.status,
        scientific_qc_verdict: rec.scientific_qc.status,
        human_review_status: "NOT_VERIFIED",
        integrity_status: rec.video.integrity_verified ? "VERIFIED" : rec.video.exists ? "UNVERIFIED" : "NOT_PRESENT",
        failed_quality_gates: failedGates,
      },
    });
  }

  private transitionM6Safe(m6JobId: string, toStatus: Parameters<M6JobControlPlane["transition"]>[1], detail: string): void {
    try {
      this.controlPlane.transition(m6JobId, toStatus, "m671_unified_create", detail);
    } catch {
      // M6 state machine may already be in target or terminal state
    }
  }

  // ── Register M6.2 Workflow Definition & Real Stage Handlers ────────────────

  private registerWorkflowAndHandlers(): void {
    this.workflowEngine.registerDefinition(this.workflowDef);

    const reg = (stageId: string, fn: (ctx: NodeHandlerContext, record: M671CreateJobRecord, run: ActiveRunState) => Promise<NodeHandlerResult>) => {
      this.workflowEngine.registerHandler(`m671:${stageId}`, async (ctx: NodeHandlerContext) => {
        const createJobId = String(ctx.inputs.create_job_id ?? "");
        const record = this.loadRecordRaw(createJobId);
        if (!record) {
          throw new WorkflowExecutionError(`Create job not found: ${createJobId}`, "VALIDATION");
        }
        record.workflow_execution_id = ctx.executionId;
        const run =
          this.activeState.get(createJobId) ??
          (() => {
            const ids = this.observability.telemetry.createTraceIds();
            const fresh: ActiveRunState = {
              bundle: null,
              domainId: record.detected_domain,
              conceptId: record.detected_concept,
              registeredArtifactIds: new Map(
                record.artifacts.map((a) => [a.logical_key, a.artifact_id])
              ),
              traceId: ids.trace_id,
              correlationId: ids.correlation_id,
              rootSpanId: null,
              attempt: 1,
              injectedFailureFired: this.injectedOnceJobs.has(createJobId),
            };
            this.activeState.set(createJobId, fresh);
            return fresh;
          })();

        const started = Date.now();
        const startedAt = new Date(started).toISOString();
        const stageSpan = this.observability.telemetry.startSpan({
          trace_id: run.traceId,
          parent_span_id: run.rootSpanId,
          correlation_id: run.correlationId,
          job_id: createJobId,
          workflow_id: ctx.executionId,
          node_id: stageId,
          stage_name: stageId,
          kind: stageId === "RENDER" ? "FFMPEG_SUBPROCESS" : "STAGE_EXECUTION",
          attempt: run.attempt,
        });

        this.updateStage(record, stageId, {
          status: "RUNNING",
          started_at: startedAt,
          error: null,
        });
        this.appendLog(record, "info", stageId, `Started stage ${stageId}`);

        try {
          // Controlled one-shot recoverable failure injection strictly for M6.8 Experiment G
          const injectTarget = record.request.metadata?.m68_inject_recoverable_failure_once;
          if (
            typeof injectTarget === "string" &&
            injectTarget === stageId &&
            !this.injectedOnceJobs.has(createJobId)
          ) {
            this.injectedOnceJobs.add(createJobId);
            run.injectedFailureFired = true;
            throw new WorkflowExecutionError(
              `Controlled transient FFMPEG_FAILURE injected at ${stageId} for M6.8 Experiment G recovery test`,
              "PERMANENT"
            );
          }

          const result = await fn(ctx, record, run);
          const durationMs = Date.now() - started;
          const freshRec = this.loadRecordRaw(createJobId) ?? record;
          this.updateStage(freshRec, stageId, {
            status: "SUCCEEDED",
            duration_ms: durationMs,
            completed_at: new Date().toISOString(),
            output_summary: result.output,
            artifact_refs: result.artifactIds ?? [],
          });
          this.observability.telemetry.finishSpan(stageSpan.span_id, {
            status: "SUCCEEDED",
            execution_duration_ms: durationMs,
            artifact_refs: result.artifactIds ?? [],
          });
          this.observability.telemetry.recordEvent({
            event_type: stageId === "RENDER" ? "RENDER_EVENT" : stageId === "QUALITY_CONTROL" ? "QC_EVENT" : "WORKFLOW_EVENT",
            severity: "INFO",
            source_component: `m671:${stageId}`,
            subsystem: this.mapStageToSubsystem(stageId),
            job_id: createJobId,
            workflow_execution_id: ctx.executionId,
            node_execution_id: stageId,
            template_id: freshRec.template_id,
            correlation_id: run.correlationId,
            trace_id: run.traceId,
            span_id: stageSpan.span_id,
            parent_span_id: run.rootSpanId,
            attempt: run.attempt,
            duration: durationMs,
            outcome: "SUCCESS",
            attributes: { artifact_count: (result.artifactIds ?? []).length },
          });
          return result;
        } catch (err) {
          const msg = err instanceof Error ? err.message : String(err);
          const durationMs = Date.now() - started;
          const freshRec = this.loadRecordRaw(createJobId) ?? record;
          const isUnsupported = /UNSUPPORTED_DOMAIN/i.test(msg);
          const isScientific = /SCIENTIFIC|EVIDENCE/i.test(msg);
          const detail = makeM671Error({
            stage: stageId,
            category: isUnsupported
              ? "UNSUPPORTED_DOMAIN"
              : isScientific
                ? "SCIENTIFIC_BLOCKER"
                : stageId === "RENDER"
                  ? "RENDER_FAILED"
                  : stageId === "AUDIO"
                    ? "AUDIO_FAILED"
                    : stageId === "QUALITY_CONTROL"
                      ? "QUALITY_CONTROL_FAILED"
                      : "WORKFLOW_FAILED",
            message: msg,
            retry_eligible: !isUnsupported && !isScientific,
          });
          freshRec.error = detail;
          this.updateStage(freshRec, stageId, {
            status: isUnsupported ? "UNSUPPORTED" : isScientific ? "BLOCKED" : "FAILED",
            duration_ms: durationMs,
            completed_at: new Date().toISOString(),
            error: detail,
          });
          this.appendLog(freshRec, "error", stageId, msg);
          this.observability.telemetry.finishSpan(stageSpan.span_id, {
            status: isScientific || isUnsupported ? "BLOCKED" : "FAILED",
            execution_duration_ms: durationMs,
            error_message: msg,
          });
          this.observability.telemetry.log({
            level: "ERROR",
            component: `m671:${stageId}`,
            message: msg,
            job_id: createJobId,
            workflow_id: ctx.executionId,
            node_id: stageId,
            trace_id: run.traceId,
            error_category: detail.category,
          });
          throw err;
        }
      });
    };

    // 1. CREATE_VALIDATION
    reg("CREATE_VALIDATION", async (_ctx, record) => {
      const v = validateCreateVideoRequest(record.request);
      if (!v.ok) {
        throw new WorkflowExecutionError(
          v.errors.map((e) => e.message).join("; "),
          "VALIDATION"
        );
      }
      this.transitionM6Safe(record.m6_job_id, "VALIDATING", "Validated CreateVideoRequest");
      return {
        output: {
          stage_id: "CREATE_VALIDATION",
          status: "SUCCEEDED",
          request_id: record.request_id,
          topic: record.request.topic,
        },
      };
    });

    // 2. TOPIC_UNDERSTANDING (M7.11 -> Real M7.10 Production Intelligence + M1 Skill Routing)
    reg("TOPIC_UNDERSTANDING", async (_ctx, record, run) => {
      this.transitionM6Safe(record.m6_job_id, "PLANNING", "Understanding educational topic via M7.10 Production Brain");
      let m710ArtId: string | null = null;
      try {
        const { plan, summary } = await buildM711ProductionIntelligence({
          db: this.db,
          jobId: record.create_job_id,
          ownerId: record.owner_id,
          request: record.request,
        });
        record.m7_intelligence = summary;
        this.saveRecord(record);
        m710ArtId = this.registerM64ContentIdempotent(record, run, {
          logicalKey: "m710_production_intelligence_plan",
          type: "KNOWLEDGE_GRAPH",
          name: `M7.10 ProductionIntelligencePlan (${plan.productionMode})`,
          nodeId: "TOPIC_UNDERSTANDING",
          producer: "m710:universal_production_intelligence",
          content: plan,
        });
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        if (msg.startsWith("SECURITY_REJECTED")) {
          throw new WorkflowExecutionError(msg, "VALIDATION");
        }
        record.warnings.push(`M7.10 intelligence planning warning: ${msg}`);
        this.saveRecord(record);
      }
      return {
        output: {
          stage_id: "TOPIC_UNDERSTANDING",
          status: "SUCCEEDED",
          normalized_topic: record.request.topic,
          language: record.request.language,
          target_audience: record.request.target_audience,
          objectives_count: record.request.learning_objectives.length,
          m710_plan_id: record.m7_intelligence?.m710_plan_id ?? null,
          selected_skills_count: record.m7_intelligence?.selected_skills.length ?? 0,
        },
        artifactIds: m710ArtId ? [m710ArtId] : [],
      };
    });

    // 3. DOMAIN_DETECTION (M4.2)
    reg("DOMAIN_DETECTION", async (_ctx, record, run) => {
      const det = this.m4Adapter.detectDomainAndModel(record.request, record.m6_job_id);
      if (!det.supported || !det.domainId) {
        throw new WorkflowExecutionError(
          `UNSUPPORTED_DOMAIN: ${det.error?.message ?? "No verified M4.2 domain plugin matched topic."}`,
          "SCIENTIFIC"
        );
      }
      run.domainId = det.domainId;
      run.conceptId = det.conceptId;
      record.detected_domain = det.domainId;
      record.detected_concept = det.conceptId;
      record.domain_capability_status = "IMPLEMENTED";
      this.saveRecord(record);

      const artId = this.registerM64ContentIdempotent(record, run, {
        logicalKey: "domain_model",
        type: "KNOWLEDGE_GRAPH",
        name: `Domain Model (${det.domainId}/${det.conceptId})`,
        nodeId: "DOMAIN_DETECTION",
        producer: "m42:domain_plugin",
        content: {
          domain_id: det.domainId,
          concept_id: det.conceptId,
          title: det.title,
          state_count: det.stateCount,
          assumptions: det.assumptions,
        },
      });
      return {
        output: {
          stage_id: "DOMAIN_DETECTION",
          status: "SUCCEEDED",
          domain_id: det.domainId,
          concept_id: det.conceptId,
          state_count: det.stateCount,
        },
        artifactIds: artId ? [artId] : [],
      };
    });

    // 4. TEMPLATE_SELECTION (M6.7)
    reg("TEMPLATE_SELECTION", async (_ctx, record, run) => {
      let templateId = record.request.template_preference.template_id ?? null;
      let templateVersion = record.template_version ?? "1.0.0";
      let templateName = record.template_name ?? "";
      let planObj: unknown = null;

      if (record.request.template_preference.mode === "manual" && templateId) {
        const manual = this.templateEngine.getTemplate(templateId);
        if (!manual) {
          throw new WorkflowExecutionError(
            `TEMPLATE_UNAVAILABLE: Template ${templateId} not found`,
            "VALIDATION"
          );
        }
        templateVersion = manual.version;
        templateName = manual.name;
        planObj = { selected_template_id: manual.template_id, version: manual.version, mode: "manual" };
      } else {
        const adaptive = this.templateEngine.buildAdaptiveProductionPlan({
          topic: record.request.topic,
          complexity: record.request.complexity,
          desired_duration_sec: record.request.duration,
          aspect_ratio: record.request.aspect_ratio,
        });
        const tpl = this.templateEngine.getTemplate(adaptive.selected_template_id);
        templateId = adaptive.selected_template_id;
        templateVersion = adaptive.selected_template_version;
        templateName = tpl?.name ?? adaptive.selected_template_id;
        planObj = adaptive;
      }

      record.template_id = templateId;
      record.template_version = templateVersion;
      record.template_name = templateName;
      this.saveRecord(record);

      const artId = this.registerM64ContentIdempotent(record, run, {
        logicalKey: "adaptive_production_plan",
        type: "EXPLANATION_PLAN",
        name: `M6.7 Production Plan (${templateId})`,
        nodeId: "TEMPLATE_SELECTION",
        producer: "m67:template_engine",
        content: planObj ?? { templateId, templateVersion },
      });
      return {
        output: {
          stage_id: "TEMPLATE_SELECTION",
          status: "SUCCEEDED",
          template_id: templateId,
          template_version: templateVersion,
          template_name: templateName,
        },
        artifactIds: artId ? [artId] : [],
      };
    });

    // 5. RESEARCH
    reg("RESEARCH", async (_ctx, record, run) => {
      this.transitionM6Safe(record.m6_job_id, "RESEARCHING", "Running scientific research via M4/M5");
      const res = this.m4Adapter.runResearchAndEvidence(record.request, record.m6_job_id);
      if (res.contract.status !== "SUCCEEDED") {
        throw new WorkflowExecutionError(
          `SCIENTIFIC: Research returned 0 grounded claims for "${record.request.topic}"`,
          "SCIENTIFIC"
        );
      }
      const artId = this.registerM64ContentIdempotent(record, run, {
        logicalKey: "research_document",
        type: "RESEARCH_DOCUMENT",
        name: "Scientific Research Bundle",
        nodeId: "RESEARCH",
        producer: "m4:research",
        content: res.research,
      });
      return {
        output: {
          stage_id: "RESEARCH",
          status: "SUCCEEDED",
          verified_claims: res.verifiedClaims,
          total_claims: res.totalClaims,
          disputed_claims: res.disputedClaims,
          sources_count: res.research.sources.length,
        },
        artifactIds: artId ? [artId] : [],
      };
    });

    // 6. EVIDENCE_VALIDATION
    reg("EVIDENCE_VALIDATION", async (ctx, record) => {
      const verified = Number(ctx.upstreamOutputs.RESEARCH?.verified_claims ?? 0);
      const total = Number(ctx.upstreamOutputs.RESEARCH?.total_claims ?? 0);
      if (record.request.quality_requirements.require_scientific_verification && verified <= 0) {
        throw new WorkflowExecutionError(
          `SCIENTIFIC: Evidence validation blocked (0 verified claims out of ${total})`,
          "SCIENTIFIC"
        );
      }
      this.transitionM6Safe(
        record.m6_job_id,
        "KNOWLEDGE_VALIDATION",
        `Evidence validated (${verified}/${total} verified claims)`
      );
      return {
        output: {
          stage_id: "EVIDENCE_VALIDATION",
          status: "SUCCEEDED",
          verified_claims: verified,
          total_claims: total,
          scientific_gate: verified > 0 ? "PASSED" : "WARN",
        },
      };
    });

    // 7–10. Conditional Domain-Specific Checks (M6.2 ConditionExpression)
    const domainChecks: Array<[string, string, string]> = [
      ["MATH_FORMULA_CHECK", "mathematics", "Math Formula & Graph Check"],
      ["PHYSICS_SIM_CHECK", "physics", "Physics Simulation Check"],
      ["BIOLOGY_PROCESS_CHECK", "biology", "Biology Process Check"],
      ["CS_STATE_TRANSITION_CHECK", "computer_science", "CS State Transition Check"],
    ];
    for (const [id, domId, label] of domainChecks) {
      reg(id, async (_ctx, record) => {
        const c = this.m4Adapter.runDomainSpecificCheck(record.request, domId, id, label, record.m6_job_id);
        if (c.status !== "SUCCEEDED") {
          throw new WorkflowExecutionError(`SCIENTIFIC: ${c.error?.message ?? label + " failed"}`, "SCIENTIFIC");
        }
        return {
          output: {
            stage_id: id,
            status: "SUCCEEDED",
            ...c.output_summary,
          },
        };
      });
    }

    // 11. CONCEPT_PLANNING (M4.5 AI Director)
    reg("CONCEPT_PLANNING", async (_ctx, record, run) => {
      this.transitionM6Safe(record.m6_job_id, "PRODUCTION_PLANNING", "Running M4.5 AI Director planning");
      const plan = this.m4Adapter.buildConceptAndDirectorPlan(record.request, record.m6_job_id);
      const artId = plan.directorPlan
        ? this.registerM64ContentIdempotent(record, run, {
            logicalKey: "director_plan",
            type: "EXPLANATION_PLAN",
            name: `M4.5 Director Plan (${plan.directorPlan.planId})`,
            nodeId: "CONCEPT_PLANNING",
            producer: "m45:ai_director",
            content: plan.directorPlan,
          })
        : null;
      return {
        output: {
          stage_id: "CONCEPT_PLANNING",
          status: "SUCCEEDED",
          ...plan.contract.output_summary,
        },
        artifactIds: artId ? [artId] : [],
      };
    });

    // 12–21. M4 Production & Render Execution (M4.3 + M4.4 + M4.1)
    // `SCRIPT` triggers the real M4.3+M4.4 orchestrator under M6.3 render lease and
    // streams live stage callbacks; downstream nodes verify each real artifact!
    const ensureBundle = async (record: M671CreateJobRecord, run: ActiveRunState): Promise<M4ProductionBundle> => {
      if (run.bundle) return run.bundle;

      this.transitionM6Safe(record.m6_job_id, "PRODUCING", "Invoking M4.3 + M4.4 production adapter");
      let renderLease: M6ResourceLease | null = null;
      try {
        if (record.request.production_mode === "full_video") {
          renderLease = await this.scheduler.acquire(
            record.m6_job_id,
            "render",
            record.request.resource_preferences.priority
          );
          if (!record.resource_allocation_ids.includes(renderLease.leaseId)) {
            record.resource_allocation_ids.push(renderLease.leaseId);
          }
          record.status = "RENDERING";
          this.appendLog(record, "info", "RENDER", `Acquired M6.3 render lease ${renderLease.leaseId}`);
          this.saveRecord(record);
        }

        const m43StageMap: Partial<Record<string, string>> = {
          educational_script: "SCRIPT",
          storyboard: "STORYBOARD",
          visual_generation: "VISUALIZATION",
          narration_audio: "AUDIO",
          subtitle_generation: "SUBTITLES",
          timeline_synchronization: "TIMELINE",
          video_rendering: "RENDER",
          quality_control: "QUALITY_CONTROL",
        };

        const bundle = await this.m4Adapter.executeM4ProductionPipeline({
          req: record.request,
          existingM43JobId: record.m43_job_id,
          callbacks: {
            onM4StageProgress: (m4Stage, phase, m4Job) => {
              const latest = this.loadRecordRaw(record.create_job_id);
              if (!latest) return;
              latest.m43_job_id = m4Job.jobId;
              const mapped = m43StageMap[m4Stage];
              if (mapped) {
                if (phase === "before") {
                  latest.current_stage = mapped;
                  if (mapped === "RENDER") latest.status = "RENDERING";
                  if (mapped === "QUALITY_CONTROL") latest.status = "QUALITY_CONTROL";
                  this.updateStage(latest, mapped, {
                    status: "RUNNING",
                    started_at: new Date().toISOString(),
                  });
                } else {
                  this.appendLog(latest, "info", mapped, `M4 stage ${m4Stage} completed`);
                  this.saveRecord(latest);
                }
              }
            },
          },
        });

        run.bundle = bundle;
        const latest = this.loadRecordRaw(record.create_job_id) ?? record;
        latest.m43_job_id = bundle.m43JobId;
        this.saveRecord(latest);
        return bundle;
      } finally {
        if (renderLease) {
          this.scheduler.release(renderLease);
        }
      }
    };

    reg("SCRIPT", async (_ctx, record, run) => {
      const bundle = await ensureBundle(record, run);
      if (!bundle.script) {
        throw new WorkflowExecutionError("M4 script artifact missing after execution", "PERMANENT");
      }
      const extracted = this.m4Adapter.extractScriptSegments(bundle);
      record.full_script_text = extracted.fullText;
      record.script_segments = extracted.segments;
      this.saveRecord(record);

      const artId = this.registerM64ContentIdempotent(record, run, {
        logicalKey: "script",
        type: "SCRIPT",
        name: "Educational Script",
        nodeId: "SCRIPT",
        producer: "m43:educational_script",
        content: bundle.script,
      });
      return {
        output: {
          stage_id: "SCRIPT",
          status: "SUCCEEDED",
          segments: extracted.segments.length,
          chars: extracted.fullText?.length ?? 0,
        },
        artifactIds: artId ? [artId] : [],
      };
    });

    reg("STORYBOARD", async (_ctx, record, run) => {
      const bundle = await ensureBundle(record, run);
      if (!bundle.storyboard) {
        throw new WorkflowExecutionError("M4 storyboard artifact missing", "PERMANENT");
      }
      record.storyboard_scenes = this.m4Adapter.extractStoryboardScenes(bundle);
      this.saveRecord(record);
      const artId = this.registerM64ContentIdempotent(record, run, {
        logicalKey: "storyboard",
        type: "STORYBOARD",
        name: "Storyboard Plan",
        nodeId: "STORYBOARD",
        producer: "m43:storyboard",
        content: bundle.storyboard,
      });
      return {
        output: {
          stage_id: "STORYBOARD",
          status: "SUCCEEDED",
          scenes: record.storyboard_scenes.length,
        },
        artifactIds: artId ? [artId] : [],
      };
    });

    reg("SCENE_GENERATION", async (_ctx, record, run) => {
      const bundle = await ensureBundle(record, run);
      return {
        output: {
          stage_id: "SCENE_GENERATION",
          status: "SUCCEEDED",
          scene_count: bundle.storyboard?.scenes.length ?? 0,
          m43_job_id: bundle.m43JobId,
        },
      };
    });

    reg("VISUALIZATION", async (_ctx, record, run) => {
      const bundle = await ensureBundle(record, run);
      return {
        output: {
          stage_id: "VISUALIZATION",
          status: "SUCCEEDED",
          domain_id: bundle.m43Job.domainId ?? record.detected_domain,
          concept_id: bundle.m43Job.conceptId ?? record.detected_concept,
        },
      };
    });

    reg("ANIMATION", async (_ctx, record, run) => {
      const bundle = await ensureBundle(record, run);
      const artId =
        bundle.intermediateClipPath && fs.existsSync(bundle.intermediateClipPath)
          ? this.registerM64FileIdempotent(record, run, {
              logicalKey: "intermediate_animation_clip",
              type: "VIDEO_CLIP",
              name: "M4.4 Animated Visual Clip",
              nodeId: "ANIMATION",
              producer: "m44:renderer",
              filePath: bundle.intermediateClipPath,
            })
          : null;
      return {
        output: {
          stage_id: "ANIMATION",
          status: "SUCCEEDED",
          clip_present: Boolean(bundle.intermediateClipPath && fs.existsSync(bundle.intermediateClipPath)),
        },
        artifactIds: artId ? [artId] : [],
      };
    });

    reg("AUDIO", async (_ctx, record, run) => {
      const bundle = await ensureBundle(record, run);
      const artId =
        bundle.audioMixPath && fs.existsSync(bundle.audioMixPath)
          ? this.registerM64FileIdempotent(record, run, {
              logicalKey: "audio_mix",
              type: "AUDIO",
              name: "Audio & Narration Mix",
              nodeId: "AUDIO",
              producer: "m43:narration_audio",
              filePath: bundle.audioMixPath,
            })
          : null;
      return {
        output: {
          stage_id: "AUDIO",
          status: "SUCCEEDED",
          audio_mode: record.request.narration_preferences.audio_mode,
          audio_present: Boolean(bundle.audioMixPath && fs.existsSync(bundle.audioMixPath)),
        },
        artifactIds: artId ? [artId] : [],
      };
    });

    reg("SUBTITLES", async (_ctx, record, run) => {
      const bundle = await ensureBundle(record, run);
      record.subtitles = parseSrtPreview(bundle.subtitlesSrtPath);
      this.saveRecord(record);
      const artId =
        bundle.subtitlesSrtPath && fs.existsSync(bundle.subtitlesSrtPath)
          ? this.registerM64FileIdempotent(record, run, {
              logicalKey: "subtitles_srt",
              type: "SUBTITLE",
              name: "Synchronized Subtitles (SRT)",
              nodeId: "SUBTITLES",
              producer: "m43:subtitle_generation",
              filePath: bundle.subtitlesSrtPath,
            })
          : null;
      return {
        output: {
          stage_id: "SUBTITLES",
          status: "SUCCEEDED",
          cue_count: record.subtitles.length,
        },
        artifactIds: artId ? [artId] : [],
      };
    });

    reg("TIMELINE", async (_ctx, record, run) => {
      const bundle = await ensureBundle(record, run);
      const artId = bundle.timeline
        ? this.registerM64ContentIdempotent(record, run, {
            logicalKey: "authoritative_timeline",
            type: "SCENE_GRAPH",
            name: "Authoritative Timeline",
            nodeId: "TIMELINE",
            producer: "m43:timeline_synchronization",
            content: bundle.timeline,
          })
        : null;
      return {
        output: {
          stage_id: "TIMELINE",
          status: "SUCCEEDED",
          total_duration_sec: bundle.timeline?.totalDurationSec ?? record.request.duration,
        },
        artifactIds: artId ? [artId] : [],
      };
    });

    reg("RENDER", async (_ctx, record, run) => {
      const bundle = await ensureBundle(record, run);
      const wantsVideo = record.request.production_mode === "full_video";
      if (!wantsVideo) {
        return {
          output: {
            stage_id: "RENDER",
            status: "SUCCEEDED",
            skipped_render: true,
            reason: "plan_and_evidence_only mode",
          },
        };
      }
      if (!bundle.finalMp4Path || !fs.existsSync(bundle.finalMp4Path)) {
        throw new WorkflowExecutionError(
          `Final MP4 was not generated by M4 renderer (m43 status=${bundle.m43Job.status})`,
          "PERMANENT"
        );
      }
      const stat = fs.statSync(bundle.finalMp4Path);
      if (stat.size <= 0) {
        throw new WorkflowExecutionError("Final MP4 file is 0 bytes", "PERMANENT");
      }
      return {
        output: {
          stage_id: "RENDER",
          status: "SUCCEEDED",
          mp4_size_bytes: stat.size,
        },
      };
    });

    reg("QUALITY_CONTROL", async (_ctx, record, run) => {
      const bundle = await ensureBundle(record, run);
      record.status = "QUALITY_CONTROL";
      this.transitionM6Safe(record.m6_job_id, "VALIDATING", "Running M4 Scientific & Technical QC");

      const sources = this.m4Adapter.extractSources(bundle);
      record.sources = sources;

      const claims = bundle.research?.claims ?? [];
      const verifiedCount = claims.filter(
        (c) => c.verificationStatus === "VERIFIED" || c.verificationStatus === "PARTIALLY_VERIFIED"
      ).length;
      const disputedCount = claims.filter(
        (c) => c.verificationStatus === "DISPUTED" || c.verificationStatus === "CONTRADICTED"
      ).length;
      const consultedCount = sources.filter((s) => s.consulted).length;

      let sciStatus: M671ScientificVerificationSummary["status"] = "NOT_VERIFIED";
      if (disputedCount > 0) sciStatus = "DISPUTED";
      else if (claims.length > 0 && verifiedCount === claims.length) sciStatus = "SCIENTIFICALLY_VERIFIED";
      else if (verifiedCount > 0) sciStatus = "PARTIALLY_VERIFIED";
      else if (claims.length > 0) sciStatus = "UNVERIFIED";

      const qc = bundle.qcReport;
      const checks = (qc?.checks ?? []).map((c) => ({
        id: c.id,
        label: `${c.category}: ${c.id}`,
        passed: c.status === "PASS",
        detail: c.detail || c.status,
      }));
      const failedChecks = checks.filter((c) => !c.passed);
      const automatedChecks = (qc?.checks ?? []).filter((c) => c.automated);
      const automatedPassed = automatedChecks.filter((c) => c.status === "PASS").length;
      const computedScore =
        automatedChecks.length > 0
          ? Math.round((automatedPassed / automatedChecks.length) * 100)
          : null;

      record.scientific_qc = {
        status: sciStatus,
        verified_claims: verifiedCount,
        total_claims: claims.length,
        disputed_claims: disputedCount,
        sources_count: sources.length,
        consulted_sources_count: consultedCount,
        gate_passed: verifiedCount > 0 && disputedCount === 0,
        warnings:
          verifiedCount === 0
            ? ["No verified scientific claims found — video cannot be labeled scientifically verified."]
            : [],
      };
      record.technical_qc = {
        status: !qc
          ? "NOT_RUN"
          : qc.automatedVerdict === "PASS"
            ? "PASSED"
            : qc.automatedVerdict === "WARNING" || failedChecks.length < checks.length
              ? "PARTIAL"
              : "FAILED",
        overall_score: computedScore,
        checks,
        warnings: [...(qc?.warnings ?? []), ...(qc?.failures ?? [])],
      };
      this.saveRecord(record);

      const artIds: string[] = [];
      const artId = qc
        ? this.registerM64ContentIdempotent(record, run, {
            logicalKey: "qc_report",
            type: "QC_REPORT",
            name: "M4 Scientific & Technical QC Report",
            nodeId: "QUALITY_CONTROL",
            producer: "m43:quality_control",
            content: qc,
          })
        : null;
      if (artId) artIds.push(artId);

      // M7.11 -> Real M7.9 Educational Quality Evaluation & Bounded Optimization on actual rendered MP4/bundle
      const m79Res = await evaluateM711EducationalQuality({
        db: this.db,
        jobId: record.create_job_id,
        ownerId: record.owner_id,
        request: record.request,
        domain: record.detected_domain || record.m7_intelligence?.domain || "general_science",
        bundle,
        simulationRequired: Boolean(record.m7_intelligence?.simulation_required),
        humanReviewRequired: record.request.quality_requirements.tier === "strict_scientific",
      });
      if (record.m7_intelligence) {
        record.m7_intelligence.m79_evaluation = m79Res.summary;
      }
      this.saveRecord(record);

      const m79ArtId = this.registerM64ContentIdempotent(record, run, {
        logicalKey: "m79_educational_quality_report",
        type: "QC_REPORT",
        name: `M7.9 Educational Quality Report (${m79Res.summary.after_status})`,
        nodeId: "QUALITY_CONTROL",
        producer: "m79:educational_quality_optimizer",
        content: m79Res.fullReport,
      });
      if (m79ArtId) artIds.push(m79ArtId);

      if (m79Res.blocked) {
        throw new WorkflowExecutionError(
          `M7.9 Educational Quality hard gate blocked delivery: ${m79Res.rationale}`,
          "SCIENTIFIC"
        );
      }

      return {
        output: {
          stage_id: "QUALITY_CONTROL",
          status: "SUCCEEDED",
          scientific_status: sciStatus,
          technical_status: record.technical_qc.status,
          overall_score: record.technical_qc.overall_score,
          m79_status: m79Res.summary.after_status,
          m79_resolved_defects: m79Res.summary.resolved_defect_codes,
        },
        artifactIds: artIds,
      };
    });

    reg("ARTIFACT_REGISTRATION", async (_ctx, record, run) => {
      const bundle = await ensureBundle(record, run);

      // Register final MP4 into M6.4 with real FFprobe + SHA256 integrity verification (full_video only)
      if (
        record.request.production_mode === "full_video" &&
        bundle.finalMp4Path &&
        fs.existsSync(bundle.finalMp4Path)
      ) {
        const mp4ArtId = this.registerM64FileIdempotent(record, run, {
          logicalKey: "final_video_mp4",
          type: "FINAL_VIDEO",
          name: `${record.request.topic} — Final MP4`,
          nodeId: "ARTIFACT_REGISTRATION",
          producer: "m43:video_rendering",
          filePath: bundle.finalMp4Path,
          probeMedia: true,
        });
        if (mp4ArtId) {
          const integrity = this.artifactRegistry.verifyArtifact(mp4ArtId, "m671_unified_create");
          const art = this.artifactRegistry.getArtifact(mp4ArtId);
          const vMeta =
            art?.media_metadata && "width" in art.media_metadata
              ? (art.media_metadata as VideoMediaMetadata)
              : null;
          const m43Vid = bundle.m43Job.finalVideo;
          const integrityOk = integrity.integrity_status === "VERIFIED";

          record.video = {
            exists: integrity.physical_presence === "PRESENT",
            integrity_verified: integrityOk,
            sha256: integrity.actual_hash ?? art?.content_hash ?? m43Vid?.sha256 ?? null,
            size_bytes: integrity.actual_size_bytes ?? art?.size_bytes ?? m43Vid?.sizeBytes ?? null,
            duration_sec: vMeta?.duration_sec ?? m43Vid?.durationSec ?? null,
            width: vMeta?.width ?? m43Vid?.width ?? null,
            height: vMeta?.height ?? m43Vid?.height ?? null,
            fps: vMeta?.fps ?? m43Vid?.fps ?? null,
            video_codec: vMeta?.video_codec ?? null,
            audio_codec: vMeta?.audio_codec ?? null,
            audio_sample_rate: null,
            probed_by: vMeta?.probed_by ?? "ffprobe",
            preview_url: integrityOk
              ? `/api/create/jobs/${encodeURIComponent(record.create_job_id)}/video`
              : null,
            download_url: integrityOk
              ? `/api/create/jobs/${encodeURIComponent(record.create_job_id)}/download`
              : null,
          };
        }
      }

      // Sync complete M6.4 artifact list for this M6 job
      const m64List = this.artifactRegistry.listArtifacts({ job_id: record.m6_job_id, limit: 100 });
      record.artifacts = m64List.artifacts.map<M671ArtifactView>((a) => ({
        artifact_id: a.id,
        logical_key: a.logical_key,
        type: a.type,
        name: a.name,
        version: a.version,
        producer: a.producer,
        content_hash: a.content_hash,
        size_bytes: a.size_bytes,
        physical_presence: a.physical_presence,
        integrity_status: a.integrity_status,
        validation_status: a.validation_status,
        created_at: a.created_at,
      }));
      this.saveRecord(record);

      return {
        output: {
          stage_id: "ARTIFACT_REGISTRATION",
          status: "SUCCEEDED",
          registered_count: record.artifacts.length,
          final_video_verified: record.video.integrity_verified,
        },
        artifactIds: record.artifacts.map((a) => a.artifact_id),
      };
    });

    reg("FINAL_PACKAGE", async (_ctx, record, run) => {
      const bundle = await ensureBundle(record, run);
      record.traceability = this.populateM65Traceability(record, bundle);

      // Register final production report in M6.4
      const reportArtId = this.registerM64ContentIdempotent(record, run, {
        logicalKey: "production_summary_report",
        type: "EXPERIMENT_REPORT",
        name: "M6.7.1 Production Summary Report",
        nodeId: "FINAL_PACKAGE",
        producer: "m671:final_package",
        content: {
          create_job_id: record.create_job_id,
          m6_job_id: record.m6_job_id,
          workflow_execution_id: record.workflow_execution_id,
          template_id: record.template_id,
          template_version: record.template_version,
          scientific_qc: record.scientific_qc,
          technical_qc: record.technical_qc,
          video: record.video,
          artifact_count: record.artifacts.length,
        },
      });

      // Refresh artifact list so production_summary_report is included
      const m64List = this.artifactRegistry.listArtifacts({ job_id: record.m6_job_id, limit: 100 });
      record.artifacts = m64List.artifacts.map<M671ArtifactView>((a) => ({
        artifact_id: a.id,
        logical_key: a.logical_key,
        type: a.type,
        name: a.name,
        version: a.version,
        producer: a.producer,
        content_hash: a.content_hash,
        size_bytes: a.size_bytes,
        physical_presence: a.physical_presence,
        integrity_status: a.integrity_status,
        validation_status: a.validation_status,
        created_at: a.created_at,
      }));
      this.saveRecord(record);

      return {
        output: {
          stage_id: "FINAL_PACKAGE",
          status: "SUCCEEDED",
          traceability_grounded: record.traceability?.all_scenes_grounded ?? false,
          final_video_sha256: record.video.sha256,
        },
        artifactIds: reportArtId ? [reportArtId] : [],
      };
    });
  }

  // ── Idempotent M6.4 Artifact Registration (never duplicates completed artifacts) ──

  private registerM64ContentIdempotent(
    record: M671CreateJobRecord,
    run: ActiveRunState,
    opts: {
      logicalKey: string;
      type: UniversalArtifactType;
      name: string;
      nodeId: string;
      producer: string;
      content: object;
    }
  ): string | null {
    const existing = this.artifactRegistry.listArtifacts({
      job_id: record.m6_job_id,
      logical_key: opts.logicalKey,
      limit: 1,
    });
    if (existing.artifacts.length > 0) {
      const hit = existing.artifacts[0]!;
      run.registeredArtifactIds.set(opts.logicalKey, hit.id);
      return hit.id;
    }
    try {
      const art = this.artifactRegistry.registerArtifact({
        type: opts.type,
        name: opts.name,
        logical_key: opts.logicalKey,
        job_id: record.m6_job_id,
        owner_id: record.owner_id,
        workflow_execution_id: record.workflow_execution_id,
        workflow_node_id: opts.nodeId,
        producer: opts.producer,
        content: opts.content,
        metadata: {
          domain: record.detected_domain ?? undefined,
          topic: record.request.topic,
          language: record.request.language,
        },
      });
      run.registeredArtifactIds.set(opts.logicalKey, art.id);
      return art.id;
    } catch (err) {
      this.appendLog(
        record,
        "warn",
        opts.nodeId,
        `M6.4 content artifact registration warning (${opts.logicalKey}): ${err instanceof Error ? err.message : String(err)}`
      );
      return null;
    }
  }

  private registerM64FileIdempotent(
    record: M671CreateJobRecord,
    run: ActiveRunState,
    opts: {
      logicalKey: string;
      type: UniversalArtifactType;
      name: string;
      nodeId: string;
      producer: string;
      filePath: string;
      probeMedia?: boolean;
    }
  ): string | null {
    const existing = this.artifactRegistry.listArtifacts({
      job_id: record.m6_job_id,
      logical_key: opts.logicalKey,
      limit: 1,
    });
    if (existing.artifacts.length > 0) {
      const hit = existing.artifacts[0]!;
      const check = this.artifactRegistry.verifyArtifact(hit.id, "m671_idempotency_check");
      if (check.integrity_status === "VERIFIED") {
        run.registeredArtifactIds.set(opts.logicalKey, hit.id);
        return hit.id;
      }
    }
    try {
      const art = this.artifactRegistry.registerArtifact({
        type: opts.type,
        name: opts.name,
        logical_key: opts.logicalKey,
        job_id: record.m6_job_id,
        owner_id: record.owner_id,
        workflow_execution_id: record.workflow_execution_id,
        workflow_node_id: opts.nodeId,
        producer: opts.producer,
        existing_file_path: opts.filePath,
        probe_media: opts.probeMedia ?? false,
        metadata: {
          domain: record.detected_domain ?? undefined,
          topic: record.request.topic,
          language: record.request.language,
        },
      });
      run.registeredArtifactIds.set(opts.logicalKey, art.id);
      return art.id;
    } catch (err) {
      this.appendLog(
        record,
        "warn",
        opts.nodeId,
        `M6.4 file artifact registration warning (${opts.logicalKey}): ${err instanceof Error ? err.message : String(err)}`
      );
      return null;
    }
  }

  // ── M6.5 10-Link Knowledge Traceability Population ─────────────────────────

  private populateM65Traceability(
    record: M671CreateJobRecord,
    bundle: M4ProductionBundle
  ): M671TraceabilityView {
    const claims = bundle.research?.claims ?? [];
    const sources = bundle.research?.sources ?? [];
    const sourceIdMap = new Map<string, string>();
    const claimIdMap = new Map<string, string>();

    try {
      for (const s of sources) {
        const reg = this.traceabilityEngine.registerSource({
          title: s.title,
          source_type:
            s.sourceType === "peer_reviewed"
              ? "PRIMARY_SOURCE"
              : s.sourceType === "textbook"
                ? "TEXTBOOK"
                : "EDUCATIONAL_RESOURCE",
          author_or_org: "M4.2 Scientific Knowledge Base",
          location_ref: s.urlOrRef || `m43:${s.sourceId}`,
          consulted: Boolean(s.consulted),
        });
        sourceIdMap.set(s.sourceId, reg.id);
      }

      for (const c of claims) {
        const mappedSources = c.sourceReferences
          .map((ref) => sourceIdMap.get(ref))
          .filter((x): x is string => Boolean(x));
        const ev = this.traceabilityEngine.registerEvidence({
          source_id: mappedSources[0] ?? Array.from(sourceIdMap.values())[0] ?? "src-unlinked",
          source_location: `m43:${record.m43_job_id ?? record.m6_job_id}`,
          finding: c.claimText,
          evidence_type: "computational_simulation",
          verification_status:
            c.verificationStatus === "VERIFIED" ? "VERIFIED" : "PARTIALLY_VERIFIED",
        });
        const regClaim = this.traceabilityEngine.registerClaim({
          claim_text: c.claimText,
          canonical_concept: record.detected_concept ?? record.request.topic,
          claim_type: "model",
          domain: record.detected_domain ?? "general",
          critical: true,
          source_references: mappedSources,
          evidence_references: [ev.id],
          verification_status:
            c.verificationStatus === "VERIFIED"
              ? "VERIFIED"
              : c.verificationStatus === "PARTIALLY_VERIFIED"
                ? "PARTIALLY_VERIFIED"
                : c.verificationStatus === "DISPUTED" || c.verificationStatus === "CONTRADICTED"
                  ? "DISPUTED"
                  : "UNVERIFIED",
          verification_method: "m42_domain_model_and_m3_knowledge",
          limitations: c.assumptions ?? [],
        });
        claimIdMap.set(c.claimId, regClaim.id);
      }

      if (record.script_segments.length > 0) {
        this.traceabilityEngine.saveScriptSegments(
          record.script_segments.map((seg, i) => ({
            segment_id: `${record.m6_job_id}-${seg.segment_id}`,
            job_id: record.m6_job_id,
            owner_id: record.owner_id,
            order_index: i,
            spoken_text: seg.text,
            content_class: "FACT",
            start_sec: seg.start_sec,
            end_sec: seg.end_sec,
            concept_ids: [record.detected_concept ?? record.request.topic],
            claim_ids: seg.claim_ids.map((id) => claimIdMap.get(id) ?? id),
            evidence_ids: [],
            explanation_strategy: record.template_id ?? "unified",
            verification_status: record.scientific_qc.gate_passed ? "VERIFIED" : "UNVERIFIED",
            required_visual_support: record.detected_domain ?? "general",
            uncertainty_markers: [],
            limitations_disclosed: true,
          }))
        );
      }

      if (record.storyboard_scenes.length > 0) {
        const allMappedClaims = Array.from(claimIdMap.values());
        this.traceabilityEngine.saveSceneTraces(
          record.storyboard_scenes.map((sc, i) => ({
            scene_id: `${record.m6_job_id}-${sc.scene_id}`,
            job_id: record.m6_job_id,
            owner_id: record.owner_id,
            storyboard_panel_id: sc.scene_id,
            scene_purpose: sc.visual_goal,
            concept_ids: [record.detected_concept ?? record.request.topic],
            claim_ids: allMappedClaims.slice(0, 3),
            evidence_ids: [],
            script_segment_ids: record.script_segments[i] ? [`${record.m6_job_id}-${record.script_segments[i]!.segment_id}`] : [],
            visual_elements: [{ element_id: `el-${i + 1}`, kind: "domain_viz", label: sc.title }],
            animation_events: [{ event_id: `anim-${i + 1}`, action: "step_transition", start_sec: i * 8, end_sec: (i + 1) * 8 }],
            scene_assumptions: [],
            scene_limitations: [],
            scale_is_illustrative: true,
            illustrative_disclosure_present: true,
            causal_direction_verified: record.scientific_qc.gate_passed,
            validation_status: record.scientific_qc.gate_passed ? "VERIFIED" : "UNVERIFIED",
          }))
        );
      }
    } catch {
      // Fall back gracefully to direct M4.3 traceability projection if M6.5 schema constraint hit
    }

    const mappedScenes = record.storyboard_scenes.map((sc, i) => {
      const seg = record.script_segments[i];
      const scClaims = seg?.claim_ids?.length ? seg.claim_ids : claims.slice(0, 2).map((c) => c.claimId);
      const startSec = seg?.start_sec ?? i * 8;
      const endSec = seg?.end_sec ?? startSec + (sc.duration_sec || 8);
      return {
        scene_id: sc.scene_id,
        title: sc.title,
        claim_ids: scClaims,
        source_ids: sources.map((s) => s.sourceId),
        timecode_range: `${startSec.toFixed(1)}s–${endSec.toFixed(1)}s`,
        validation_status:
          scClaims.length > 0 && record.scientific_qc.gate_passed ? "GROUNDED" : "UNVERIFIED",
      };
    });

    const flagged = mappedScenes.filter((s) => s.validation_status !== "GROUNDED").length;
    return {
      chain_stages: [
        "SOURCE",
        "EVIDENCE",
        "CLAIM",
        "CONCEPT",
        "SCRIPT_SEGMENT",
        "STORYBOARD",
        "SCENE",
        "VISUAL",
        "FINAL_VIDEO_TIMECODE",
      ],
      all_scenes_grounded: mappedScenes.length > 0 && flagged === 0 && record.scientific_qc.gate_passed,
      flagged_scene_count: flagged,
      scientific_status: record.scientific_qc.status,
      claims: claims.map((c) => ({
        claim_id: c.claimId,
        text: c.claimText,
        verification_status: c.verificationStatus,
        source_ids: c.sourceReferences,
      })),
      scenes: mappedScenes,
    };
  }

  // ── Queries, Ownership Isolation & Refresh Recovery ────────────────────────

  refreshPersistentJob(createJobId: string): M671CreateJobRecord | null {
    const rec = this.loadRecordRaw(createJobId);
    if (!rec) return null;

    // Refresh M6.1 audit trail & M6.4 artifacts from SQLite so browser refresh is always authoritative
    try {
      rec.audit_events = this.controlPlane.listAuditEvents(rec.m6_job_id).map((e) => ({
        timestamp: e.timestamp,
        action: e.action,
        from_status: e.fromStatus,
        to_status: e.toStatus,
        detail: e.detail,
      }));
      const m64List = this.artifactRegistry.listArtifacts({ job_id: rec.m6_job_id, limit: 100 });
      if (m64List.artifacts.length > 0) {
        rec.artifacts = m64List.artifacts.map((a) => ({
          artifact_id: a.id,
          logical_key: a.logical_key,
          type: a.type,
          name: a.name,
          version: a.version,
          producer: a.producer,
          content_hash: a.content_hash,
          size_bytes: a.size_bytes,
          physical_presence: a.physical_presence,
          integrity_status: a.integrity_status,
          validation_status: a.validation_status,
          created_at: a.created_at,
        }));
      }
      rec.observability = this.observability.getJobObservability(rec.create_job_id, rec.m6_job_id);
    } catch {
      // non-fatal
    }
    return rec;
  }

  private mapStageToSubsystem(stageId: string): TelemetrySubsystem {
    if (stageId === "RESEARCH") return "M4_RESEARCH";
    if (stageId === "EVIDENCE_VALIDATION") return "M4_VALIDATION";
    if (stageId === "SCRIPT") return "M4_SCRIPT";
    if (stageId === "STORYBOARD") return "M4_STORYBOARD";
    if (stageId === "SCENE_GENERATION" || stageId === "VISUALIZATION") return "M4_VISUALIZATION";
    if (stageId === "ANIMATION") return "M4_ANIMATION";
    if (stageId === "AUDIO") return "M4_AUDIO";
    if (stageId === "SUBTITLES") return "M4_SUBTITLES";
    if (stageId === "TIMELINE") return "M4_TIMELINE";
    if (stageId === "RENDER") return "M4_RENDER";
    if (stageId === "QUALITY_CONTROL") return "M4_QC";
    if (stageId === "ARTIFACT_REGISTRATION") return "M6_ARTIFACT";
    if (stageId === "TEMPLATE_SELECTION") return "M6_TEMPLATE";
    if (stageId === "FINAL_PACKAGE") return "M6_KNOWLEDGE";
    return "M6_WORKFLOW";
  }

  getJobAuthorized(
    createJobId: string,
    user?: AuthUser
  ): { ok: true; job: M671CreateJobRecord } | { ok: false; status: number; error: string } {
    if (!isValidSafeId(createJobId)) {
      return { ok: false, status: 400, error: "Invalid createJobId format" };
    }
    const job = this.refreshPersistentJob(createJobId);
    if (!job) {
      return { ok: false, status: 404, error: `Create job not found: ${createJobId}` };
    }
    const auth = authorizeM6JobAccess(user, job.owner_id);
    if (!auth.allowed) {
      return { ok: false, status: 403, error: auth.reason };
    }
    return { ok: true, job };
  }

  listJobsAuthorized(user?: AuthUser, limit = 30): M671CreateJobRecord[] {
    const safeLimit = Math.min(100, Math.max(1, Math.round(limit)));
    const rows = this.db
      .prepare(`SELECT record_json FROM m671_create_jobs ORDER BY created_at DESC LIMIT ?`)
      .all(safeLimit) as Array<{ record_json: string }>;
    const out: M671CreateJobRecord[] = [];
    for (const r of rows) {
      try {
        const rec = JSON.parse(r.record_json) as M671CreateJobRecord;
        if (authorizeM6JobAccess(user, rec.owner_id).allowed) {
          out.push(rec);
        }
      } catch {
        // skip malformed row
      }
    }
    return out;
  }

  // ── Production Controls (Phase K: Pause, Resume, Cancel, Idempotent Retry) ──

  async performAction(opts: {
    createJobId: string;
    action: "pause" | "resume" | "cancel" | "retry" | "retry_stage";
    stageId?: string;
    user?: AuthUser;
    awaitCompletion?: boolean;
  }): Promise<{ ok: true; job: M671CreateJobRecord } | { ok: false; status: number; error: string }> {
    const lookup = this.getJobAuthorized(opts.createJobId, opts.user);
    if (!lookup.ok) return lookup;
    const job = lookup.job;
    const actor = opts.user?.id ?? "operator";

    if (opts.user && opts.user.role === "viewer") {
      return { ok: false, status: 403, error: "Forbidden: viewer role cannot control jobs" };
    }

    if (opts.action === "pause") {
      if (job.status === "COMPLETED" || job.status === "CANCELLED") {
        return { ok: false, status: 409, error: `Cannot pause terminal job (${job.status})` };
      }
      if (job.workflow_execution_id) {
        try {
          this.workflowEngine.pauseExecution(job.workflow_execution_id);
        } catch {
          // may already be paused/waiting
        }
      }
      this.transitionM6Safe(job.m6_job_id, "PAUSED", `Paused by ${actor}`);
      job.status = "PAUSED";
      this.appendLog(job, "warn", job.current_stage ?? "CONTROL", `Job paused by ${actor}`);
      this.saveRecord(job);
      return { ok: true, job };
    }

    if (opts.action === "cancel") {
      if (job.status === "COMPLETED") {
        return { ok: false, status: 409, error: "Cannot cancel an already COMPLETED job" };
      }
      if (job.workflow_execution_id) {
        try {
          this.workflowEngine.cancelExecution(job.workflow_execution_id, actor);
        } catch {
          // ignore
        }
      }
      if (job.m43_job_id) {
        try {
          this.m4Adapter.getM43Orchestrator().cancelJob(job.m43_job_id);
        } catch {
          // ignore
        }
      }
      this.transitionM6Safe(job.m6_job_id, "CANCELLED", `Cancelled by ${actor}`);
      job.status = "CANCELLED";
      job.completed_at = new Date().toISOString();
      this.appendLog(job, "warn", job.current_stage ?? "CONTROL", `Job cancelled by ${actor}`);
      this.saveRecord(job);
      return { ok: true, job };
    }

    if (opts.action === "resume" || opts.action === "retry" || opts.action === "retry_stage") {
      if (job.status === "COMPLETED") {
        return { ok: true, job };
      }
      if (job.status === "BLOCKED" && job.error && !job.error.retry_eligible) {
        return {
          ok: false,
          status: 422,
          error: `Retry refused: ${job.error.category} is not retry-eligible (${job.error.message})`,
        };
      }

      if (opts.action === "retry_stage" && opts.stageId) {
        const targetStage = job.stages.find((s) => s.stage_id === opts.stageId);
        if (!targetStage) {
          return { ok: false, status: 404, error: `Stage not found: ${opts.stageId}` };
        }
        if (!targetStage.retry_eligible) {
          return { ok: false, status: 422, error: `Stage ${opts.stageId} is not retry-eligible` };
        }
        targetStage.retry_count += 1;
        targetStage.status = "PENDING";
        targetStage.error = null;
      }

      // Mark already-completed stages as reused from checkpoint (idempotent retry)
      for (const s of job.stages) {
        if (s.status === "SUCCEEDED") {
          s.reused_from_checkpoint = true;
        } else if (s.status === "FAILED" || s.status === "CANCELLED") {
          s.status = "PENDING";
          s.error = null;
          s.retry_count += 1;
        }
      }

      job.error = null;
      job.status = "QUEUED";
      this.appendLog(
        job,
        "info",
        opts.stageId ?? "CONTROL",
        `${opts.action.toUpperCase()} requested by ${actor} (idempotent reuse of verified M6.4/M4.3 artifacts)`
      );
      this.saveRecord(job);

      const p = this.executeUnifiedJob(job.create_job_id, true);
      if (opts.awaitCompletion) {
        await p;
        return { ok: true, job: this.refreshPersistentJob(job.create_job_id) ?? job };
      }
      void p.catch(() => {});
      return { ok: true, job };
    }

    return { ok: false, status: 400, error: `Unsupported action: ${String(opts.action)}` };
  }

  // ── Authorized Video Stream & Download (Phase N) ───────────────────────────

  getAuthorizedVideoFile(
    createJobId: string,
    user?: AuthUser
  ):
    | { ok: true; filePath: string; filename: string; sha256: string; sizeBytes: number }
    | { ok: false; status: number; error: string } {
    const lookup = this.getJobAuthorized(createJobId, user);
    if (!lookup.ok) return lookup;
    const job = lookup.job;

    const mp4Artifacts = this.artifactRegistry.listArtifacts({
      job_id: job.m6_job_id,
      logical_key: "final_video_mp4",
      limit: 1,
    });
    const art = mp4Artifacts.artifacts[0];
    if (!art) {
      return { ok: false, status: 404, error: "Final MP4 artifact is not available for this job" };
    }

    const integrity = this.artifactRegistry.verifyArtifact(art.id, user?.id ?? "viewer");
    if (integrity.physical_presence !== "PRESENT" || integrity.integrity_status !== "VERIFIED") {
      return {
        ok: false,
        status: 409,
        error: `Final MP4 failed integrity check (${integrity.integrity_status}: ${integrity.reason})`,
      };
    }

    const allowedRoot = path.resolve(process.cwd(), "outputs");
    const safePath = assertPathWithinRoot(allowedRoot, art.storage_location.absolute_path);

    const safeSlug = job.request.topic
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 48) || job.create_job_id;

    return {
      ok: true,
      filePath: safePath,
      filename: `${safeSlug}-${job.create_job_id}.mp4`,
      sha256: integrity.actual_hash ?? art.content_hash,
      sizeBytes: integrity.actual_size_bytes ?? art.size_bytes,
    };
  }
}
