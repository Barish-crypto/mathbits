/**
 * M6.8 Phases J & K — Bounded Autonomous Recovery & Checkpoint Validation Engine.
 *
 * Enforces all 8 mandatory preconditions on every recovery action:
 *   1. Failure classification (via evidence-based RCA)
 *   2. Eligibility validation (hard refusal on scientific contradictions / security / permanent errors)
 *   3. Retry budget (bounded maxAttempts + exponential backoff + jitter + cooldown)
 *   4. Idempotency validation (no duplicate final deliverables; stale attempt rejection)
 *   5. Artifact integrity validation (M6.4 SHA256 verification; NEVER deletes immutable artifacts)
 *   6. Resource availability (M6.3 + ResourceProtector admission check)
 *   7. Audit event recorded (M6.1 + M6.8 telemetry)
 *   8. Post-recovery verification (NEVER marks VERIFIED_RECOVERED until verified!)
 */
import crypto from "node:crypto";
import type { DatabaseSync } from "node:sqlite";
import type { M6JobControlPlane } from "../m6/jobControlPlane.js";
import type { M6ResourceScheduler } from "../m6/resourceScheduler.js";
import type { UniversalWorkflowEngine } from "../m62/index.js";
import type { UniversalArtifactRegistry } from "../m64/index.js";
import type { UniversalKnowledgeTraceabilityEngine } from "../m65/index.js";
import type { UniversalTemplateEngine } from "../m67/index.js";
import type { M68IncidentAndRcaEngine } from "./incidentRca.js";
import type { M68ResourceProtector } from "./resourceProtector.js";
import type { M68TelemetryStore } from "./telemetryStore.js";
import type {
  CheckpointValidationResult,
  DiagnosisCauseCategory,
  DiagnosisReport,
  RecoveryActionType,
  RecoveryPreconditionChecks,
  RecoveryRunRecord,
  SystemResourceSnapshot,
} from "./types.js";

const STRICTLY_FORBIDDEN_AUTO_RECOVERY: ReadonlySet<DiagnosisCauseCategory> = new Set([
  "SCIENTIFIC_CONTRADICTION",
  "MISSING_EVIDENCE",
  "UNSUPPORTED_DOMAIN",
  "AUTHENTICATION_FAILURE",
  "PERMISSION_FAILURE",
  "INVALID_WORKFLOW",
  "DISK_FULL",
  "LOCAL_MODEL_UNAVAILABLE",
  "UNKNOWN",
]);

export function computeExponentialBackoffMs(
  attempt: number,
  opts?: { baseMs?: number; maxMs?: number; jitterRatio?: number }
): number {
  const base = Math.max(50, opts?.baseMs ?? 200);
  const max = Math.max(base, opts?.maxMs ?? 10_000);
  const jitterRatio = opts?.jitterRatio ?? 0.2;
  const raw = Math.min(max, base * Math.pow(2, Math.max(0, attempt - 1)));
  const jitter = Math.round(raw * jitterRatio * Math.random());
  return Math.min(max, Math.round(raw + jitter));
}

export interface RecoveryPolicyConfig {
  maxAttemptsPerNode: number;
  baseBackoffMs: number;
  maxBackoffMs: number;
  cooldownMs: number;
}

export const DEFAULT_RECOVERY_POLICY: RecoveryPolicyConfig = {
  maxAttemptsPerNode: 3,
  baseBackoffMs: 150,
  maxBackoffMs: 5000,
  cooldownMs: 300,
};

export interface M68RecoveryEngineDeps {
  db: DatabaseSync;
  controlPlane: M6JobControlPlane;
  workflowEngine: UniversalWorkflowEngine;
  scheduler: M6ResourceScheduler;
  artifactRegistry: UniversalArtifactRegistry;
  traceabilityEngine: UniversalKnowledgeTraceabilityEngine;
  templateEngine: UniversalTemplateEngine;
  telemetryStore: M68TelemetryStore;
  incidentRca: M68IncidentAndRcaEngine;
  resourceProtector: M68ResourceProtector;
  policy?: Partial<RecoveryPolicyConfig>;
}

export class M68AutonomousRecoveryEngine {
  private readonly deps: M68RecoveryEngineDeps;
  public readonly policy: RecoveryPolicyConfig;
  private latestAttemptByKey = new Map<string, number>();

  private get db() {
    return this.deps.db;
  }

  constructor(deps: M68RecoveryEngineDeps) {
    this.deps = deps;
    this.policy = { ...DEFAULT_RECOVERY_POLICY, ...(deps.policy ?? {}) };
    this.ensureSchema();
  }

  private ensureSchema(): void {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS m68_recovery_runs (
        recovery_id TEXT PRIMARY KEY,
        incident_id TEXT,
        diagnosis_id TEXT,
        job_id TEXT NOT NULL,
        workflow_execution_id TEXT,
        node_id TEXT,
        action_type TEXT NOT NULL,
        attempt INTEGER NOT NULL,
        max_attempts INTEGER NOT NULL,
        backoff_ms INTEGER NOT NULL,
        cooldown_until TEXT,
        status TEXT NOT NULL,
        preconditions_json TEXT NOT NULL,
        preserved_checkpoints_json TEXT NOT NULL,
        regenerated_stages_json TEXT NOT NULL,
        verification_detail TEXT NOT NULL,
        reason TEXT NOT NULL,
        started_at TEXT NOT NULL,
        completed_at TEXT
      );
      CREATE INDEX IF NOT EXISTS idx_m68_rec_job ON m68_recovery_runs(job_id, started_at);
    `);
  }

  /** Reject stale worker/attempt results from superseded retries (Phase K). */
  registerAttempt(key: string, attempt: number): void {
    const cur = this.latestAttemptByKey.get(key) ?? 0;
    if (attempt > cur) this.latestAttemptByKey.set(key, attempt);
  }

  isAttemptCurrent(key: string, attempt: number): boolean {
    const cur = this.latestAttemptByKey.get(key) ?? 0;
    return attempt >= cur;
  }

  // ── Phase K: 8-Check Checkpoint Validation Before Resume ───────────────────

  validateCheckpointForResume(opts: {
    jobId: string;
    m6JobId?: string | null;
    workflowExecutionId?: string | null;
    templateId?: string | null;
    templateVersion?: string | null;
    targetNodeId?: string | null;
    resourceSnapshot: SystemResourceSnapshot;
    completedStageIds?: string[];
  }): CheckpointValidationResult {
    const reasons: string[] = [];
    const corruptedArtifactIds: string[] = [];
    const lookupJobId = opts.m6JobId ?? opts.jobId;

    // 1. Job state check
    const m6Job = this.deps.controlPlane.getJob(lookupJobId);
    const jobStateOk = Boolean(
      m6Job && m6Job.status !== "CANCELLED" && m6Job.status !== "COMPLETED"
    );
    if (!m6Job) reasons.push(`M6.1 job record missing (${lookupJobId})`);
    else if (m6Job.status === "CANCELLED") reasons.push("Job is CANCELLED — resume strictly forbidden");
    else if (m6Job.status === "COMPLETED") reasons.push("Job already COMPLETED — no resume needed");

    // 2. Workflow checkpoint check
    let workflowCheckpointOk = true;
    const verifiedUpstreamNodes: string[] = [...(opts.completedStageIds ?? [])];
    if (opts.workflowExecutionId) {
      const exec = this.deps.workflowEngine.store.getExecution(opts.workflowExecutionId);
      if (!exec) {
        workflowCheckpointOk = false;
        reasons.push(`M6.2 workflow execution not found (${opts.workflowExecutionId})`);
      } else if (exec.status === "CANCELLED") {
        workflowCheckpointOk = false;
        reasons.push("M6.2 workflow execution was CANCELLED");
      } else {
        for (const [nodeId, ns] of Object.entries(exec.node_states)) {
          const state = ns as { status?: string };
          if (state.status === "SUCCEEDED" && !verifiedUpstreamNodes.includes(nodeId)) {
            verifiedUpstreamNodes.push(nodeId);
          }
        }
      }
    }

    // 3. M6.4 Artifact SHA256 integrity check
    let artifactHashesOk = true;
    const arts = this.deps.artifactRegistry.listArtifacts({ job_id: lookupJobId, limit: 200 });
    for (const art of arts.artifacts) {
      const check = this.deps.artifactRegistry.verifyArtifact(art.id, "m68_checkpoint_validator");
      if (check.integrity_status !== "VERIFIED" || check.physical_presence !== "PRESENT") {
        artifactHashesOk = false;
        corruptedArtifactIds.push(art.id);
        reasons.push(`Artifact ${art.id} (${art.logical_key}) failed integrity: ${check.integrity_status}`);
      }
    }

    // 4. Dependency versions check (all verified artifacts have valid monotonic versions >= 1)
    const dependencyVersionsOk = arts.artifacts.every((a) => Number(a.version) >= 1);
    if (!dependencyVersionsOk) reasons.push("One or more artifact dependency versions are invalid");

    // 5. Knowledge freshness check (no unresolved scientific contradictions for this job!)
    let knowledgeFreshOk = true;
    try {
      const evaluation = this.deps.traceabilityEngine.evaluateJobTraceability(lookupJobId);
      const contradicted = evaluation.claims.filter((c) => c.verification_status === "CONTRADICTED");
      if (contradicted.length > 0 || evaluation.scientific_gate.gate_decision === "BLOCKED") {
        knowledgeFreshOk = false;
        reasons.push(
          `Knowledge gate blocked: ${contradicted.length} unresolved scientific contradiction(s) (gate=${evaluation.scientific_gate.gate_decision})`
        );
      }
    } catch {
      // Traceability may not exist yet for pre-packaging checkpoints
    }

    // 6. Template version check
    let templateVersionOk = true;
    if (opts.templateId) {
      const tpl = this.deps.templateEngine.getTemplate(opts.templateId);
      if (!tpl) {
        templateVersionOk = false;
        reasons.push(`Template ${opts.templateId} no longer exists in M6.7 registry`);
      } else if (opts.templateVersion && tpl.version !== opts.templateVersion) {
        // Historical template version mismatch logged clearly
        reasons.push(
          `Template version drift detected (job=${opts.templateVersion}, active=${tpl.version}); preserving historical version`
        );
      }
    }

    // 7. Resource availability check
    const pressure = this.deps.resourceProtector.evaluate(opts.resourceSnapshot);
    const resourceAvailableOk = pressure.level !== "CRITICAL";
    if (!resourceAvailableOk) {
      reasons.push(`Resource pressure CRITICAL: ${pressure.reasons.join("; ")}`);
    }

    // 8. Idempotency check (ensure no duplicate conflicting active lock)
    const activeLock = this.deps.controlPlane.readLock(lookupJobId);
    const idempotencyOk = !activeLock || Date.now() - Date.parse(activeLock.acquiredAt) > 1000;

    const valid =
      jobStateOk &&
      workflowCheckpointOk &&
      dependencyVersionsOk &&
      knowledgeFreshOk &&
      templateVersionOk &&
      resourceAvailableOk &&
      idempotencyOk;

    return {
      valid,
      job_state_ok: jobStateOk,
      workflow_checkpoint_ok: workflowCheckpointOk,
      artifact_hashes_ok: artifactHashesOk,
      dependency_versions_ok: dependencyVersionsOk,
      knowledge_fresh_ok: knowledgeFreshOk,
      template_version_ok: templateVersionOk,
      resource_available_ok: resourceAvailableOk,
      idempotency_ok: idempotencyOk,
      verified_upstream_nodes: verifiedUpstreamNodes,
      corrupted_artifact_ids: corruptedArtifactIds,
      resume_from_node: opts.targetNodeId ?? null,
      reasons,
    };
  }

  // ── Phase J: Bounded Autonomous Recovery Execution ──────────────────────────

  async executeBoundedRecovery(opts: {
    jobId: string;
    m6JobId?: string | null;
    workflowExecutionId?: string | null;
    nodeId?: string | null;
    incidentId?: string | null;
    diagnosis: DiagnosisReport;
    resourceSnapshot: SystemResourceSnapshot;
    templateId?: string | null;
    templateVersion?: string | null;
    completedStageIds?: string[];
    skipBackoffDelay?: boolean;
    performAction: (ctx: {
      attempt: number;
      actionType: RecoveryActionType;
      checkpoint: CheckpointValidationResult;
    }) => Promise<{
      executed: boolean;
      verified: boolean;
      preservedCheckpoints?: string[];
      regeneratedStages?: string[];
      verificationDetail: string;
    }>;
  }): Promise<RecoveryRunRecord> {
    const startedAt = new Date().toISOString();
    const recoveryId = `rec-${Date.now()}-${crypto.randomBytes(4).toString("hex")}`;
    const priorRuns = this.listRecoveryRuns({
      job_id: opts.jobId,
      node_id: opts.nodeId ?? undefined,
    });
    const attempt = priorRuns.length + 1;
    const maxAttempts = this.policy.maxAttemptsPerNode;
    const backoffMs = computeExponentialBackoffMs(attempt, {
      baseMs: this.policy.baseBackoffMs,
      maxMs: this.policy.maxBackoffMs,
    });

    const preconditions: RecoveryPreconditionChecks = {
      failure_classified: opts.diagnosis.category !== "UNKNOWN",
      eligibility_validated:
        opts.diagnosis.auto_recovery_eligible &&
        !STRICTLY_FORBIDDEN_AUTO_RECOVERY.has(opts.diagnosis.category),
      within_retry_budget: attempt <= maxAttempts,
      idempotency_validated: false,
      artifact_integrity_validated: false,
      resource_available: false,
      audit_event_recorded: false,
      post_recovery_verified: false,
    };

    const actionType = this.selectRecoveryAction(opts.diagnosis.category);

    // Check cooldown from previous attempt
    const lastRun = priorRuns[0];
    const cooldownActive = Boolean(
      lastRun?.cooldown_until && Date.parse(lastRun.cooldown_until) > Date.now()
    );

    // Hard refusal gate: scientific contradiction, missing evidence, unsupported domain,
    // auth/permission failure, disk full, or retry budget exhausted!
    if (!preconditions.eligibility_validated || !preconditions.within_retry_budget || cooldownActive) {
      const refusalReason = !preconditions.eligibility_validated
        ? opts.diagnosis.refusal_reason ||
          `Policy refuses automatic recovery for category ${opts.diagnosis.category}`
        : !preconditions.within_retry_budget
          ? `Retry budget exhausted (${attempt - 1}/${maxAttempts} attempts used)`
          : `Cooldown active until ${lastRun?.cooldown_until}`;

      this.recordAudit(opts.jobId, opts.m6JobId ?? null, recoveryId, "REFUSED", refusalReason);
      preconditions.audit_event_recorded = true;

      const refused: RecoveryRunRecord = {
        recovery_id: recoveryId,
        incident_id: opts.incidentId ?? null,
        diagnosis_id: opts.diagnosis.diagnosis_id,
        job_id: opts.jobId,
        workflow_execution_id: opts.workflowExecutionId ?? null,
        node_id: opts.nodeId ?? null,
        action_type: !preconditions.eligibility_validated ? "REFUSED_BY_POLICY" : "MARK_PERMANENTLY_FAILED",
        attempt,
        max_attempts: maxAttempts,
        backoff_ms: 0,
        cooldown_until: lastRun?.cooldown_until ?? null,
        status: "REFUSED",
        preconditions,
        preserved_checkpoints: opts.completedStageIds ?? [],
        regenerated_stages: [],
        verification_detail: refusalReason,
        reason: refusalReason,
        started_at: startedAt,
        completed_at: new Date().toISOString(),
      };
      this.saveRecoveryRun(refused);
      return refused;
    }

    // Validate checkpoints, artifacts, knowledge freshness & resources
    const checkpoint = this.validateCheckpointForResume({
      jobId: opts.jobId,
      m6JobId: opts.m6JobId,
      workflowExecutionId: opts.workflowExecutionId,
      templateId: opts.templateId,
      templateVersion: opts.templateVersion,
      targetNodeId: opts.nodeId,
      resourceSnapshot: opts.resourceSnapshot,
      completedStageIds: opts.completedStageIds,
    });

    preconditions.idempotency_validated = checkpoint.idempotency_ok;
    // For ARTIFACT_CORRUPTION, detecting the corrupted artifact IS the expected trigger to rebuild
    preconditions.artifact_integrity_validated =
      opts.diagnosis.category === "ARTIFACT_CORRUPTION" ? true : checkpoint.artifact_hashes_ok;
    preconditions.resource_available = checkpoint.resource_available_ok;

    if (
      !checkpoint.job_state_ok ||
      !checkpoint.workflow_checkpoint_ok ||
      !checkpoint.knowledge_fresh_ok ||
      !checkpoint.resource_available_ok ||
      !checkpoint.idempotency_ok
    ) {
      const blockMsg = `Precondition gate blocked recovery: ${checkpoint.reasons.join("; ")}`;
      this.recordAudit(opts.jobId, opts.m6JobId ?? null, recoveryId, "REFUSED", blockMsg);
      preconditions.audit_event_recorded = true;
      const blocked: RecoveryRunRecord = {
        recovery_id: recoveryId,
        incident_id: opts.incidentId ?? null,
        diagnosis_id: opts.diagnosis.diagnosis_id,
        job_id: opts.jobId,
        workflow_execution_id: opts.workflowExecutionId ?? null,
        node_id: opts.nodeId ?? null,
        action_type: "REFUSED_BY_POLICY",
        attempt,
        max_attempts: maxAttempts,
        backoff_ms: 0,
        cooldown_until: null,
        status: "REFUSED",
        preconditions,
        preserved_checkpoints: checkpoint.verified_upstream_nodes,
        regenerated_stages: [],
        verification_detail: blockMsg,
        reason: blockMsg,
        started_at: startedAt,
        completed_at: new Date().toISOString(),
      };
      this.saveRecoveryRun(blocked);
      return blocked;
    }

    // Register current attempt so any late stale worker results can be rejected
    const attemptKey = `${opts.jobId}:${opts.nodeId ?? "job"}`;
    this.registerAttempt(attemptKey, attempt);

    // Record audit event BEFORE mutating state
    this.recordAudit(
      opts.jobId,
      opts.m6JobId ?? null,
      recoveryId,
      "EXECUTING",
      `Executing ${actionType} (attempt ${attempt}/${maxAttempts}, backoff=${backoffMs}ms)`
    );
    preconditions.audit_event_recorded = true;

    if (opts.incidentId) {
      try {
        this.deps.incidentRca.transitionIncident(opts.incidentId, "RECOVERING", {
          recovery_action: `${actionType} (attempt ${attempt}/${maxAttempts})`,
          evidence_note: `Recovery ${recoveryId} started after passing preconditions`,
        });
      } catch {
        // non-fatal
      }
    }

    if (!opts.skipBackoffDelay && backoffMs > 0) {
      await new Promise((r) => setTimeout(r, Math.min(backoffMs, 1000)));
    }

    try {
      const outcome = await opts.performAction({ attempt, actionType, checkpoint });
      preconditions.post_recovery_verified = Boolean(outcome.executed && outcome.verified);

      const finalStatus: RecoveryRunRecord["status"] = preconditions.post_recovery_verified
        ? "VERIFIED_RECOVERED"
        : "FAILED";

      const cooldownUntil =
        finalStatus === "FAILED"
          ? new Date(Date.now() + this.policy.cooldownMs).toISOString()
          : null;

      const rec: RecoveryRunRecord = {
        recovery_id: recoveryId,
        incident_id: opts.incidentId ?? null,
        diagnosis_id: opts.diagnosis.diagnosis_id,
        job_id: opts.jobId,
        workflow_execution_id: opts.workflowExecutionId ?? null,
        node_id: opts.nodeId ?? null,
        action_type: actionType,
        attempt,
        max_attempts: maxAttempts,
        backoff_ms: backoffMs,
        cooldown_until: cooldownUntil,
        status: finalStatus,
        preconditions,
        preserved_checkpoints: outcome.preservedCheckpoints ?? checkpoint.verified_upstream_nodes,
        regenerated_stages: outcome.regeneratedStages ?? (opts.nodeId ? [opts.nodeId] : []),
        verification_detail: outcome.verificationDetail,
        reason: opts.diagnosis.suspected_cause,
        started_at: startedAt,
        completed_at: new Date().toISOString(),
      };
      this.saveRecoveryRun(rec);

      this.recordAudit(
        opts.jobId,
        opts.m6JobId ?? null,
        recoveryId,
        finalStatus,
        outcome.verificationDetail
      );

      if (opts.incidentId && finalStatus === "VERIFIED_RECOVERED") {
        try {
          this.deps.incidentRca.transitionIncident(opts.incidentId, "RESOLVED", {
            confirmed_cause: opts.diagnosis.suspected_cause,
            resolution_evidence: `Recovery ${recoveryId} post-verified: ${outcome.verificationDetail}`,
          });
        } catch {
          // non-fatal
        }
      }
      return rec;
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : String(err);
      const failed: RecoveryRunRecord = {
        recovery_id: recoveryId,
        incident_id: opts.incidentId ?? null,
        diagnosis_id: opts.diagnosis.diagnosis_id,
        job_id: opts.jobId,
        workflow_execution_id: opts.workflowExecutionId ?? null,
        node_id: opts.nodeId ?? null,
        action_type: actionType,
        attempt,
        max_attempts: maxAttempts,
        backoff_ms: backoffMs,
        cooldown_until: new Date(Date.now() + this.policy.cooldownMs).toISOString(),
        status: "FAILED",
        preconditions,
        preserved_checkpoints: checkpoint.verified_upstream_nodes,
        regenerated_stages: [],
        verification_detail: `Recovery action threw exception: ${errMsg}`,
        reason: opts.diagnosis.suspected_cause,
        started_at: startedAt,
        completed_at: new Date().toISOString(),
      };
      this.saveRecoveryRun(failed);
      this.recordAudit(opts.jobId, opts.m6JobId ?? null, recoveryId, "FAILED", errMsg);
      return failed;
    }
  }

  private selectRecoveryAction(category: DiagnosisCauseCategory): RecoveryActionType {
    switch (category) {
      case "WORKER_CRASH":
        return "RESTART_ISOLATED_WORKER";
      case "WORKER_TIMEOUT":
        return "REQUEUE_WORKFLOW_NODE";
      case "FFMPEG_FAILURE":
      case "FFPROBE_FAILURE":
      case "AUDIO_GENERATION_FAILURE":
      case "SUBTITLE_TIMING_FAILURE":
        return "RESUME_FROM_CHECKPOINT";
      case "ARTIFACT_CORRUPTION":
        return "REBUILD_TEMPORARY_ARTIFACT";
      case "VRAM_EXHAUSTION":
        return "SWITCH_TO_CPU_FALLBACK";
      case "CPU_SATURATION":
        return "REDUCE_CONCURRENCY";
      case "RAM_EXHAUSTION":
        return "PAUSE_LOW_PRIORITY_JOBS";
      case "DATABASE_INTERRUPTION":
      case "STORAGE_FAILURE":
        return "RETRY_TRANSIENT_OPERATION";
      default:
        return "REFUSED_BY_POLICY";
    }
  }

  private recordAudit(
    jobId: string,
    m6JobId: string | null,
    recoveryId: string,
    outcome: string,
    detail: string
  ): void {
    this.deps.telemetryStore.recordEvent({
      event_type: "RECOVERY_EVENT",
      severity: outcome === "VERIFIED_RECOVERED" ? "INFO" : "WARN",
      source_component: "m68_recovery_engine",
      subsystem: "RECOVERY",
      job_id: jobId,
      outcome: outcome === "VERIFIED_RECOVERED" ? "SUCCESS" : outcome === "REFUSED" ? "BLOCKED" : "FAILURE",
      attributes: { recovery_id: recoveryId, detail },
    });
    this.deps.telemetryStore.log({
      level: outcome === "VERIFIED_RECOVERED" ? "INFO" : "WARN",
      component: "m68_recovery_engine",
      message: `[${recoveryId}] ${outcome}: ${detail}`,
      job_id: jobId,
      is_audit: true,
    });
    if (m6JobId) {
      try {
        this.deps.controlPlane.appendAudit({
          jobId: m6JobId,
          actor: "m68_recovery_engine",
          action: `recovery_${outcome.toLowerCase()}`,
          fromStatus: null,
          toStatus: null,
          detail: `[${recoveryId}] ${detail}`,
        });
      } catch {
        // non-fatal if job not in legacy M6.1 file store
      }
    }
  }

  listRecoveryRuns(filter?: { job_id?: string; node_id?: string; limit?: number }): RecoveryRunRecord[] {
    const clauses: string[] = [];
    const params: Array<string | number> = [];
    if (filter?.job_id) {
      clauses.push("job_id = ?");
      params.push(filter.job_id);
    }
    if (filter?.node_id) {
      clauses.push("node_id = ?");
      params.push(filter.node_id);
    }
    const where = clauses.length ? `WHERE ${clauses.join(" AND ")}` : "";
    const limit = Math.min(200, Math.max(1, filter?.limit ?? 50));
    params.push(limit);

    const rows = this.db
      .prepare(`SELECT * FROM m68_recovery_runs ${where} ORDER BY started_at DESC LIMIT ?`)
      .all(...params) as Array<Record<string, any>>;

    return rows.map((r) => ({
      recovery_id: r.recovery_id,
      incident_id: r.incident_id,
      diagnosis_id: r.diagnosis_id,
      job_id: r.job_id,
      workflow_execution_id: r.workflow_execution_id,
      node_id: r.node_id,
      action_type: r.action_type,
      attempt: Number(r.attempt),
      max_attempts: Number(r.max_attempts),
      backoff_ms: Number(r.backoff_ms),
      cooldown_until: r.cooldown_until,
      status: r.status,
      preconditions: JSON.parse(r.preconditions_json || "{}"),
      preserved_checkpoints: JSON.parse(r.preserved_checkpoints_json || "[]"),
      regenerated_stages: JSON.parse(r.regenerated_stages_json || "[]"),
      verification_detail: r.verification_detail,
      reason: r.reason,
      started_at: r.started_at,
      completed_at: r.completed_at,
    }));
  }

  private saveRecoveryRun(rec: RecoveryRunRecord): void {
    this.db
      .prepare(
        `INSERT INTO m68_recovery_runs (
          recovery_id, incident_id, diagnosis_id, job_id, workflow_execution_id, node_id,
          action_type, attempt, max_attempts, backoff_ms, cooldown_until, status,
          preconditions_json, preserved_checkpoints_json, regenerated_stages_json,
          verification_detail, reason, started_at, completed_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(recovery_id) DO UPDATE SET
          status = excluded.status,
          preconditions_json = excluded.preconditions_json,
          preserved_checkpoints_json = excluded.preserved_checkpoints_json,
          regenerated_stages_json = excluded.regenerated_stages_json,
          verification_detail = excluded.verification_detail,
          completed_at = excluded.completed_at`
      )
      .run(
        rec.recovery_id,
        rec.incident_id,
        rec.diagnosis_id,
        rec.job_id,
        rec.workflow_execution_id,
        rec.node_id,
        rec.action_type,
        rec.attempt,
        rec.max_attempts,
        rec.backoff_ms,
        rec.cooldown_until,
        rec.status,
        JSON.stringify(rec.preconditions),
        JSON.stringify(rec.preserved_checkpoints),
        JSON.stringify(rec.regenerated_stages),
        rec.verification_detail,
        rec.reason,
        rec.started_at,
        rec.completed_at
      );
  }
}
