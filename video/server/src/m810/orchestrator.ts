/**
 * M8.10 — Unified One-Click Universal Experience Orchestrator
 *
 * Orchestrates existing M7.9/M7.10, M8.1–M8.9, and all 17 canonical Skills through
 * 11 typed observable stages with:
 *  - Dependency-aware parallel execution for independent stages
 *  - Version-safe deterministic caching (never reuses stale/incompatible outputs)
 *  - Safe stage-level retries, cancellation, and resumable state tracking
 *  - Optional audio tolerance vs. hard blocking on core semantic/model/M8.8 critical failures
 *  - Unified scene editing with dependency-aware selective revalidation
 *  - Immutable multi-tenant experience versioning (Save, Duplicate, Reopen, Compare, Restore, Reproduce)
 */
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { getSharedM87Composer, applyP1CreativeDirection, applyStoryboardDirective, type M87ComposedExperience, type M87ExperienceComposerEngine } from "../m87/index.js";
import { getSharedM88QualityEngine, type M88InteractiveExperienceQualityEngine, type M88QualityReport } from "../m88/index.js";
import {
  assertTenantOwnership,
  getSharedM89ExportManager,
  listM89Formats,
  type M89ExportFormatId,
  type M89ExportJob,
  type M89ExportOptions,
  type M89UniversalExperienceExporter,
} from "../m89/index.js";
import {
  M810_SCHEMA_VERSION,
  type M810CreateRequest,
  type M810CreationJob,
  type M810ExperienceVersion,
  type M810StageId,
  type M810StageResult,
} from "./types.js";
import { buildM810SemanticTruth, buildTraceableRoutingPlan, inspectCanonical17SkillsOnDisk } from "./skillRouter.js";

const STAGE_DEFS: ReadonlyArray<{ id: M810StageId; label: string; deps: M810StageId[]; parallelGroup: number }> = [
  { id: "input_validation", label: "Validating topic & request", deps: [], parallelGroup: 0 },
  { id: "semantic_understanding", label: "Understanding topic (M7.9/M7.10)", deps: ["input_validation"], parallelGroup: 1 },
  { id: "domain_concept_planning", label: "Planning domain concepts & objectives", deps: ["semantic_understanding"], parallelGroup: 2 },
  { id: "engine_skill_routing", label: "Routing 17 canonical Skills & M8 engines", deps: ["semantic_understanding"], parallelGroup: 2 },
  { id: "visualization_model_execution", label: "Executing real models & visualizations (M8.1–M8.6)", deps: ["domain_concept_planning", "engine_skill_routing"], parallelGroup: 3 },
  { id: "scene_composition", label: "Composing multi-modal scenes (M8.7)", deps: ["visualization_model_execution"], parallelGroup: 4 },
  { id: "audio_subtitle_generation", label: "Generating narration & synchronizing subtitles", deps: ["scene_composition"], parallelGroup: 5 },
  { id: "experience_assembly", label: "Assembling unified interactive experience", deps: ["scene_composition", "audio_subtitle_generation"], parallelGroup: 6 },
  { id: "quality_validation", label: "Running 15-validator M8.8 quality gate", deps: ["experience_assembly"], parallelGroup: 7 },
  { id: "automatic_repair_revalidation", label: "Safe automatic repair & revalidation", deps: ["quality_validation"], parallelGroup: 8 },
  { id: "preview_and_export_prep", label: "Preparing preview, versioning & exports (M8.9)", deps: ["automatic_repair_revalidation"], parallelGroup: 9 },
];

function computeDependencyCacheKey(req: M810CreateRequest): string {
  const norm = JSON.stringify({
    topic: req.topic.trim().toLowerCase(),
    language: req.language ?? "auto",
    audienceLevel: req.audienceLevel ?? "intermediate",
    experienceType: req.experienceType ?? "auto",
    depth: req.depth ?? "standard",
    seed: req.seed ?? 42,
    sceneCount: req.options?.sceneCount ?? null,
    designPlanStoryboard: req.options?.designPlanStoryboard ?? null,
    schema: M810_SCHEMA_VERSION,
  });
  return crypto.createHash("sha256").update(norm).digest("hex").slice(0, 16);
}

function captureResourceSnapshot(totalMs: number, stageDurations: Record<string, number>, cacheHits: number) {
  const mem = process.memoryUsage();
  return {
    totalDurationMs: Number(totalMs.toFixed(2)),
    stageDurationsMs: stageDurations,
    cacheHits,
    memoryRssMb: Number((mem.rss / (1024 * 1024)).toFixed(2)),
    heapUsedMb: Number((mem.heapUsed / (1024 * 1024)).toFixed(2)),
    cpuCount: os.cpus().length,
    platform: `${process.platform}-${process.arch}`,
    providerPolicy: "LOCAL_FREE_PREFERRED_NO_PAID_SWITCH" as const,
    externalPaidApiCalls: 0,
    estimatedPaidCostUsd: 0,
  };
}

export class M810UniversalExperienceCreator {
  private readonly storeDir: string;
  private readonly jobsPath: string;
  private readonly versionsPath: string;
  private readonly jobs = new Map<string, M810CreationJob>();
  private readonly versions = new Map<string, M810ExperienceVersion>();
  private readonly experienceCache = new Map<string, { experience: M87ComposedExperience; cachedAt: string }>();
  private readonly cancelFlags = new Set<string>();
  private readonly composer: M87ExperienceComposerEngine;
  private readonly qualityEngine: M88InteractiveExperienceQualityEngine;
  private readonly exporter: M89UniversalExperienceExporter;

  constructor(opts?: {
    storeDir?: string;
    composer?: M87ExperienceComposerEngine;
    qualityEngine?: M88InteractiveExperienceQualityEngine;
    exporter?: M89UniversalExperienceExporter;
  }) {
    this.storeDir = path.resolve(opts?.storeDir ?? path.resolve(process.cwd(), "data", "m810_creator"));
    fs.mkdirSync(this.storeDir, { recursive: true });
    this.jobsPath = path.join(this.storeDir, "m810_jobs.json");
    this.versionsPath = path.join(this.storeDir, "m810_versions.json");
    this.composer = opts?.composer ?? getSharedM87Composer();
    this.qualityEngine = opts?.qualityEngine ?? getSharedM88QualityEngine();
    this.exporter = opts?.exporter ?? getSharedM89ExportManager();
    this.loadStore();
  }

  private loadStore(): void {
    try {
      if (fs.existsSync(this.jobsPath)) {
        const list = JSON.parse(fs.readFileSync(this.jobsPath, "utf8")) as M810CreationJob[];
        if (Array.isArray(list)) for (const j of list) if (j?.jobId) this.jobs.set(j.jobId, j);
      }
      if (fs.existsSync(this.versionsPath)) {
        const list = JSON.parse(fs.readFileSync(this.versionsPath, "utf8")) as M810ExperienceVersion[];
        if (Array.isArray(list)) for (const v of list) if (v?.versionId) this.versions.set(v.versionId, v);
      }
    } catch {
      /* ignore corrupt disk state */
    }
  }

  private persistStore(): void {
    fs.mkdirSync(this.storeDir, { recursive: true });
    fs.writeFileSync(this.jobsPath, JSON.stringify([...this.jobs.values()].slice(-100), null, 2), "utf8");
    fs.writeFileSync(this.versionsPath, JSON.stringify([...this.versions.values()].slice(-200), null, 2), "utf8");
  }

  listCanonicalSkills() {
    return inspectCanonical17SkillsOnDisk();
  }

  listJobs(actor: { id: string; role: string }): M810CreationJob[] {
    return [...this.jobs.values()]
      .filter((j) => actor.role === "admin" || j.ownerId === actor.id)
      .sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1))
      .map((j) => structuredClone(j));
  }

  getJob(jobId: string, actor: { id: string; role: string }): M810CreationJob | undefined {
    const job = this.jobs.get(jobId);
    if (!job) return undefined;
    assertTenantOwnership(actor, job.ownerId, `creation job "${jobId}"`);
    return structuredClone(job);
  }

  cancelJob(jobId: string, actor: { id: string; role: string }): M810CreationJob {
    const job = this.jobs.get(jobId);
    if (!job) throw new Error(`RESOURCE_NOT_FOUND: Creation job "${jobId}" not found.`);
    assertTenantOwnership(actor, job.ownerId, `creation job "${jobId}"`);
    this.cancelFlags.add(jobId);
    if (!["COMPLETED", "FAILED", "BLOCKED", "CANCELLED"].includes(job.status)) {
      job.status = "CANCELLED";
      job.updatedAt = new Date().toISOString();
      job.completedAt = job.updatedAt;
      this.persistStore();
    }
    return structuredClone(job);
  }

  private makeStage(def: (typeof STAGE_DEFS)[number]): M810StageResult {
    return {
      stageId: def.id,
      label: def.label,
      status: "PENDING",
      dependencies: [...def.deps],
      parallelGroup: def.parallelGroup,
      durationMs: 0,
      attempts: 0,
      cacheHit: false,
      summary: "Waiting for prerequisite stages",
      warnings: [],
    };
  }

  private async runStage<T>(
    job: M810CreationJob,
    stageId: M810StageId,
    fn: (stage: M810StageResult) => Promise<T>,
    opts?: { maxRetries?: number }
  ): Promise<T> {
    const stage = job.stages.find((s) => s.stageId === stageId)!;
    const maxAttempts = Math.min(3, Math.max(1, (opts?.maxRetries ?? 0) + 1));

    if (this.cancelFlags.has(job.jobId) || job.request.options?.simulateCancelAtStage === stageId) {
      stage.status = "CANCELLED";
      stage.summary = `Cancelled before executing ${stageId}`;
      this.cancelFlags.add(job.jobId);
      throw new Error(`JOB_CANCELLED:${stageId}`);
    }

    job.currentStageId = stageId;
    stage.startedAt = new Date().toISOString();
    stage.status = "RUNNING";
    const t0 = performance.now();

    let lastErr: unknown;
    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      stage.attempts = attempt;
      try {
        const res = await fn(stage);
        stage.durationMs = Number((performance.now() - t0).toFixed(2));
        stage.completedAt = new Date().toISOString();
        if (stage.status === "RUNNING") {
          stage.status = stage.cacheHit
            ? "COMPLETED_FROM_CACHE"
            : stage.warnings.length > 0
              ? "COMPLETED_WITH_WARNING"
              : "COMPLETED";
        }
        job.completedStageCount = job.stages.filter((s) =>
          ["COMPLETED", "COMPLETED_FROM_CACHE", "COMPLETED_WITH_WARNING"].includes(s.status)
        ).length;
        job.updatedAt = stage.completedAt;
        return res;
      } catch (err) {
        lastErr = err;
        if (attempt === maxAttempts) {
          stage.durationMs = Number((performance.now() - t0).toFixed(2));
          stage.completedAt = new Date().toISOString();
          stage.status = "FAILED";
          stage.error = {
            code: (err as Error & { code?: string })?.code ?? "STAGE_EXECUTION_FAILED",
            message: err instanceof Error ? err.message : String(err),
            recoverable: stageId === "audio_subtitle_generation",
          };
          throw err;
        }
      }
    }
    throw lastErr;
  }

  /**
   * Main One-Click Universal Experience Creation entry point.
   * Works with ONLY `{ topic: "..." }` — all optional parameters default sensibly.
   */
  async createOneClick(params: {
    ownerId: string;
    request: M810CreateRequest;
  }): Promise<M810CreationJob> {
    const startMs = performance.now();
    const req: M810CreateRequest = {
      topic: String(params.request?.topic ?? "").trim(),
      language: params.request?.language,
      audienceLevel: params.request?.audienceLevel ?? "intermediate",
      experienceType: params.request?.experienceType ?? "auto",
      outputFormat: params.request?.outputFormat ?? "none",
      depth: params.request?.depth ?? "standard",
            seed: params.request?.seed ?? 42,
            p1SemanticUnderstanding: params.request?.p1SemanticUnderstanding,
            p1CreativeDirection: params.request?.p1CreativeDirection,
      options: {
        autoRepair: params.request?.options?.autoRepair !== false,
        preferLocalFreeProviders: true,
        useCache: params.request?.options?.useCache !== false,
        ...params.request?.options,
      },
    };

    const jobId = `m810-job-${crypto.randomBytes(5).toString("hex")}`;
    const now = new Date().toISOString();
    const job: M810CreationJob = {
      schemaVersion: M810_SCHEMA_VERSION,
      jobId,
      ownerId: params.ownerId,
      request: req,
      status: "QUEUED",
      currentStageId: null,
      completedStageCount: 0,
      totalStageCount: STAGE_DEFS.length,
      stages: STAGE_DEFS.map((d) => this.makeStage(d)),
      routingPlan: [],
      repairAppliedCount: 0,
      exportJobs: [],
      availableExportFormats: listM89Formats().map((f) => ({
        formatId: f.formatId,
        displayName: f.displayName,
        supportLevel: f.supportLevel,
        interactiveControlsPreserved: f.interactiveControlsPreserved,
        ready: false,
      })),
      warnings: [],
      performance: captureResourceSnapshot(0, {}, 0),
      createdAt: now,
      updatedAt: now,
    };
    this.jobs.set(jobId, job);

    const stageDurations: Record<string, number> = {};
    let cacheHits = 0;

    try {
      job.status = "RUNNING";

      // Stage 1: Input Validation
      await this.runStage(job, "input_validation", async (st) => {
        if (!req.topic || req.topic.length < 2) {
          throw new Error("VALIDATION_ERROR: Topic is required (minimum 2 characters).");
        }
        if (/ignore previous instructions|<script|;\s*drop\s+table/i.test(req.topic)) {
          throw new Error("SECURITY_INPUT_BLOCKED: Prompt injection or unsafe payload rejected.");
        }
        st.summary = `Validated topic "${req.topic}" (${req.audienceLevel}, ${req.depth}, local/free providers preferred)`;
        st.outputPreview = { topic: req.topic, audienceLevel: req.audienceLevel, outputFormat: req.outputFormat };
      });
      stageDurations.input_validation = job.stages[0]!.durationMs;

      // Stage 2: Canonical Semantic Understanding (M7.9 / M7.10 source of truth)
      const semanticTruth = await this.runStage(job, "semantic_understanding", async (st) => {
        const truth = buildM810SemanticTruth(req.topic, req.language);
        job.semanticTruth = truth;
        st.summary = `Resolved canonical domain "${truth.domain}/${truth.subdomain}" (${truth.coreConcepts.length} core concepts, excluded: ${truth.excludedConcepts.length})`;
        st.outputPreview = {
          normalizedTopic: truth.normalizedTopic,
          domain: truth.domain,
          recommendedMode: truth.recommendedMode,
          coreConcepts: truth.coreConcepts,
          excludedConcepts: truth.excludedConcepts,
        };
        return truth;
      });
      stageDurations.semantic_understanding = job.stages[1]!.durationMs;

      // Stages 3 & 4 (INDEPENDENT -> Run in PARALLEL via Promise.all!)
      const [, routingPlan] = await Promise.all([
        this.runStage(job, "domain_concept_planning", async (st) => {
          st.summary = `Planned ${semanticTruth.learningObjectives.length} learning objective(s) & ${semanticTruth.conceptDependencies.length} dependency edge(s) for ${semanticTruth.recommendedMode} mode`;
          st.outputPreview = {
            learningObjectives: semanticTruth.learningObjectives,
            relevantAlgorithms: semanticTruth.relevantAlgorithms,
            relevantScientificModels: semanticTruth.relevantScientificModels,
          };
        }),
        this.runStage(job, "engine_skill_routing", async (st) => {
          const plan = buildTraceableRoutingPlan(semanticTruth, req.outputFormat);
          job.routingPlan = plan;
          const missing = plan.filter((p) => !p.skillFileExists).map((p) => p.selectedSkillId);
          if (missing.length > 0) {
            st.warnings.push(`Missing SKILL.md files on disk: ${missing.join(", ")}`);
          }
          st.summary = `Routed ${plan.length} relevant canonical Skill(s) across ${new Set(plan.map((p) => p.parallelGroup)).size} dependency waves`;
          st.outputPreview = { selectedSkills: plan.map((p) => p.selectedSkillId) };
          return plan;
        }),
      ]);
      stageDurations.domain_concept_planning = job.stages[2]!.durationMs;
      stageDurations.engine_skill_routing = job.stages[3]!.durationMs;

      // Stage 5: Visualization & Real Computational Model Execution (M8.1–M8.6 + M8.7 Composition)
      const cacheKey = computeDependencyCacheKey(req);
      let composedExp = await this.runStage(
        job,
        "visualization_model_execution",
        async (st) => {
          if (req.options?.simulateCoreModelFailure) {
            throw new Error("CORE_MODEL_EXECUTION_FAILED: Core scientific/algorithmic engine failed to produce valid output.");
          }
          if (
            req.options?.useCache &&
            !req.options?.simulateAudioFailure &&
            !req.options?.injectDefectForTest &&
            this.experienceCache.has(cacheKey)
          ) {
            st.cacheHit = true;
            cacheHits++;
            const cached = structuredClone(this.experienceCache.get(cacheKey)!.experience);
                        let cachedExp = cached;
                        if (req.p1CreativeDirection) {
                          cachedExp = applyP1CreativeDirection(cachedExp, req.p1CreativeDirection);
                        }
                        if (req.options?.designPlanStoryboard) {
                          const adapted = applyStoryboardDirective(cachedExp, req.options.designPlanStoryboard);
                          cachedExp = adapted.experience;
                          st.warnings.push(...adapted.notes.map((n) => `DESIGN_PLAN_STORYBOARD: ${n}`));
                      job.warnings.push(...adapted.notes.map((n) => `DESIGN_PLAN_STORYBOARD: ${n}`));
                          job.warnings.push(...adapted.notes.map((n) => `DESIGN_PLAN_STORYBOARD: ${n}`));
                        }
                        cachedExp.topic = semanticTruth.originalTopic;
                        st.summary = `Reused verified cache for "${semanticTruth.normalizedTopic}" (models: ${Object.values(cachedExp.controllerSessions).map((s) => s.modelId).join(", ")}) across ${cachedExp.scenes.length} scene(s)`;
                        return cachedExp;
                      }
                      const exp = await this.composer.composeFromTopic({
                                  topic: semanticTruth.normalizedTopic,
                                  audienceLevel: req.audienceLevel,
                                  simulateAudioFailure: Boolean(req.options?.simulateAudioFailure),
                                  creativeDirection: req.p1CreativeDirection,
                                });
                    let expAdapted = exp;
                    if (req.options?.designPlanStoryboard) {
                      const adapted = applyStoryboardDirective(exp, req.options.designPlanStoryboard);
                      expAdapted = adapted.experience;
                      st.warnings.push(...adapted.notes.map((n) => `DESIGN_PLAN_STORYBOARD: ${n}`));
                          job.warnings.push(...adapted.notes.map((n) => `DESIGN_PLAN_STORYBOARD: ${n}`));
                      if (!adapted.applied) {
                        const msg = "DESIGN_PLAN_STORYBOARD_NOT_APPLIED: storyboard directive không áp được, compose giữ nguyên scene template";
                        st.warnings.push(msg);
                        job.warnings.push(msg);
                      }
                    }
                    const requestedSceneCount = Number(req.options?.sceneCount);
                                        if (
                                          Number.isFinite(requestedSceneCount) &&
                                          requestedSceneCount > 0 &&
                                          expAdapted.scenes.length !== requestedSceneCount
                                        ) {
                                          const msg = `SCENE_COUNT_MISMATCH: requested ${requestedSceneCount}, M8.10 composed ${expAdapted.scenes.length}; the composed experience was exported at its actual scene count`;
                                          st.warnings.push(msg);
                                          job.warnings.push(msg);
                                        }
          // Preserve user's original topic language metadata while anchoring to semanticTruth
          expAdapted.topic = semanticTruth.originalTopic;
          st.summary = `Executed real M8.1–M8.6 models (${Object.values(expAdapted.controllerSessions).map((s) => s.modelId).join(", ") || "none"}) across ${expAdapted.scenes.length} scene(s)`;
          st.outputPreview = {
            experienceId: expAdapted.experienceId,
            activeModels: Object.values(expAdapted.controllerSessions).map((s) => ({ modelId: s.modelId, outputs: s.outputs })),
          };
          return expAdapted;
        },
        { maxRetries: 1 }
      );
      stageDurations.visualization_model_execution = job.stages[4]!.durationMs;

      // Stage 6: Scene Composition Verification
      await this.runStage(job, "scene_composition", async (st) => {
        if (composedExp.scenes.length === 0) {
          throw new Error("SCENE_COMPOSITION_EMPTY: Zero scenes composed.");
        }
        st.summary = `Composed ${composedExp.scenes.length} concept-grounded scenes (${composedExp.timeline.totalEstimatedDurationSec}s total)`;
        st.outputPreview = {
          sceneCount: composedExp.scenes.length,
          scenes: composedExp.scenes.map((s) => ({ id: s.sceneId, title: s.title, modelId: s.modelBinding?.modelId })),
        };
      });
      stageDurations.scene_composition = job.stages[5]!.durationMs;

      // Stage 7: Audio & Subtitle Generation (optional audio failure degrades gracefully with visible warning!)
      await this.runStage(job, "audio_subtitle_generation", async (st) => {
        const audioFailed = Boolean(req.options?.simulateAudioFailure) || composedExp.audioTracks.some((a) => a.providerStatus === "fallback_text_only");
        const cueCount = composedExp.scenes.reduce((sum, s) => sum + s.subtitleCues.length, 0);
        if (audioFailed) {
          const warn = "Audio narration degraded to text/subtitle fallback; interactive experience remains valid.";
          st.warnings.push(warn);
          job.warnings.push(warn);
          st.summary = `Audio fallback active; ${cueCount} synchronized subtitle cues verified`;
        } else {
          st.summary = `Audio tracks ready & ${cueCount} synchronized subtitle cues aligned to timeline`;
        }
        st.outputPreview = { subtitleCueCount: cueCount, audioDegraded: audioFailed };
      });
      stageDurations.audio_subtitle_generation = job.stages[6]!.durationMs;

      // Stage 8: Experience Assembly (+ optional controlled test defect injection BEFORE M8.8 gate!)
      await this.runStage(job, "experience_assembly", async (st) => {
        if (req.options?.injectDefectForTest === "bitcoin_neural_poison") {
          composedExp = structuredClone(composedExp);
          composedExp.scenes[0]!.title = "Neural network backpropagation layer";
          composedExp.scenes[0]!.visualComposition.primaryVisualElement = "3D Neuron Synapse Diagram";
        } else if (req.options?.injectDefectForTest === "subtitle_overflow") {
          composedExp = structuredClone(composedExp);
          composedExp.scenes[0]!.subtitleCues[0]!.endSec = composedExp.scenes[0]!.durationSec + 14;
        } else if (req.options?.injectDefectForTest === "invalid_si_unit") {
          composedExp = structuredClone(composedExp);
          const sess = composedExp.activeControllerSessionId ? composedExp.controllerSessions[composedExp.activeControllerSessionId] : undefined;
          const gParam = sess?.parameters.find((p) => p.id === "g");
          if (gParam) gParam.unit = "miles/hour";
        }
        job.experience = composedExp;
        st.summary = `Assembled unified experience ${composedExp.experienceId} (${composedExp.schemaVersion})`;
      });
      stageDurations.experience_assembly = job.stages[7]!.durationMs;

      // Stage 9: Mandatory M8.8 Quality Validation (15 modular validators)
      let qReport = await this.runStage(job, "quality_validation", async (st) => {
        const rep = this.qualityEngine.evaluateExperience(composedExp, { persist: true });
        job.qualityReport = rep;
        st.summary = `M8.8 Gate: ${rep.releaseGate.decision} · Score ${rep.weightedScore}/100 · Evidence ${Math.round(rep.overallEvidenceCoverage * 100)}% (${rep.criticalIssues.length} critical, ${rep.warnings.length} warnings)`;
        st.outputPreview = {
          reportId: rep.reportId,
          overallStatus: rep.overallStatus,
          releaseGate: rep.releaseGate.decision,
          weightedScore: rep.weightedScore,
          evidenceCoverage: rep.overallEvidenceCoverage,
        };
        return rep;
      });
      stageDurations.quality_validation = job.stages[8]!.durationMs;

      // Stage 10: Controlled Safe Automatic Repair & Revalidation (M8.8)
      await this.runStage(job, "automatic_repair_revalidation", async (st) => {
        if (qReport.releaseGate.decision === "APPROVED") {
          st.summary = "No repairs needed — M8.8 quality gate already APPROVED";
          return;
        }
        if (!req.options?.autoRepair) {
          st.status = "BLOCKED";
          st.summary = `Blocked by M8.8 quality gate (autoRepair disabled): ${qReport.releaseGate.reason}`;
          return;
        }
        const repaired = this.qualityEngine.validateAndRepair(composedExp, { maxIterations: 3, persist: true });
        composedExp = repaired.finalExperience;
        qReport = repaired.afterReport;
        job.experience = composedExp;
        job.qualityReport = qReport;
        job.repairAppliedCount = qReport.repairHistory.length;

        if (qReport.releaseGate.decision !== "APPROVED") {
          st.status = "BLOCKED";
          st.summary = `Remains BLOCKED after ${qReport.repairHistory.length} safe repair attempt(s): ${qReport.releaseGate.reason}`;
        } else {
          st.summary = `Applied ${qReport.repairHistory.length} safe repair(s) and independently revalidated to APPROVED (${qReport.weightedScore}/100)`;
        }
      });
      stageDurations.automatic_repair_revalidation = job.stages[9]!.durationMs;

      // Enforce hard non-bypassable M8.8 quality gate before marking READY or allowing export!
      if (qReport.releaseGate.decision !== "APPROVED") {
        const prevStage = job.stages.find((s) => s.stageId === "preview_and_export_prep")!;
        prevStage.status = "BLOCKED";
        prevStage.summary = "Preview readiness and exports blocked by M8.8 critical release gate";
        job.status = "BLOCKED";
        job.currentStageId = null;
        job.error = {
          code: "QUALITY_GATE_BLOCKED",
          message: qReport.releaseGate.reason || "Critical M8.8 quality gate failure blocked creation.",
          stageId: "quality_validation",
        };
        job.completedAt = new Date().toISOString();
        job.updatedAt = job.completedAt;
        job.performance = captureResourceSnapshot(performance.now() - startMs, stageDurations, cacheHits);
        this.persistStore();
        return structuredClone(job);
      }

      // Cache verified clean experience for future identical dependency keys
      if (!req.options?.injectDefectForTest && !req.options?.simulateAudioFailure) {
        this.experienceCache.set(cacheKey, {
          experience: structuredClone(composedExp),
          cachedAt: new Date().toISOString(),
        });
      }

      // Stage 11: Preview, Immutable Versioning & Optional Immediate M8.9 Export
      await this.runStage(job, "preview_and_export_prep", async (st) => {
        const version = this.saveVersionInternal({
          ownerId: params.ownerId,
          experience: composedExp,
          qualityReport: qReport,
          semanticTruth,
          routingPlan,
          seed: req.seed,
          audienceLevel: req.audienceLevel ?? "intermediate",
          language: semanticTruth.language,
        });
        job.versionId = version.versionId;

        job.availableExportFormats = listM89Formats().map((f) => ({
          formatId: f.formatId,
          displayName: f.displayName,
          supportLevel: f.supportLevel,
          interactiveControlsPreserved: f.interactiveControlsPreserved,
          ready: true,
        }));

        if (req.outputFormat && req.outputFormat !== "none") {
          const expJob = await this.exporter.exportExperience({
            ownerId: params.ownerId,
            experience: composedExp,
            qualityReport: qReport,
            formatId: req.outputFormat,
          });
          job.exportJobs.push(expJob);
          version.exportHistoryIds.push(expJob.jobId);
          st.summary = `Version ${version.versionId} saved; exported ${req.outputFormat} (${expJob.status}, valid=${expJob.validation?.valid})`;
        } else {
          st.summary = `Preview ready · Version ${version.versionId} persisted · All 8 M8.9 export formats unlocked`;
        }
      });
      stageDurations.preview_and_export_prep = job.stages[10]!.durationMs;

      job.status = "COMPLETED";
      job.currentStageId = null;
      job.completedAt = new Date().toISOString();
      job.updatedAt = job.completedAt;
      job.performance = captureResourceSnapshot(performance.now() - startMs, stageDurations, cacheHits);
      this.persistStore();
      return structuredClone(job);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      const isCancel = msg.startsWith("JOB_CANCELLED:") || this.cancelFlags.has(jobId);
      job.status = isCancel ? "CANCELLED" : "FAILED";
      job.currentStageId = null;
      job.completedAt = new Date().toISOString();
      job.updatedAt = job.completedAt;
      if (!isCancel) {
        job.error = {
          code: (err as Error & { code?: string })?.code ?? "ORCHESTRATION_FAILED",
          message: msg,
        };
      }
      job.performance = captureResourceSnapshot(performance.now() - startMs, stageDurations, cacheHits);
      this.persistStore();
      return structuredClone(job);
    } finally {
      this.cancelFlags.delete(jobId);
    }
  }

  /**
   * Unified Experience Workspace Edit: edits scene text/narration while preserving stable IDs,
   * automatically re-running M8.8 validation (and blocking if edit introduces semantic corruption!).
   */
  editExperienceInJob(params: {
    jobId: string;
    actor: { id: string; role: string };
    sceneId: string;
    title?: string;
    narrationText?: string;
    parameterUpdates?: Record<string, unknown>;
  }): M810CreationJob {
    const job = this.jobs.get(params.jobId);
    if (!job || !job.experience) throw new Error(`RESOURCE_NOT_FOUND: Creation job "${params.jobId}" not found.`);
    assertTenantOwnership(params.actor, job.ownerId, `creation job "${params.jobId}"`);

    const updatedExp = structuredClone(job.experience);
    const sc = updatedExp.scenes.find((s) => s.sceneId === params.sceneId);
    if (!sc) throw new Error(`RESOURCE_NOT_FOUND: Scene "${params.sceneId}" not found.`);
    if (typeof params.title === "string" && params.title.trim()) sc.title = params.title.trim();
    if (typeof params.narrationText === "string" && params.narrationText.trim() && sc.narrationSegments[0]) {
      sc.narrationSegments[0].text = params.narrationText.trim();
    }

    // Re-run M8.8 quality gate whenever scene text/semantics change!
    const qReport = this.qualityEngine.evaluateExperience(updatedExp, { persist: true });
    job.experience = updatedExp;
    job.qualityReport = qReport;
    job.updatedAt = new Date().toISOString();

    if (qReport.releaseGate.decision !== "APPROVED") {
      job.status = "BLOCKED";
      job.error = { code: "QUALITY_GATE_BLOCKED", message: qReport.releaseGate.reason, stageId: "quality_validation" };
      job.availableExportFormats.forEach((f) => (f.ready = false));
    } else {
      job.status = "COMPLETED";
      job.error = undefined;
      job.availableExportFormats.forEach((f) => (f.ready = true));
      // Save immutable new version (never overwrite previous validated version!)
      if (job.semanticTruth) {
        const ver = this.saveVersionInternal({
          ownerId: job.ownerId,
          parentVersionId: job.versionId,
          experience: updatedExp,
          qualityReport: qReport,
          semanticTruth: job.semanticTruth,
          routingPlan: job.routingPlan,
          seed: job.request.seed,
          audienceLevel: job.request.audienceLevel ?? "intermediate",
          language: job.semanticTruth.language,
        });
        job.versionId = ver.versionId;
      }
    }
    this.persistStore();
    return structuredClone(job);
  }

  /**
   * M8.11 auto-repair hook: applies `repair` to the live subtitle cue objects of a
   * creation job so that the subsequent MP4/SRT export renders the repaired text.
   */
  repairExperienceSubtitleCues(params: {
    jobId: string;
    actor: { id: string; role: string };
    repair: (cues: Array<{ text: string }>) => { repairs: string[]; unresolved: string[] };
  }): { repairs: string[]; unresolved: string[] } {
    const job = this.jobs.get(params.jobId);
    if (!job || !job.experience) {
      throw new Error(`RESOURCE_NOT_FOUND: Creation job "${params.jobId}" not found or has no experience.`);
    }
    assertTenantOwnership(params.actor, job.ownerId, `creation job "${params.jobId}"`);
    const cueRefs = job.experience.scenes.flatMap((s) => s.subtitleCues);
    const result = params.repair(cueRefs);
    job.updatedAt = new Date().toISOString();
    this.persistStore();
    return result;
  }

  async exportFromJob(params: {
    jobId: string;
    actor: { id: string; role: string };
    formatId?: M89ExportFormatId;
    profileId?: string;
    options?: M89ExportOptions;
    signal?: AbortSignal;
  }): Promise<M89ExportJob> {
    const job = this.jobs.get(params.jobId);
    if (!job || !job.experience || !job.qualityReport) {
      throw new Error(`RESOURCE_NOT_FOUND: Creation job "${params.jobId}" not found or incomplete.`);
    }
    assertTenantOwnership(params.actor, job.ownerId, `creation job "${params.jobId}"`);
    const expJob = await this.exporter.exportExperience({
          ownerId: params.actor.id,
          experience: job.experience,
          qualityReport: job.qualityReport,
          formatId: params.formatId,
          profileId: params.profileId,
          signal: params.signal,
          options: {
            ...(job.request.options?.durationTargetSec === undefined || job.request.options?.durationTargetSec === null
              ? {}
              : { targetDurationSec: Number(job.request.options.durationTargetSec) }),
            ...params.options,
          },
        });
    job.exportJobs.push(expJob);
    if (job.versionId && this.versions.has(job.versionId)) {
      this.versions.get(job.versionId)!.exportHistoryIds.push(expJob.jobId);
    }
    this.persistStore();
    return expJob;
  }

  // ---------------------------------------------------------------------------
  // Immutable Experience Versioning & Reproducibility (Section 13)
  // ---------------------------------------------------------------------------
  private saveVersionInternal(params: {
    ownerId: string;
    parentVersionId?: string;
    experience: M87ComposedExperience;
    qualityReport: M88QualityReport;
    semanticTruth: M810CreationJob["semanticTruth"] & {};
    routingPlan: M810CreationJob["routingPlan"];
    seed?: number;
    audienceLevel: "beginner" | "intermediate" | "advanced";
    language: string;
  }): M810ExperienceVersion {
    const existingForExp = [...this.versions.values()].filter((v) => v.experienceId === params.experience.experienceId);
    const versionNumber = existingForExp.length + 1;
    const versionId = `m810-ver-${crypto.randomBytes(5).toString("hex")}`;

    const modelVersions: Record<string, string> = {};
    const parameterConfigurations: Record<string, Record<string, unknown>> = {};
    for (const s of Object.values(params.experience.controllerSessions)) {
      modelVersions[s.modelId] = s.modelVersion;
      parameterConfigurations[s.modelId] = structuredClone(s.currentValues);
    }

    const ver: M810ExperienceVersion = {
      versionId,
      versionNumber,
      experienceId: params.experience.experienceId,
      ownerId: params.ownerId,
      parentVersionId: params.parentVersionId,
      createdAt: new Date().toISOString(),
      originalTopic: params.semanticTruth.originalTopic,
      language: params.language,
      audienceLevel: params.audienceLevel,
      seed: params.seed,
      semanticTruth: structuredClone(params.semanticTruth),
      routingPlan: structuredClone(params.routingPlan),
      engineVersions: { m87: params.experience.schemaVersion, m88: params.qualityReport.schemaVersion, m810: M810_SCHEMA_VERSION },
      modelVersions,
      parameterConfigurations,
      experience: structuredClone(params.experience),
      qualityReport: structuredClone(params.qualityReport),
      exportHistoryIds: [],
    };
    this.versions.set(versionId, ver);
    this.persistStore();
    return ver;
  }

  listVersions(actor: { id: string; role: string }): M810ExperienceVersion[] {
    return [...this.versions.values()]
      .filter((v) => actor.role === "admin" || v.ownerId === actor.id)
      .sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1))
      .map((v) => structuredClone(v));
  }

  getVersion(versionId: string, actor: { id: string; role: string }): M810ExperienceVersion | undefined {
    const v = this.versions.get(versionId);
    if (!v) return undefined;
    assertTenantOwnership(actor, v.ownerId, `experience version "${versionId}"`);
    return structuredClone(v);
  }

  duplicateVersion(versionId: string, actor: { id: string; role: string }): M810ExperienceVersion {
    const src = this.versions.get(versionId);
    if (!src) throw new Error(`RESOURCE_NOT_FOUND: Version "${versionId}" not found.`);
    assertTenantOwnership(actor, src.ownerId, `experience version "${versionId}"`);
    const clonedExp = structuredClone(src.experience);
    clonedExp.experienceId = `m87-exp-${crypto.randomBytes(5).toString("hex")}`;
    return structuredClone(
      this.saveVersionInternal({
        ownerId: actor.id,
        parentVersionId: src.versionId,
        experience: clonedExp,
        qualityReport: src.qualityReport,
        semanticTruth: src.semanticTruth,
        routingPlan: src.routingPlan,
        seed: src.seed,
        audienceLevel: src.audienceLevel,
        language: src.language,
      })
    );
  }

  restoreVersion(versionId: string, actor: { id: string; role: string }): M810ExperienceVersion {
    const src = this.versions.get(versionId);
    if (!src) throw new Error(`RESOURCE_NOT_FOUND: Version "${versionId}" not found.`);
    assertTenantOwnership(actor, src.ownerId, `experience version "${versionId}"`);
    // Restoring creates a NEW immutable version pointing back to restored source (never overwrites history)
    return structuredClone(
      this.saveVersionInternal({
        ownerId: actor.id,
        parentVersionId: src.versionId,
        experience: structuredClone(src.experience),
        qualityReport: src.qualityReport,
        semanticTruth: src.semanticTruth,
        routingPlan: src.routingPlan,
        seed: src.seed,
        audienceLevel: src.audienceLevel,
        language: src.language,
      })
    );
  }

  compareVersions(versionIdA: string, versionIdB: string, actor: { id: string; role: string }) {
    const a = this.getVersion(versionIdA, actor);
    const b = this.getVersion(versionIdB, actor);
    if (!a || !b) throw new Error("RESOURCE_NOT_FOUND: Both versionIdA and versionIdB must exist.");
    return {
      versionA: { versionId: a.versionId, versionNumber: a.versionNumber, topic: a.originalTopic, score: a.qualityReport.weightedScore, sceneCount: a.experience.scenes.length },
      versionB: { versionId: b.versionId, versionNumber: b.versionNumber, topic: b.originalTopic, score: b.qualityReport.weightedScore, sceneCount: b.experience.scenes.length },
      scoreDelta: Number((b.qualityReport.weightedScore - a.qualityReport.weightedScore).toFixed(2)),
      sceneTitleDiffs: a.experience.scenes.map((s, idx) => ({
        index: idx,
        titleA: s.title,
        titleB: b.experience.scenes[idx]?.title ?? null,
        changed: s.title !== b.experience.scenes[idx]?.title,
      })),
    };
  }
}

let sharedM810Creator: M810UniversalExperienceCreator | null = null;

export function getSharedM810Creator(): M810UniversalExperienceCreator {
  if (!sharedM810Creator) {
    sharedM810Creator = new M810UniversalExperienceCreator();
  }
  return sharedM810Creator;
}
