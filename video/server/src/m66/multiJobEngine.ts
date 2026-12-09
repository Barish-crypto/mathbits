/**
 * M6.6 — Multi-Job Autonomous Execution Engine (`MultiJobAutonomousEngine`).
 *
 * Coordinates safe, isolated, bounded multi-job & batch execution atop:
 * - M6.1 `M6JobControlPlane` (single authoritative job lifecycle)
 * - M6.2 `M62WorkflowEngine` (per-job DAG workflows)
 * - M6.3 `M6ResourceScheduler` (central host resource lease scheduler)
 * - M6.4 `UniversalArtifactRegistry` (content-addressed artifact ownership & lineage)
 * - M6.5 `UniversalKnowledgeTraceabilityEngine` (claim provenance & cross-job invalidation)
 */
import crypto from "node:crypto";
import type { DatabaseSync } from "node:sqlite";
import { getDb } from "../db/index.js";
import { M6JobControlPlane } from "../m6/jobControlPlane.js";
import { M6ResourceScheduler, measureHostResources } from "../m6/resourceScheduler.js";
import { assertSafeId, validateTopicInput } from "../m6/securityGuard.js";
import type { M6JobPriority, M6ResourceLease } from "../m6/types.js";
import { UniversalArtifactRegistry } from "../m64/registry.js";
import { UniversalKnowledgeTraceabilityEngine } from "../m65/traceabilityEngine.js";
import { ensureM66Schema, runM66Tx } from "./dbAdapter.js";
import {
  computeSafeGlobalConcurrencyLimits,
  defaultMultiJobPolicy,
  defaultPerJobBudget,
  rankQueuedJobs,
} from "./fairScheduler.js";
import type {
  BatchExecutionRecord,
  BatchItemOutcome,
  BatchJobSubmissionItem,
  BatchRequest,
  GlobalConcurrencyLimits,
  JobExecutionContext,
  M66CrossJobInvalidationReport,
  M66DispatchLease,
  M66ExecutionState,
  M66FailureCategory,
  M66FailureRecord,
  M66NodeAttemptRecord,
  M66ObservabilitySnapshot,
  M66ResourceAllocation,
  M66SchedulerDecision,
  M66SchedulingPolicy,
  M66SessionFailurePolicy,
  M66SharedCacheLookupInput,
  M66SharedCacheLookupResult,
  M66WorkerCategory,
  MultiJobPolicy,
  MultiJobSession,
  MultiJobSessionStatus,
  PerJobResourceBudget,
} from "./types.js";

export interface MultiJobEngineOptions {
  db?: DatabaseSync;
  controlPlane: M6JobControlPlane;
  scheduler?: M6ResourceScheduler;
  artifactRegistry?: UniversalArtifactRegistry;
  traceabilityEngine?: UniversalKnowledgeTraceabilityEngine;
  concurrencyLimits?: Partial<GlobalConcurrencyLimits>;
  defaultPolicy?: Partial<MultiJobPolicy>;
}

export interface SubmitSingleJobInput extends BatchJobSubmissionItem {
  session_id?: string | null;
  batch_id?: string | null;
  tenant_id?: string;
  owner_id?: string;
  allow_shared_cache?: boolean;
}

export interface ClaimedJobDispatch {
  context: JobExecutionContext;
  lease: M66DispatchLease;
  decision: M66SchedulerDecision;
  allocation: M66ResourceAllocation;
}

export type JobExecutionRunner = (ctx: {
  context: JobExecutionContext;
  lease: M66DispatchLease;
  signal: AbortSignal;
  engine: MultiJobAutonomousEngine;
}) => Promise<{
  status: "COMPLETED" | "PARTIAL" | "FAILED" | "CANCELLED";
  workflow_execution_id?: string | null;
  artifact_ids?: string[];
  error?: string;
  failure_category?: M66FailureCategory;
  measured_cpu_ms?: number;
  measured_peak_ram_mb?: number;
}>;

const ACTIVE_STATES = new Set<M66ExecutionState>(["SCHEDULED", "DISPATCHED", "ACTUALLY_RUNNING"]);
const TERMINAL_STATES = new Set<M66ExecutionState>(["COMPLETED", "FAILED", "PARTIAL", "CANCELLED"]);

function parseJson<T>(raw: string | null | undefined, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function classifyMultiJobFailure(err: unknown): M66FailureCategory {
  const msg = err instanceof Error ? err.message : String(err);
  if (/CANCELLED|aborted/i.test(msg)) return "CANCELLED_DURING_EXECUTION";
  if (/SCIENTIFIC|CONTRADICT|UNSUPPORTED_DOMAIN|BLOCKED/i.test(msg)) return "SCIENTIFIC_BLOCKER";
  if (/RESEARCH/i.test(msg)) return "RESEARCH_WORKER_CRASH";
  if (/TIMEOUT|timed out/i.test(msg)) return "AGENT_TIMEOUT";
  if (/FFMPEG|RENDER/i.test(msg)) return "RENDER_FAILURE";
  if (/GPU|CUDA|VRAM/i.test(msg)) return "GPU_UNAVAILABLE";
  if (/ENOSPC|DISK/i.test(msg)) return "DISK_CAPACITY";
  if (/SHA256|INTEGRITY|CHECKSUM|CORRUPT/i.test(msg)) return "ARTIFACT_INTEGRITY";
  if (/WORKFLOW|DAG|SCHEMA|VALIDATION/i.test(msg)) return "WORKFLOW_VALIDATION";
  if (/SQLITE|DATABASE|DB_/i.test(msg)) return "DB_INTERRUPTION";
  if (/HEARTBEAT/i.test(msg)) return "HEARTBEAT_LOST";
  return "UNKNOWN";
}

export class MultiJobAutonomousEngine {
  public readonly db: DatabaseSync;
  public readonly controlPlane: M6JobControlPlane;
  public readonly scheduler: M6ResourceScheduler;
  public readonly artifactRegistry: UniversalArtifactRegistry | null;
  public readonly traceabilityEngine: UniversalKnowledgeTraceabilityEngine | null;
  public readonly concurrencyLimits: GlobalConcurrencyLimits;
  public readonly defaultPolicy: MultiJobPolicy;

  private activeAbortControllers = new Map<string, AbortController>();
  private liveSchedulerLeases = new Map<string, M6ResourceLease>();

  constructor(opts: MultiJobEngineOptions) {
    this.db = opts.db ?? getDb();
    ensureM66Schema(this.db);
    this.controlPlane = opts.controlPlane;
    this.scheduler = opts.scheduler ?? new M6ResourceScheduler();
    this.artifactRegistry = opts.artifactRegistry ?? null;
    this.traceabilityEngine = opts.traceabilityEngine ?? null;
    this.concurrencyLimits = computeSafeGlobalConcurrencyLimits(opts.concurrencyLimits);
    this.defaultPolicy = defaultMultiJobPolicy({
      max_active_jobs: this.concurrencyLimits.active_jobs,
      max_global_workers: this.concurrencyLimits.cpu_workers,
      ...opts.defaultPolicy,
    });
  }

  // ── Session Management (Phase B) ───────────────────────────────────────────

  createSession(input?: {
    name?: string;
    tenant_id?: string;
    owner_id?: string;
    policy?: Partial<MultiJobPolicy>;
  }): MultiJobSession {
    const sessionId = `mjs-${Date.now()}-${crypto.randomBytes(3).toString("hex")}`;
    const now = new Date().toISOString();
    const policy = defaultMultiJobPolicy({ ...this.defaultPolicy, ...input?.policy });
    const tenantId = input?.tenant_id ?? "default";
    const ownerId = input?.owner_id ?? "local-system";
    const name = input?.name?.trim() || `Session ${sessionId}`;

    this.db
      .prepare(
        `INSERT INTO m66_sessions
         (session_id, name, tenant_id, owner_id, session_policy_json, session_status, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(sessionId, name, tenantId, ownerId, JSON.stringify(policy), "CREATED", now, now);

    return this.getSession(sessionId)!;
  }

  getSession(sessionId: string): MultiJobSession | null {
    const row = this.db
      .prepare(`SELECT * FROM m66_sessions WHERE session_id = ?`)
      .get(sessionId) as Record<string, unknown> | undefined;
    if (!row) return null;

    const jobs = this.listJobContexts({ session_id: sessionId });
    return {
      session_id: String(row.session_id),
      name: String(row.name),
      tenant_id: String(row.tenant_id),
      owner_id: String(row.owner_id),
      submitted_job_ids: jobs.map((j) => j.job_id),
      active_job_ids: jobs.filter((j) => ACTIVE_STATES.has(j.execution_state)).map((j) => j.job_id),
      queued_job_ids: jobs
        .filter((j) => j.execution_state === "QUEUED" || j.execution_state === "WAITING_FOR_RESOURCE")
        .map((j) => j.job_id),
      completed_job_ids: jobs
        .filter((j) => j.execution_state === "COMPLETED" || j.execution_state === "PARTIAL")
        .map((j) => j.job_id),
      failed_job_ids: jobs.filter((j) => j.execution_state === "FAILED").map((j) => j.job_id),
      cancelled_job_ids: jobs.filter((j) => j.execution_state === "CANCELLED").map((j) => j.job_id),
      session_policy: parseJson<MultiJobPolicy>(String(row.session_policy_json), this.defaultPolicy),
      session_status: String(row.session_status) as MultiJobSessionStatus,
      created_at: String(row.created_at),
      updated_at: String(row.updated_at),
    };
  }

  private recomputeSessionStatus(sessionId: string | null): void {
    if (!sessionId) return;
    const session = this.getSession(sessionId);
    if (!session) return;
    if (session.session_status === "PAUSED" || session.session_status === "REQUIRES_APPROVAL") {
      return;
    }

    const total = session.submitted_job_ids.length;
    let nextStatus: MultiJobSessionStatus = session.session_status;
    if (total === 0) {
      nextStatus = "CREATED";
    } else if (session.active_job_ids.length > 0 || session.queued_job_ids.length > 0) {
      nextStatus = "RUNNING";
    } else if (session.cancelled_job_ids.length === total) {
      nextStatus = "CANCELLED";
    } else if (session.completed_job_ids.length === total) {
      nextStatus = "COMPLETED";
    } else if (session.failed_job_ids.length === total) {
      nextStatus = "FAILED";
    } else {
      nextStatus = "PARTIAL";
    }

    this.db
      .prepare(`UPDATE m66_sessions SET session_status = ?, updated_at = ? WHERE session_id = ?`)
      .run(nextStatus, new Date().toISOString(), sessionId);
  }

  // ── Idempotent Job & Batch Submission (Phases B, G, I) ─────────────────────

  submitJob(input: SubmitSingleJobInput): { context: JobExecutionContext; deduplicated: boolean } {
    const topicCheck = validateTopicInput(input.topic);
    if (!topicCheck.ok) {
      throw new Error(`M66_INVALID_JOB_INPUT: ${topicCheck.error ?? "invalid topic"}`);
    }

    const ownerId = input.owner_id ?? "local-system";
    const tenantId = input.tenant_id ?? "default";
    const idempotencyKey = input.idempotency_key?.trim() || null;

    return runM66Tx(this.db, () => {
      // Atomic SQLite idempotency deduplication
      if (idempotencyKey) {
        const existingKey = this.db
          .prepare(`SELECT job_id FROM m66_idempotency_keys WHERE idempotency_key = ?`)
          .get(idempotencyKey) as { job_id: string } | undefined;
        if (existingKey) {
          const existingCtx = this.getJobContext(existingKey.job_id);
          if (existingCtx) {
            this.recordEvent(
              existingCtx.job_id,
              existingCtx.session_id,
              existingCtx.batch_id,
              "IDEMPOTENT_DEDUP",
              null,
              `Deduplicated submission for idempotency_key=${idempotencyKey}`,
              existingCtx.current_attempt,
              { idempotency_key: idempotencyKey }
            );
            return { context: existingCtx, deduplicated: true };
          }
        }
      }

      // Enforce queue capacity limit
      const queuedCountRow = this.db
        .prepare(
          `SELECT COUNT(*) AS cnt FROM m66_job_contexts WHERE execution_state IN ('QUEUED', 'WAITING_FOR_RESOURCE')`
        )
        .get() as { cnt: number };
      if (Number(queuedCountRow.cnt) >= this.defaultPolicy.max_queued_jobs) {
        throw new Error(
          `M66_QUEUE_FULL: queued jobs (${queuedCountRow.cnt}) reached max_queued_jobs (${this.defaultPolicy.max_queued_jobs})`
        );
      }

      // Authoritative M6.1 job record creation (no duplicate Job Control Plane)
      const created = this.controlPlane.createJob(
        {
          topic: input.topic.trim(),
          language: input.language ?? "en",
          orientation: input.orientation ?? "vertical_9x16",
          targetDurationSec: input.target_duration_sec ?? 52,
          priority: input.priority ?? "normal",
          ownerId,
          idempotencyKey: idempotencyKey ?? undefined,
          runMediaRender: input.run_media_render ?? false,
        },
        "m6.6.0"
      );

      const jobId = created.job.jobId;
      const now = new Date().toISOString();
      const budget = defaultPerJobBudget({
        ...this.defaultPolicy.per_job_resource_budget,
        ...input.resource_budget,
      });
      const execPolicy = {
        max_retries: 2,
        run_media_render: Boolean(input.run_media_render ?? false),
        allow_shared_cache: Boolean(input.allow_shared_cache ?? true),
        private_artifacts: Boolean(input.private_artifacts ?? false),
        config_hash:
          input.config_hash ??
          crypto
            .createHash("sha256")
            .update(
              JSON.stringify({
                topic: input.topic.trim(),
                language: input.language ?? "en",
                orientation: input.orientation ?? "vertical_9x16",
                template: input.workflow_template_id ?? "wf-knowledge-to-video",
              })
            )
            .digest("hex")
            .slice(0, 16),
      };

      const ctx: JobExecutionContext = {
        job_id: jobId,
        session_id: input.session_id ?? null,
        batch_id: input.batch_id ?? null,
        tenant_id: tenantId,
        owner_id: ownerId,
        topic: input.topic.trim(),
        workflow_template_id: input.workflow_template_id ?? "wf-knowledge-to-video",
        workflow_execution_id: null,
        priority: input.priority ?? "normal",
        deadline_at: input.deadline_at ?? null,
        execution_state: "QUEUED",
        resource_budget: budget,
        artifact_namespace: `ns/${tenantId}/${ownerId}/${jobId}`,
        execution_policy: execPolicy,
        idempotency_key: idempotencyKey,
        current_attempt: 0,
        retry_count: 0,
        queue_wait_ms: 0,
        execution_duration_ms: 0,
        last_error: null,
        last_failure_category: null,
        created_at: now,
        scheduled_at: null,
        dispatched_at: null,
        started_at: null,
        completed_at: null,
        updated_at: now,
      };

      this.db
        .prepare(
          `INSERT INTO m66_job_contexts
           (job_id, session_id, batch_id, tenant_id, owner_id, topic, workflow_template_id, workflow_execution_id,
            priority, deadline_at, execution_state, resource_budget_json, artifact_namespace, execution_policy_json,
            idempotency_key, current_attempt, retry_count, queue_wait_ms, execution_duration_ms, last_error,
            last_failure_category, created_at, scheduled_at, dispatched_at, started_at, completed_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .run(
          ctx.job_id,
          ctx.session_id,
          ctx.batch_id,
          ctx.tenant_id,
          ctx.owner_id,
          ctx.topic,
          ctx.workflow_template_id,
          ctx.workflow_execution_id,
          ctx.priority,
          ctx.deadline_at,
          ctx.execution_state,
          JSON.stringify(ctx.resource_budget),
          ctx.artifact_namespace,
          JSON.stringify(ctx.execution_policy),
          ctx.idempotency_key,
          ctx.current_attempt,
          ctx.retry_count,
          ctx.queue_wait_ms,
          ctx.execution_duration_ms,
          ctx.last_error,
          ctx.last_failure_category,
          ctx.created_at,
          ctx.scheduled_at,
          ctx.dispatched_at,
          ctx.started_at,
          ctx.completed_at,
          ctx.updated_at
        );

      if (idempotencyKey) {
        this.db
          .prepare(
            `INSERT INTO m66_idempotency_keys (idempotency_key, job_id, owner_id, created_at) VALUES (?, ?, ?, ?)`
          )
          .run(idempotencyKey, jobId, ownerId, now);
      }

      this.recordEvent(
        jobId,
        ctx.session_id,
        ctx.batch_id,
        "JOB_QUEUED",
        null,
        `Job queued in namespace ${ctx.artifact_namespace} (priority=${ctx.priority})`,
        0,
        { priority: ctx.priority, template: ctx.workflow_template_id }
      );
      this.recomputeSessionStatus(ctx.session_id);
      return { context: ctx, deduplicated: false };
    });
  }

  submitBatch(req: BatchRequest): BatchExecutionRecord {
    if (!Array.isArray(req.jobs) || req.jobs.length === 0) {
      throw new Error("M66_EMPTY_BATCH: BatchRequest must include at least one job");
    }

    const batchId = req.batch_id?.trim() || `batch-${Date.now()}-${crypto.randomBytes(3).toString("hex")}`;
    assertSafeId(batchId, "batch_id");
    const tenantId = req.tenant_id ?? "default";
    const ownerId = req.owner_id ?? "local-system";
    const schedulingPolicy: M66SchedulingPolicy = req.scheduling_policy ?? this.defaultPolicy.priority_policy;
    const failurePolicy: M66SessionFailurePolicy = req.failure_policy ?? this.defaultPolicy.failure_isolation_policy;
    const concurrencyLimit = Math.max(
      1,
      Math.min(this.concurrencyLimits.active_jobs, req.concurrency_limit ?? this.concurrencyLimits.active_jobs)
    );

    // Pre-validate items if strict_all_or_nothing is requested
    if (req.strict_all_or_nothing) {
      for (let i = 0; i < req.jobs.length; i++) {
        const check = validateTopicInput(req.jobs[i]!.topic);
        if (!check.ok) {
          throw new Error(`M66_BATCH_STRICT_REJECTED: item[${i}] invalid (${check.error})`);
        }
      }
    }

    const session =
      (req.session_id ? this.getSession(req.session_id) : null) ??
      this.createSession({
        name: req.name ?? `Batch ${batchId}`,
        tenant_id: tenantId,
        owner_id: ownerId,
        policy: {
          max_active_jobs: concurrencyLimit,
          priority_policy: schedulingPolicy,
          failure_isolation_policy: failurePolicy,
        },
      });

    const items: BatchItemOutcome[] = [];
    let accepted = 0;
    let deduplicated = 0;
    let rejected = 0;
    const seenBatchKeys = new Set<string>();

    for (let i = 0; i < req.jobs.length; i++) {
      const raw = req.jobs[i]!;
      const topicCheck = validateTopicInput(raw.topic ?? "");
      if (!topicCheck.ok) {
        rejected++;
        items.push({
          index: i,
          topic: String(raw.topic ?? ""),
          status: "REJECTED",
          job_id: null,
          idempotency_key: raw.idempotency_key ?? null,
          reason: topicCheck.error ?? "Invalid topic",
        });
        continue;
      }

      if (raw.idempotency_key && seenBatchKeys.has(raw.idempotency_key)) {
        const existingKey = this.db
          .prepare(`SELECT job_id FROM m66_idempotency_keys WHERE idempotency_key = ?`)
          .get(raw.idempotency_key) as { job_id: string } | undefined;
        deduplicated++;
        items.push({
          index: i,
          topic: raw.topic.trim(),
          status: "DEDUPLICATED",
          job_id: existingKey?.job_id ?? null,
          idempotency_key: raw.idempotency_key,
          reason: `Duplicate idempotency_key within batch: ${raw.idempotency_key}`,
        });
        continue;
      }

      try {
        const merged: SubmitSingleJobInput = {
          ...req.shared_configuration,
          ...raw,
          session_id: session.session_id,
          batch_id: batchId,
          tenant_id: tenantId,
          owner_id: ownerId,
        };
        const res = this.submitJob(merged);
        if (raw.idempotency_key) seenBatchKeys.add(raw.idempotency_key);
        if (res.deduplicated) {
          deduplicated++;
          items.push({
            index: i,
            topic: raw.topic.trim(),
            status: "DEDUPLICATED",
            job_id: res.context.job_id,
            idempotency_key: raw.idempotency_key ?? null,
            reason: "Returned existing job for idempotency key",
          });
        } else {
          accepted++;
          items.push({
            index: i,
            topic: raw.topic.trim(),
            status: "ACCEPTED",
            job_id: res.context.job_id,
            idempotency_key: raw.idempotency_key ?? null,
            reason: "Accepted and queued",
          });
        }
      } catch (err) {
        rejected++;
        items.push({
          index: i,
          topic: raw.topic.trim(),
          status: "REJECTED",
          job_id: null,
          idempotency_key: raw.idempotency_key ?? null,
          reason: err instanceof Error ? err.message : String(err),
        });
      }
    }

    const now = new Date().toISOString();
    const batchStatus: BatchExecutionRecord["batch_status"] =
      accepted === 0 && deduplicated === 0
        ? "FAILED"
        : rejected > 0
          ? "PARTIAL_ACCEPTED"
          : "ACCEPTED";

    runM66Tx(this.db, () => {
      this.db
        .prepare(
          `INSERT INTO m66_batches
           (batch_id, session_id, name, tenant_id, owner_id, scheduling_policy, concurrency_limit, failure_policy,
            batch_status, total_requested, accepted_count, deduplicated_count, rejected_count, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .run(
          batchId,
          session.session_id,
          req.name?.trim() || `Batch ${batchId}`,
          tenantId,
          ownerId,
          schedulingPolicy,
          concurrencyLimit,
          failurePolicy,
          batchStatus,
          req.jobs.length,
          accepted,
          deduplicated,
          rejected,
          now,
          now
        );

      const ins = this.db.prepare(
        `INSERT INTO m66_batch_items (batch_id, item_index, topic, status, job_id, idempotency_key, reason)
         VALUES (?, ?, ?, ?, ?, ?, ?)`
      );
      for (const it of items) {
        ins.run(batchId, it.index, it.topic, it.status, it.job_id, it.idempotency_key, it.reason);
      }
    });

    return this.getBatch(batchId)!;
  }

  getBatch(batchId: string): BatchExecutionRecord | null {
    const row = this.db
      .prepare(`SELECT * FROM m66_batches WHERE batch_id = ?`)
      .get(batchId) as Record<string, unknown> | undefined;
    if (!row) return null;

    const itemRows = this.db
      .prepare(`SELECT * FROM m66_batch_items WHERE batch_id = ? ORDER BY item_index ASC`)
      .all(batchId) as Array<Record<string, unknown>>;

    return {
      batch_id: String(row.batch_id),
      session_id: String(row.session_id),
      name: String(row.name),
      tenant_id: String(row.tenant_id),
      owner_id: String(row.owner_id),
      scheduling_policy: String(row.scheduling_policy) as M66SchedulingPolicy,
      concurrency_limit: Number(row.concurrency_limit),
      failure_policy: String(row.failure_policy) as M66SessionFailurePolicy,
      batch_status: String(row.batch_status) as BatchExecutionRecord["batch_status"],
      total_requested: Number(row.total_requested),
      accepted_count: Number(row.accepted_count),
      deduplicated_count: Number(row.deduplicated_count),
      rejected_count: Number(row.rejected_count),
      items: itemRows.map((r) => ({
        index: Number(r.item_index),
        topic: String(r.topic),
        status: String(r.status) as BatchItemOutcome["status"],
        job_id: r.job_id ? String(r.job_id) : null,
        idempotency_key: r.idempotency_key ? String(r.idempotency_key) : null,
        reason: String(r.reason),
      })),
      created_at: String(row.created_at),
      updated_at: String(row.updated_at),
    };
  }

  listBatches(ownerId?: string): BatchExecutionRecord[] {
    const rows = ownerId
      ? (this.db
          .prepare(`SELECT batch_id FROM m66_batches WHERE owner_id = ? ORDER BY created_at DESC`)
          .all(ownerId) as Array<{ batch_id: string }>)
      : (this.db
          .prepare(`SELECT batch_id FROM m66_batches ORDER BY created_at DESC`)
          .all() as Array<{ batch_id: string }>);
    return rows.map((r) => this.getBatch(r.batch_id)!).filter(Boolean);
  }

  private recomputeBatchStatus(batchId: string | null): void {
    if (!batchId) return;
    const batch = this.getBatch(batchId);
    if (!batch) return;
    const jobs = this.listJobContexts({ batch_id: batchId });
    if (jobs.length === 0) return;

    const states = jobs.map((j) => j.execution_state);
    let next: BatchExecutionRecord["batch_status"] = batch.batch_status;
    if (states.every((s) => s === "CANCELLED")) next = "CANCELLED";
    else if (states.every((s) => s === "PAUSED")) next = "PAUSED";
    else if (states.some((s) => ACTIVE_STATES.has(s) || s === "QUEUED" || s === "WAITING_FOR_RESOURCE")) {
      next = "RUNNING";
    } else if (states.every((s) => s === "COMPLETED")) {
      next = batch.rejected_count > 0 ? "PARTIAL" : "COMPLETED";
    } else if (states.every((s) => s === "FAILED")) {
      next = "FAILED";
    } else {
      next = "PARTIAL";
    }

    this.db
      .prepare(`UPDATE m66_batches SET batch_status = ?, updated_at = ? WHERE batch_id = ?`)
      .run(next, new Date().toISOString(), batchId);
  }

  // ── Queries ────────────────────────────────────────────────────────────────

  getJobContext(jobId: string): JobExecutionContext | null {
    const row = this.db
      .prepare(`SELECT * FROM m66_job_contexts WHERE job_id = ?`)
      .get(jobId) as Record<string, unknown> | undefined;
    if (!row) return null;
    return this.rowToContext(row);
  }

  listJobContexts(filter?: {
    session_id?: string;
    batch_id?: string;
    owner_id?: string;
    execution_state?: M66ExecutionState;
  }): JobExecutionContext[] {
    const clauses: string[] = [];
    const args: Array<string> = [];
    if (filter?.session_id) {
      clauses.push("session_id = ?");
      args.push(filter.session_id);
    }
    if (filter?.batch_id) {
      clauses.push("batch_id = ?");
      args.push(filter.batch_id);
    }
    if (filter?.owner_id) {
      clauses.push("owner_id = ?");
      args.push(filter.owner_id);
    }
    if (filter?.execution_state) {
      clauses.push("execution_state = ?");
      args.push(filter.execution_state);
    }
    const where = clauses.length > 0 ? `WHERE ${clauses.join(" AND ")}` : "";
    const rows = this.db
      .prepare(`SELECT * FROM m66_job_contexts ${where} ORDER BY created_at DESC`)
      .all(...args) as Array<Record<string, unknown>>;
    return rows.map((r) => this.rowToContext(r));
  }

  private rowToContext(r: Record<string, unknown>): JobExecutionContext {
    return {
      job_id: String(r.job_id),
      session_id: r.session_id ? String(r.session_id) : null,
      batch_id: r.batch_id ? String(r.batch_id) : null,
      tenant_id: String(r.tenant_id),
      owner_id: String(r.owner_id),
      topic: String(r.topic),
      workflow_template_id: String(r.workflow_template_id),
      workflow_execution_id: r.workflow_execution_id ? String(r.workflow_execution_id) : null,
      priority: String(r.priority) as M6JobPriority,
      deadline_at: r.deadline_at ? String(r.deadline_at) : null,
      execution_state: String(r.execution_state) as M66ExecutionState,
      resource_budget: parseJson<PerJobResourceBudget>(String(r.resource_budget_json), defaultPerJobBudget()),
      artifact_namespace: String(r.artifact_namespace),
      execution_policy: parseJson(String(r.execution_policy_json), {
        max_retries: 2,
        run_media_render: false,
        allow_shared_cache: true,
        private_artifacts: false,
        config_hash: "",
      }),
      idempotency_key: r.idempotency_key ? String(r.idempotency_key) : null,
      current_attempt: Number(r.current_attempt),
      retry_count: Number(r.retry_count),
      queue_wait_ms: Number(r.queue_wait_ms),
      execution_duration_ms: Number(r.execution_duration_ms),
      last_error: r.last_error ? String(r.last_error) : null,
      last_failure_category: r.last_failure_category ? (String(r.last_failure_category) as M66FailureCategory) : null,
      created_at: String(r.created_at),
      scheduled_at: r.scheduled_at ? String(r.scheduled_at) : null,
      dispatched_at: r.dispatched_at ? String(r.dispatched_at) : null,
      started_at: r.started_at ? String(r.started_at) : null,
      completed_at: r.completed_at ? String(r.completed_at) : null,
      updated_at: String(r.updated_at),
    };
  }

  // ── Resource Coordination & Per-Category Concurrency (Phases F & J) ────────

  getActiveCategoryCount(category: M66WorkerCategory): number {
    const row = this.db
      .prepare(
        `SELECT COALESCE(SUM(units), 0) AS total FROM m66_resource_allocations
         WHERE worker_category = ? AND status IN ('RESERVED', 'ACTIVE')`
      )
      .get(category) as { total: number };
    return Number(row.total ?? 0);
  }

  getActiveJobUsage(jobId: string): { cpuUnits: number; ramMb: number; vramMb: number; renderWorkers: number } {
    const rows = this.db
      .prepare(
        `SELECT worker_category, units, estimated_cpu_units, estimated_ram_mb, estimated_vram_mb
         FROM m66_resource_allocations
         WHERE job_id = ? AND status IN ('RESERVED', 'ACTIVE')`
      )
      .all(jobId) as Array<Record<string, unknown>>;
    let cpuUnits = 0;
    let ramMb = 0;
    let vramMb = 0;
    let renderWorkers = 0;
    for (const r of rows) {
      cpuUnits += Number(r.estimated_cpu_units ?? 0);
      ramMb += Number(r.estimated_ram_mb ?? 0);
      vramMb += Number(r.estimated_vram_mb ?? 0);
      if (String(r.worker_category) === "render_workers") renderWorkers += Number(r.units ?? 0);
    }
    return { cpuUnits, ramMb, vramMb, renderWorkers };
  }

  /**
   * Reserves category capacity with global limit + per-job budget enforcement.
   * Never bypasses M6.3 `M6ResourceScheduler` for `active_jobs`/`render_workers`.
   */
  async reserveResource(input: {
    job_id: string;
    worker_category: M66WorkerCategory;
    units?: number;
    estimated_cpu_units?: number;
    estimated_ram_mb?: number;
    estimated_vram_mb?: number;
  }): Promise<{ ok: true; allocation: M66ResourceAllocation } | { ok: false; reason: string }> {
    const ctx = this.getJobContext(input.job_id);
    if (!ctx) throw new Error(`M66_JOB_NOT_FOUND: ${input.job_id}`);

    const units = Math.max(1, input.units ?? 1);
    const estCpu = Math.max(0, input.estimated_cpu_units ?? (input.worker_category === "render_workers" ? 2 : 1));
    const estRam = Math.max(0, input.estimated_ram_mb ?? (input.worker_category === "render_workers" ? 512 : 128));
    const estVram = Math.max(0, input.estimated_vram_mb ?? 0);

    // Check global concurrency cap for this category
    const activeCat = this.getActiveCategoryCount(input.worker_category);
    const catLimit = this.concurrencyLimits[input.worker_category];
    if (activeCat + units > catLimit) {
      return {
        ok: false,
        reason: `Global limit reached for ${input.worker_category} (${activeCat}/${catLimit})`,
      };
    }

    // Check per-job resource budget
    const jobUsage = this.getActiveJobUsage(input.job_id);
    if (jobUsage.cpuUnits + estCpu > ctx.resource_budget.max_cpu_units) {
      return {
        ok: false,
        reason: `Per-job CPU budget exceeded (${jobUsage.cpuUnits + estCpu} > ${ctx.resource_budget.max_cpu_units})`,
      };
    }
    if (jobUsage.ramMb + estRam > ctx.resource_budget.max_ram_mb) {
      return {
        ok: false,
        reason: `Per-job RAM budget exceeded (${jobUsage.ramMb + estRam}MB > ${ctx.resource_budget.max_ram_mb}MB)`,
      };
    }
    if (estVram > 0 && jobUsage.vramMb + estVram > ctx.resource_budget.max_vram_mb) {
      return {
        ok: false,
        reason: `Per-job VRAM budget exceeded (${jobUsage.vramMb + estVram}MB > ${ctx.resource_budget.max_vram_mb}MB)`,
      };
    }
    if (input.worker_category === "render_workers" && jobUsage.renderWorkers + units > ctx.resource_budget.max_render_workers) {
      return {
        ok: false,
        reason: `Per-job render worker quota exceeded (${jobUsage.renderWorkers + units} > ${ctx.resource_budget.max_render_workers})`,
      };
    }

    // Coordinate with M6.3 Resource Scheduler (never bypass for job/render leases)
    let schedulerLeaseId: string | null = null;
    if (input.worker_category === "active_jobs" || input.worker_category === "render_workers") {
      const snap = this.scheduler.getSnapshot();
      const kind = input.worker_category === "active_jobs" ? "job" : "render";
      const activeCount = kind === "job" ? snap.activeJobLeases.length : snap.activeRenderLeases.length;
      const limit = kind === "job" ? snap.config.maxConcurrentJobs : snap.config.maxConcurrentRenders;
      if (activeCount >= limit) {
        return {
          ok: false,
          reason: `M6.3 ResourceScheduler ${kind} capacity full (${activeCount}/${limit})`,
        };
      }
      const lease = await this.scheduler.acquire(input.job_id, kind, ctx.priority);
      schedulerLeaseId = lease.leaseId;
      this.liveSchedulerLeases.set(lease.leaseId, lease);
    }

    const allocationId = `alloc-${Date.now()}-${crypto.randomBytes(3).toString("hex")}`;
    const now = new Date().toISOString();

    const allocation: M66ResourceAllocation = {
      allocation_id: allocationId,
      job_id: input.job_id,
      owner_id: ctx.owner_id,
      worker_category: input.worker_category,
      units,
      estimated_cpu_units: estCpu,
      estimated_ram_mb: estRam,
      estimated_vram_mb: estVram,
      measured_cpu_ms: null,
      measured_peak_ram_mb: null,
      scheduler_lease_id: schedulerLeaseId,
      status: "ACTIVE",
      created_at: now,
      released_at: null,
    };

    this.db
      .prepare(
        `INSERT INTO m66_resource_allocations
         (allocation_id, job_id, owner_id, worker_category, units, estimated_cpu_units, estimated_ram_mb,
          estimated_vram_mb, measured_cpu_ms, measured_peak_ram_mb, scheduler_lease_id, status, created_at, released_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        allocation.allocation_id,
        allocation.job_id,
        allocation.owner_id,
        allocation.worker_category,
        allocation.units,
        allocation.estimated_cpu_units,
        allocation.estimated_ram_mb,
        allocation.estimated_vram_mb,
        allocation.measured_cpu_ms,
        allocation.measured_peak_ram_mb,
        allocation.scheduler_lease_id,
        allocation.status,
        allocation.created_at,
        allocation.released_at
      );

    return { ok: true, allocation };
  }

  recordMeasuredUsage(allocationId: string, jobId: string, measuredCpuMs: number, measuredPeakRamMb: number): void {
    const row = this.db
      .prepare(`SELECT job_id FROM m66_resource_allocations WHERE allocation_id = ?`)
      .get(allocationId) as { job_id: string } | undefined;
    if (!row) throw new Error(`M66_ALLOCATION_NOT_FOUND: ${allocationId}`);
    if (row.job_id !== jobId) {
      throw new Error(`M66_ALLOCATION_OWNERSHIP_VIOLATION: job ${jobId} cannot update allocation ${allocationId} owned by ${row.job_id}`);
    }
    this.db
      .prepare(
        `UPDATE m66_resource_allocations SET measured_cpu_ms = ?, measured_peak_ram_mb = ? WHERE allocation_id = ?`
      )
      .run(Math.max(0, Math.round(measuredCpuMs)), Math.max(0, Math.round(measuredPeakRamMb)), allocationId);
  }

  /**
   * Releases a resource allocation ONLY if `requestingJobId` owns it (Phase D isolation).
   */
  releaseResource(allocationId: string, requestingJobId: string): boolean {
    const row = this.db
      .prepare(`SELECT job_id, status, scheduler_lease_id FROM m66_resource_allocations WHERE allocation_id = ?`)
      .get(allocationId) as { job_id: string; status: string; scheduler_lease_id: string | null } | undefined;
    if (!row) return false;
    if (row.job_id !== requestingJobId) {
      throw new Error(
        `M66_ALLOCATION_OWNERSHIP_VIOLATION: job ${requestingJobId} cannot release allocation ${allocationId} owned by ${row.job_id}`
      );
    }
    if (row.status === "RELEASED" || row.status === "RECLAIMED") return false;

    const now = new Date().toISOString();
    this.db
      .prepare(`UPDATE m66_resource_allocations SET status = 'RELEASED', released_at = ? WHERE allocation_id = ?`)
      .run(now, allocationId);

    if (row.scheduler_lease_id) {
      const lease = this.liveSchedulerLeases.get(row.scheduler_lease_id);
      if (lease) {
        this.scheduler.release(lease);
        this.liveSchedulerLeases.delete(row.scheduler_lease_id);
      }
    }
    return true;
  }

  releaseAllJobResources(jobId: string): number {
    const rows = this.db
      .prepare(`SELECT allocation_id FROM m66_resource_allocations WHERE job_id = ? AND status IN ('RESERVED', 'ACTIVE')`)
      .all(jobId) as Array<{ allocation_id: string }>;
    let released = 0;
    for (const r of rows) {
      if (this.releaseResource(r.allocation_id, jobId)) released++;
    }
    return released;
  }

  listAllocations(jobId?: string): M66ResourceAllocation[] {
    const rows = jobId
      ? (this.db
          .prepare(`SELECT * FROM m66_resource_allocations WHERE job_id = ? ORDER BY created_at DESC`)
          .all(jobId) as Array<Record<string, unknown>>)
      : (this.db
          .prepare(`SELECT * FROM m66_resource_allocations ORDER BY created_at DESC LIMIT 200`)
          .all() as Array<Record<string, unknown>>);
    return rows.map((r) => ({
      allocation_id: String(r.allocation_id),
      job_id: String(r.job_id),
      owner_id: String(r.owner_id),
      worker_category: String(r.worker_category) as M66WorkerCategory,
      units: Number(r.units),
      estimated_cpu_units: Number(r.estimated_cpu_units),
      estimated_ram_mb: Number(r.estimated_ram_mb),
      estimated_vram_mb: Number(r.estimated_vram_mb),
      measured_cpu_ms: r.measured_cpu_ms !== null && r.measured_cpu_ms !== undefined ? Number(r.measured_cpu_ms) : null,
      measured_peak_ram_mb:
        r.measured_peak_ram_mb !== null && r.measured_peak_ram_mb !== undefined ? Number(r.measured_peak_ram_mb) : null,
      scheduler_lease_id: r.scheduler_lease_id ? String(r.scheduler_lease_id) : null,
      status: String(r.status) as M66ResourceAllocation["status"],
      created_at: String(r.created_at),
      released_at: r.released_at ? String(r.released_at) : null,
    }));
  }

  // ── Atomic Multi-Job Dispatcher (Phases C, E, F) ───────────────────────────

  /**
   * Atomically selects and claims the highest-ranked eligible job using SQLite
   * `SAVEPOINT` + `m66_dispatch_leases` (`PRIMARY KEY (job_id)`).
   * Prevents duplicate dispatch and concurrent duplicate job starts.
   * When capacity is full, marks queued jobs `WAITING_FOR_RESOURCE` (never `FAILED`).
   */
  async claimNextEligibleJob(opts?: {
    dispatcherId?: string;
    sessionId?: string;
    batchId?: string;
    policy?: M66SchedulingPolicy;
    leaseTtlMs?: number;
  }): Promise<ClaimedJobDispatch | null> {
    const dispatcherId = opts?.dispatcherId ?? `disp-${process.pid}`;
    const policy = opts?.policy ?? this.defaultPolicy.priority_policy;
    const leaseTtlMs = opts?.leaseTtlMs ?? 60_000;

    // Gather eligible candidates (`QUEUED` or `WAITING_FOR_RESOURCE`)
    const allContexts = this.listJobContexts({
      session_id: opts?.sessionId,
      batch_id: opts?.batchId,
    });
    const candidates = allContexts.filter(
      (c) => c.execution_state === "QUEUED" || c.execution_state === "WAITING_FOR_RESOURCE"
    );
    if (candidates.length === 0) return null;

    // Count currently active jobs per owner for FAIR_SHARE
    const activeAll = this.listJobContexts().filter((c) => ACTIVE_STATES.has(c.execution_state));
    const activeByOwner: Record<string, number> = {};
    for (const a of activeAll) {
      activeByOwner[a.owner_id] = (activeByOwner[a.owner_id] ?? 0) + 1;
    }

    const host = measureHostResources();
    const ranked = rankQueuedJobs({
      candidates,
      policy,
      agingSecondsPerBoost: this.defaultPolicy.aging_seconds_per_boost,
      activeJobsByOwner: activeByOwner,
      availableRamMb: host.freeRamMb,
      availableCpuUnits: Math.max(0, this.concurrencyLimits.cpu_workers - this.getActiveCategoryCount("cpu_workers")),
    });

    for (const item of ranked) {
      const candidate = item.job;

      // Skip if parent session is PAUSED or REQUIRES_APPROVAL
      if (candidate.session_id) {
        const sess = this.getSession(candidate.session_id);
        if (sess && (sess.session_status === "PAUSED" || sess.session_status === "REQUIRES_APPROVAL")) {
          this.saveSchedulerDecision({
            ...item.decision,
            outcome: "DEFERRED_PAUSED",
            explanation: `Deferred: parent session ${sess.session_id} is ${sess.session_status}`,
          });
          continue;
        }
      }

      // Check batch concurrency limit
      if (candidate.batch_id) {
        const batch = this.getBatch(candidate.batch_id);
        if (batch) {
          const batchActive = activeAll.filter((a) => a.batch_id === batch.batch_id).length;
          if (batchActive >= batch.concurrency_limit) {
            this.markWaitingForResource(candidate.job_id, `Batch concurrency limit reached (${batchActive}/${batch.concurrency_limit})`);
            this.saveSchedulerDecision({
              ...item.decision,
              outcome: "DEFERRED_QUOTA",
              explanation: `Deferred: batch ${batch.batch_id} active ${batchActive}/${batch.concurrency_limit}`,
            });
            continue;
          }
        }
      }

      // Reserve global `active_jobs` slot via Resource Coordination + M6.3 Scheduler
      const reservation = await this.reserveResource({
        job_id: candidate.job_id,
        worker_category: "active_jobs",
        units: 1,
        estimated_cpu_units: 1,
        estimated_ram_mb: Math.min(256, candidate.resource_budget.max_ram_mb),
      });

      if (!reservation.ok) {
        this.markWaitingForResource(candidate.job_id, reservation.reason);
        this.saveSchedulerDecision({
          ...item.decision,
          outcome: "DEFERRED_RESOURCE",
          explanation: `WAITING_FOR_RESOURCE: ${reservation.reason}`,
        });
        continue;
      }

      // Atomic SQLite claim (`SAVEPOINT` + `m66_dispatch_leases` PRIMARY KEY(job_id))
      try {
        const claimed = runM66Tx(this.db, () => {
          const fresh = this.getJobContext(candidate.job_id);
          if (!fresh || (fresh.execution_state !== "QUEUED" && fresh.execution_state !== "WAITING_FOR_RESOURCE")) {
            return null;
          }
          const existingLease = this.db
            .prepare(`SELECT job_id FROM m66_dispatch_leases WHERE job_id = ?`)
            .get(candidate.job_id);
          if (existingLease) {
            return null;
          }

          const now = new Date().toISOString();
          const attempt = fresh.current_attempt + 1;
          const lease: M66DispatchLease = {
            lease_id: `dlease-${Date.now()}-${crypto.randomBytes(3).toString("hex")}`,
            job_id: candidate.job_id,
            attempt_number: attempt,
            dispatcher_id: dispatcherId,
            acquired_at: now,
            heartbeat_at: now,
            expires_at: new Date(Date.now() + leaseTtlMs).toISOString(),
            released_at: null,
          };

          this.db
            .prepare(
              `INSERT INTO m66_dispatch_leases
               (job_id, lease_id, attempt_number, dispatcher_id, acquired_at, heartbeat_at, expires_at, released_at)
               VALUES (?, ?, ?, ?, ?, ?, ?, NULL)`
            )
            .run(
              lease.job_id,
              lease.lease_id,
              lease.attempt_number,
              lease.dispatcher_id,
              lease.acquired_at,
              lease.heartbeat_at,
              lease.expires_at
            );

          const queueWaitMs = Math.max(0, Date.now() - (Date.parse(fresh.created_at) || Date.now()));
          // Transition QUEUED/WAITING -> SCHEDULED -> DISPATCHED explicitly
          this.db
            .prepare(
              `UPDATE m66_job_contexts
               SET execution_state = 'DISPATCHED', current_attempt = ?, queue_wait_ms = ?,
                   scheduled_at = COALESCE(scheduled_at, ?), dispatched_at = ?, updated_at = ?
               WHERE job_id = ?`
            )
            .run(attempt, queueWaitMs, now, now, now, candidate.job_id);

          this.saveSchedulerDecision(item.decision);
          this.recordEvent(
            candidate.job_id,
            fresh.session_id,
            fresh.batch_id,
            "JOB_DISPATCHED",
            null,
            `Atomically dispatched attempt #${attempt} via lease ${lease.lease_id}`,
            attempt,
            { lease_id: lease.lease_id, policy, score: item.decision.effective_score }
          );

          this.recomputeSessionStatus(fresh.session_id);
          this.recomputeBatchStatus(fresh.batch_id);

          return {
            context: this.getJobContext(candidate.job_id)!,
            lease,
            decision: item.decision,
            allocation: reservation.allocation,
          };
        });

        if (claimed) return claimed;
        // Another dispatcher beat us to the SQLite lease; release our reservation cleanly
        this.releaseResource(reservation.allocation.allocation_id, candidate.job_id);
      } catch {
        this.releaseResource(reservation.allocation.allocation_id, candidate.job_id);
      }
    }

    return null;
  }

  private markWaitingForResource(jobId: string, reason: string): void {
    const now = new Date().toISOString();
    this.db
      .prepare(
        `UPDATE m66_job_contexts SET execution_state = 'WAITING_FOR_RESOURCE', updated_at = ?
         WHERE job_id = ? AND execution_state IN ('QUEUED', 'WAITING_FOR_RESOURCE')`
      )
      .run(now, jobId);

    const m6Job = this.controlPlane.getJob(jobId);
    if (m6Job && m6Job.status === "CREATED") {
      try {
        this.controlPlane.transition(jobId, "WAITING_FOR_RESOURCE", "m66_dispatcher", reason);
      } catch {
        // ignore if already transitioned
      }
    }
  }

  markActuallyRunning(jobId: string, attemptNumber: number, workflowExecutionId?: string | null): JobExecutionContext {
    const ctx = this.getJobContext(jobId);
    if (!ctx) throw new Error(`M66_JOB_NOT_FOUND: ${jobId}`);
    if (ctx.current_attempt !== attemptNumber) {
      throw new Error(`M66_STALE_ATTEMPT: attempt ${attemptNumber} != current ${ctx.current_attempt}`);
    }
    if (ctx.execution_state === "CANCELLED") {
      throw new Error(`M66_JOB_CANCELLED: cannot start cancelled job ${jobId}`);
    }

    const now = new Date().toISOString();
    this.db
      .prepare(
        `UPDATE m66_job_contexts
         SET execution_state = 'ACTUALLY_RUNNING',
             workflow_execution_id = COALESCE(?, workflow_execution_id),
             started_at = COALESCE(started_at, ?),
             updated_at = ?
         WHERE job_id = ?`
      )
      .run(workflowExecutionId ?? null, now, now, jobId);

    this.recordEvent(
      jobId,
      ctx.session_id,
      ctx.batch_id,
      "JOB_ACTUALLY_RUNNING",
      null,
      `Worker confirmed active execution for attempt #${attemptNumber}`,
      attemptNumber,
      { workflow_execution_id: workflowExecutionId ?? null }
    );
    return this.getJobContext(jobId)!;
  }

  /**
   * Executes all eligible jobs in a session/batch up to bounded concurrency using
   * real `claimNextEligibleJob` atomic SQLite claims and per-job AbortControllers.
   */
  async executePendingJobs(
    runner: JobExecutionRunner,
    opts?: {
      sessionId?: string;
      batchId?: string;
      policy?: M66SchedulingPolicy;
      maxConcurrency?: number;
      dispatcherId?: string;
    }
  ): Promise<JobExecutionContext[]> {
    const maxWorkers = Math.max(
      1,
      Math.min(this.concurrencyLimits.active_jobs, opts?.maxConcurrency ?? this.concurrencyLimits.active_jobs)
    );
    const completedIds = new Set<string>();
    const inflight = new Set<Promise<void>>();

    const launchClaimed = (claimed: ClaimedJobDispatch): void => {
      const { context, lease, allocation } = claimed;
      const ac = new AbortController();
      this.activeAbortControllers.set(context.job_id, ac);

      const work = (async () => {
        const t0 = Date.now();
        try {
          this.markActuallyRunning(context.job_id, lease.attempt_number, context.workflow_execution_id);
          const result = await runner({
            context: this.getJobContext(context.job_id)!,
            lease,
            signal: ac.signal,
            engine: this,
          });

          const elapsed = Date.now() - t0;
          if (result.measured_cpu_ms !== undefined || result.measured_peak_ram_mb !== undefined) {
            this.recordMeasuredUsage(
              allocation.allocation_id,
              context.job_id,
              result.measured_cpu_ms ?? elapsed,
              result.measured_peak_ram_mb ?? Math.round(process.memoryUsage().rss / (1024 * 1024))
            );
          }

          // Reject late completion if cancelled while running
          const latest = this.getJobContext(context.job_id);
          if (!latest || latest.execution_state === "CANCELLED" || ac.signal.aborted) {
            this.recordEvent(
              context.job_id,
              context.session_id,
              context.batch_id,
              "LATE_RESULT_REJECTED",
              "CANCELLED_DURING_EXECUTION",
              `Discarded late worker result (${result.status}) for cancelled job ${context.job_id}`,
              lease.attempt_number,
              {}
            );
            return;
          }

          if (result.status === "COMPLETED" || result.status === "PARTIAL") {
            this.completeJobAttempt(context.job_id, lease.attempt_number, result.status, {
              workflowExecutionId: result.workflow_execution_id ?? null,
              durationMs: elapsed,
            });
          } else if (result.status === "CANCELLED") {
            this.cancelJob(context.job_id, "worker_cancelled");
          } else {
            this.recordJobFailure(
              context.job_id,
              lease.attempt_number,
              result.failure_category ?? classifyMultiJobFailure(result.error ?? "FAILED"),
              result.error ?? "Worker reported failure",
              elapsed
            );
          }
        } catch (err) {
          const elapsed = Date.now() - t0;
          const latest = this.getJobContext(context.job_id);
          if (latest && latest.execution_state === "CANCELLED") {
            this.recordEvent(
              context.job_id,
              context.session_id,
              context.batch_id,
              "LATE_ERROR_IGNORED",
              "CANCELLED_DURING_EXECUTION",
              `Ignored post-cancellation error for ${context.job_id}`,
              lease.attempt_number,
              {}
            );
          } else {
            this.recordJobFailure(
              context.job_id,
              lease.attempt_number,
              classifyMultiJobFailure(err),
              err instanceof Error ? err.message : String(err),
              elapsed
            );
          }
        } finally {
          this.activeAbortControllers.delete(context.job_id);
          this.releaseDispatchLease(context.job_id);
          this.releaseAllJobResources(context.job_id);
          completedIds.add(context.job_id);
        }
      })();

      inflight.add(work);
      work.finally(() => inflight.delete(work));
    };

    while (true) {
      while (inflight.size < maxWorkers) {
        const claimed = await this.claimNextEligibleJob({
          dispatcherId: opts?.dispatcherId,
          sessionId: opts?.sessionId,
          batchId: opts?.batchId,
          policy: opts?.policy,
        });
        if (!claimed) break;
        launchClaimed(claimed);
      }

      if (inflight.size === 0) break;
      await Promise.race(inflight);
    }

    return Array.from(completedIds)
      .map((id) => this.getJobContext(id)!)
      .filter(Boolean);
  }

  private completeJobAttempt(
    jobId: string,
    attemptNumber: number,
    status: "COMPLETED" | "PARTIAL",
    opts?: { workflowExecutionId?: string | null; durationMs?: number }
  ): void {
    const ctx = this.getJobContext(jobId);
    if (!ctx || ctx.current_attempt !== attemptNumber || ctx.execution_state === "CANCELLED") return;
    const now = new Date().toISOString();

    this.db
      .prepare(
        `UPDATE m66_job_contexts
         SET execution_state = ?,
             workflow_execution_id = COALESCE(?, workflow_execution_id),
             execution_duration_ms = ?,
             completed_at = ?,
             updated_at = ?
         WHERE job_id = ?`
      )
      .run(status, opts?.workflowExecutionId ?? null, opts?.durationMs ?? 0, now, now, jobId);

    this.recordEvent(
      jobId,
      ctx.session_id,
      ctx.batch_id,
      `JOB_${status}`,
      null,
      `Attempt #${attemptNumber} finished with status=${status} in ${opts?.durationMs ?? 0}ms`,
      attemptNumber,
      {}
    );
    this.recomputeSessionStatus(ctx.session_id);
    this.recomputeBatchStatus(ctx.batch_id);
  }

  private releaseDispatchLease(jobId: string): void {
    this.db.prepare(`DELETE FROM m66_dispatch_leases WHERE job_id = ?`).run(jobId);
  }

  // ── Node Attempt Fencing & Late Result Rejection (Phase G) ─────────────────

  startNodeAttempt(input: {
    job_id: string;
    workflow_execution_id?: string | null;
    node_id: string;
    attempt_number: number;
    worker_id: string;
  }): M66NodeAttemptRecord {
    const ctx = this.getJobContext(input.job_id);
    if (!ctx) throw new Error(`M66_JOB_NOT_FOUND: ${input.job_id}`);
    if (ctx.execution_state === "CANCELLED") {
      throw new Error(`M66_JOB_CANCELLED: cannot start node ${input.node_id} on cancelled job ${input.job_id}`);
    }

    const rec: M66NodeAttemptRecord = {
      attempt_id: `natt-${Date.now()}-${crypto.randomBytes(3).toString("hex")}`,
      job_id: input.job_id,
      workflow_execution_id: input.workflow_execution_id ?? ctx.workflow_execution_id,
      node_id: input.node_id,
      attempt_number: input.attempt_number,
      status: "RUNNING",
      worker_id: input.worker_id,
      result_hash: null,
      error_category: null,
      error_message: null,
      started_at: new Date().toISOString(),
      ended_at: null,
    };

    this.db
      .prepare(
        `INSERT INTO m66_node_attempts
         (attempt_id, job_id, workflow_execution_id, node_id, attempt_number, status, worker_id,
          result_hash, error_category, error_message, started_at, ended_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, NULL, NULL, NULL, ?, NULL)`
      )
      .run(
        rec.attempt_id,
        rec.job_id,
        rec.workflow_execution_id,
        rec.node_id,
        rec.attempt_number,
        rec.status,
        rec.worker_id,
        rec.started_at
      );

    return rec;
  }

  /**
   * Reconciles a worker result against job cancellation, monotonic node attempt number,
   * and duplicate result submission. Preserves full attempt history.
   */
  submitNodeAttemptResult(input: {
    attempt_id: string;
    job_id: string;
    node_id: string;
    attempt_number: number;
    result_payload: unknown;
  }): { accepted: boolean; status: M66NodeAttemptRecord["status"]; reason: string } {
    const ctx = this.getJobContext(input.job_id);
    if (!ctx) throw new Error(`M66_JOB_NOT_FOUND: ${input.job_id}`);

    const now = new Date().toISOString();
    const resultHash = crypto
      .createHash("sha256")
      .update(JSON.stringify(input.result_payload ?? null))
      .digest("hex");

    // 1. Reject if job was cancelled
    if (ctx.execution_state === "CANCELLED") {
      this.db
        .prepare(
          `UPDATE m66_node_attempts SET status = 'REJECTED_CANCELLED', ended_at = ?, error_message = ? WHERE attempt_id = ?`
        )
        .run(now, "Job was cancelled before worker result arrived", input.attempt_id);
      return { accepted: false, status: "REJECTED_CANCELLED", reason: "Job is CANCELLED" };
    }

    // 2. Reject if a newer attempt already exists for (job_id, node_id)
    const maxRow = this.db
      .prepare(`SELECT MAX(attempt_number) AS max_att FROM m66_node_attempts WHERE job_id = ? AND node_id = ?`)
      .get(input.job_id, input.node_id) as { max_att: number | null };
    if (maxRow.max_att !== null && input.attempt_number < Number(maxRow.max_att)) {
      this.db
        .prepare(
          `UPDATE m66_node_attempts SET status = 'REJECTED_STALE', ended_at = ?, error_message = ? WHERE attempt_id = ?`
        )
        .run(now, `Stale attempt ${input.attempt_number} < latest ${maxRow.max_att}`, input.attempt_id);
      return {
        accepted: false,
        status: "REJECTED_STALE",
        reason: `Attempt ${input.attempt_number} superseded by attempt ${maxRow.max_att}`,
      };
    }

    // 3. Reject duplicate completion on same attempt_id
    const curRow = this.db
      .prepare(`SELECT status FROM m66_node_attempts WHERE attempt_id = ?`)
      .get(input.attempt_id) as { status: string } | undefined;
    if (curRow && curRow.status === "COMPLETED") {
      return {
        accepted: false,
        status: "REJECTED_DUPLICATE",
        reason: `Duplicate result submission for attempt ${input.attempt_id}`,
      };
    }

    this.db
      .prepare(
        `UPDATE m66_node_attempts SET status = 'COMPLETED', result_hash = ?, ended_at = ? WHERE attempt_id = ?`
      )
      .run(resultHash, now, input.attempt_id);
    return { accepted: true, status: "COMPLETED", reason: "Accepted latest attempt result" };
  }

  listNodeAttempts(jobId: string): M66NodeAttemptRecord[] {
    const rows = this.db
      .prepare(`SELECT * FROM m66_node_attempts WHERE job_id = ? ORDER BY started_at ASC`)
      .all(jobId) as Array<Record<string, unknown>>;
    return rows.map((r) => ({
      attempt_id: String(r.attempt_id),
      job_id: String(r.job_id),
      workflow_execution_id: r.workflow_execution_id ? String(r.workflow_execution_id) : null,
      node_id: String(r.node_id),
      attempt_number: Number(r.attempt_number),
      status: String(r.status) as M66NodeAttemptRecord["status"],
      worker_id: String(r.worker_id),
      result_hash: r.result_hash ? String(r.result_hash) : null,
      error_category: r.error_category ? (String(r.error_category) as M66FailureCategory) : null,
      error_message: r.error_message ? String(r.error_message) : null,
      started_at: String(r.started_at),
      ended_at: r.ended_at ? String(r.ended_at) : null,
    }));
  }

  // ── Failure Isolation & Session Policies (Phase H) ─────────────────────────

  recordJobFailure(
    jobId: string,
    attemptNumber: number,
    category: M66FailureCategory,
    message: string,
    durationMs = 0
  ): M66FailureRecord {
    const ctx = this.getJobContext(jobId);
    if (!ctx) throw new Error(`M66_JOB_NOT_FOUND: ${jobId}`);

    const now = new Date().toISOString();
    this.db
      .prepare(
        `UPDATE m66_job_contexts
         SET execution_state = 'FAILED', last_error = ?, last_failure_category = ?,
             execution_duration_ms = ?, completed_at = ?, updated_at = ?
         WHERE job_id = ?`
      )
      .run(message, category, durationMs, now, now, jobId);

    // Sync M6.1 Control Plane state safely
    const m6Job = this.controlPlane.getJob(jobId);
    if (m6Job && m6Job.status !== "FAILED" && m6Job.status !== "COMPLETED" && m6Job.status !== "CANCELLED") {
      try {
        m6Job.error = message;
        this.controlPlane.saveJob(m6Job);
        this.controlPlane.transition(jobId, "FAILED", "m66_failure_isolator", `[${category}] ${message}`);
      } catch {
        // preserve existing terminal status
      }
    }

    // Release affected job resources & lease immediately without touching other jobs
    this.releaseDispatchLease(jobId);
    this.releaseAllJobResources(jobId);

    // Apply session-level failure policy (NEVER mark unaffected jobs FAILED)
    let sessionAction = "ISOLATED_CONTINUE_OTHER_JOBS";
    if (ctx.session_id) {
      const sess = this.getSession(ctx.session_id);
      if (sess) {
        const policy = sess.session_policy.failure_isolation_policy;
        if (policy === "FAIL_FAST_SESSION") {
          sessionAction = "FAIL_FAST_CANCEL_REMAINING_QUEUED";
          for (const qid of sess.queued_job_ids) {
            if (qid !== jobId) this.cancelJob(qid, "session_fail_fast");
          }
          this.db
            .prepare(`UPDATE m66_sessions SET session_status = 'PARTIAL', updated_at = ? WHERE session_id = ?`)
            .run(now, sess.session_id);
        } else if (policy === "PAUSE_SESSION") {
          sessionAction = "PAUSED_SESSION_QUEUED_JOBS";
          this.db
            .prepare(`UPDATE m66_sessions SET session_status = 'PAUSED', updated_at = ? WHERE session_id = ?`)
            .run(now, sess.session_id);
        } else if (policy === "REQUIRE_APPROVAL") {
          sessionAction = "SESSION_REQUIRES_APPROVAL";
          this.db
            .prepare(`UPDATE m66_sessions SET session_status = 'REQUIRES_APPROVAL', updated_at = ? WHERE session_id = ?`)
            .run(now, sess.session_id);
        } else {
          this.recomputeSessionStatus(ctx.session_id);
        }
      }
    }

    this.recomputeBatchStatus(ctx.batch_id);

    const eventId = this.recordEvent(
      jobId,
      ctx.session_id,
      ctx.batch_id,
      "JOB_FAILED",
      category,
      message,
      attemptNumber,
      { isolated: true, session_action: sessionAction }
    );

    return {
      event_id: eventId,
      job_id: jobId,
      session_id: ctx.session_id,
      batch_id: ctx.batch_id,
      category,
      message,
      attempt_number: attemptNumber,
      isolated: true,
      session_action: sessionAction,
      recorded_at: now,
    };
  }

  // ── Pause, Resume, Cancel & Safe Retry (Phases D, G, L) ────────────────────

  pauseJob(jobId: string, actor = "operator", expectedOwnerId?: string): JobExecutionContext {
    const ctx = this.assertJobActorAccess(jobId, expectedOwnerId);
    if (TERMINAL_STATES.has(ctx.execution_state)) {
      throw new Error(`M66_CANNOT_PAUSE_TERMINAL: job ${jobId} is ${ctx.execution_state}`);
    }
    const now = new Date().toISOString();
    this.db
      .prepare(`UPDATE m66_job_contexts SET execution_state = 'PAUSED', updated_at = ? WHERE job_id = ?`)
      .run(now, jobId);
    this.releaseDispatchLease(jobId);
    this.releaseAllJobResources(jobId);
    this.recordEvent(jobId, ctx.session_id, ctx.batch_id, "JOB_PAUSED", null, `Paused by ${actor}`, ctx.current_attempt, {});
    this.recomputeBatchStatus(ctx.batch_id);
    return this.getJobContext(jobId)!;
  }

  resumeJob(jobId: string, actor = "operator", expectedOwnerId?: string): JobExecutionContext {
    const ctx = this.assertJobActorAccess(jobId, expectedOwnerId);
    if (ctx.execution_state !== "PAUSED") {
      throw new Error(`M66_CANNOT_RESUME: job ${jobId} is ${ctx.execution_state} (expected PAUSED)`);
    }
    const now = new Date().toISOString();
    this.db
      .prepare(`UPDATE m66_job_contexts SET execution_state = 'QUEUED', updated_at = ? WHERE job_id = ?`)
      .run(now, jobId);
    this.recordEvent(jobId, ctx.session_id, ctx.batch_id, "JOB_RESUMED", null, `Resumed by ${actor}`, ctx.current_attempt, {});
    this.recomputeSessionStatus(ctx.session_id);
    this.recomputeBatchStatus(ctx.batch_id);
    return this.getJobContext(jobId)!;
  }

  cancelJob(jobId: string, actor = "operator", expectedOwnerId?: string): JobExecutionContext {
    const ctx = this.assertJobActorAccess(jobId, expectedOwnerId);
    if (ctx.execution_state === "COMPLETED") {
      throw new Error(`M66_CANNOT_CANCEL_COMPLETED: job ${jobId} already COMPLETED`);
    }
    if (ctx.execution_state === "CANCELLED") return ctx;

    const now = new Date().toISOString();
    this.db
      .prepare(`UPDATE m66_job_contexts SET execution_state = 'CANCELLED', completed_at = ?, updated_at = ? WHERE job_id = ?`)
      .run(now, now, jobId);

    // Abort in-flight worker only for this job (isolated!)
    const ac = this.activeAbortControllers.get(jobId);
    if (ac) ac.abort();

    this.scheduler.cancelQueuedForJob(jobId);
    this.releaseDispatchLease(jobId);
    this.releaseAllJobResources(jobId);

    const m6Job = this.controlPlane.getJob(jobId);
    if (m6Job && m6Job.status !== "CANCELLED" && m6Job.status !== "COMPLETED") {
      try {
        this.controlPlane.transition(jobId, "CANCELLED", actor, `Cancelled via M6.6 by ${actor}`);
      } catch {
        // ignore if already terminal
      }
    }

    this.recordEvent(
      jobId,
      ctx.session_id,
      ctx.batch_id,
      "JOB_CANCELLED",
      "CANCELLED_DURING_EXECUTION",
      `Job cancelled cleanly by ${actor}; completed artifacts preserved`,
      ctx.current_attempt,
      {}
    );
    this.recomputeSessionStatus(ctx.session_id);
    this.recomputeBatchStatus(ctx.batch_id);
    return this.getJobContext(jobId)!;
  }

  retryEligibleJob(jobId: string, actor = "operator", expectedOwnerId?: string): JobExecutionContext {
    const ctx = this.assertJobActorAccess(jobId, expectedOwnerId);
    if (ctx.execution_state !== "FAILED" && ctx.execution_state !== "CANCELLED") {
      throw new Error(`M66_RETRY_NOT_ELIGIBLE: job ${jobId} is ${ctx.execution_state}`);
    }
    if (ctx.last_failure_category === "SCIENTIFIC_BLOCKER") {
      throw new Error(`M66_RETRY_BLOCKED_SCIENTIFIC: cannot auto-retry scientific blocker on ${jobId}`);
    }
    if (ctx.retry_count >= ctx.execution_policy.max_retries) {
      throw new Error(`M66_RETRY_EXHAUSTED: retry_count (${ctx.retry_count}) reached max_retries (${ctx.execution_policy.max_retries})`);
    }

    const now = new Date().toISOString();
    this.db
      .prepare(
        `UPDATE m66_job_contexts
         SET execution_state = 'QUEUED', retry_count = retry_count + 1, last_error = NULL,
             completed_at = NULL, updated_at = ?
         WHERE job_id = ?`
      )
      .run(now, jobId);

    this.recordEvent(
      jobId,
      ctx.session_id,
      ctx.batch_id,
      "JOB_RETRIED",
      null,
      `Re-queued for retry #${ctx.retry_count + 1} by ${actor}`,
      ctx.current_attempt,
      {}
    );
    this.recomputeSessionStatus(ctx.session_id);
    this.recomputeBatchStatus(ctx.batch_id);
    return this.getJobContext(jobId)!;
  }

  pauseBatch(batchId: string, actor = "operator"): BatchExecutionRecord {
    const batch = this.getBatch(batchId);
    if (!batch) throw new Error(`M66_BATCH_NOT_FOUND: ${batchId}`);
    for (const j of this.listJobContexts({ batch_id: batchId })) {
      if (!TERMINAL_STATES.has(j.execution_state) && j.execution_state !== "PAUSED") {
        this.pauseJob(j.job_id, actor);
      }
    }
    this.db
      .prepare(`UPDATE m66_sessions SET session_status = 'PAUSED', updated_at = ? WHERE session_id = ?`)
      .run(new Date().toISOString(), batch.session_id);
    this.recomputeBatchStatus(batchId);
    return this.getBatch(batchId)!;
  }

  resumeBatch(batchId: string, actor = "operator"): BatchExecutionRecord {
    const batch = this.getBatch(batchId);
    if (!batch) throw new Error(`M66_BATCH_NOT_FOUND: ${batchId}`);
    this.db
      .prepare(`UPDATE m66_sessions SET session_status = 'RUNNING', updated_at = ? WHERE session_id = ?`)
      .run(new Date().toISOString(), batch.session_id);
    for (const j of this.listJobContexts({ batch_id: batchId })) {
      if (j.execution_state === "PAUSED") {
        this.resumeJob(j.job_id, actor);
      }
    }
    this.recomputeBatchStatus(batchId);
    return this.getBatch(batchId)!;
  }

  cancelBatch(batchId: string, actor = "operator"): BatchExecutionRecord {
    const batch = this.getBatch(batchId);
    if (!batch) throw new Error(`M66_BATCH_NOT_FOUND: ${batchId}`);
    for (const j of this.listJobContexts({ batch_id: batchId })) {
      if (j.execution_state !== "COMPLETED" && j.execution_state !== "CANCELLED") {
        this.cancelJob(j.job_id, actor);
      }
    }
    this.recomputeBatchStatus(batchId);
    return this.getBatch(batchId)!;
  }

  cancelSelectedJobs(jobIds: string[], actor = "operator", expectedOwnerId?: string): JobExecutionContext[] {
    return jobIds.map((id) => this.cancelJob(id, actor, expectedOwnerId));
  }

  // ── Cross-Job Isolation & Safe Shared Knowledge / Cache Reuse (Phases D, K) ─

  assertJobActorAccess(jobId: string, expectedOwnerId?: string): JobExecutionContext {
    const ctx = this.getJobContext(jobId);
    if (!ctx) throw new Error(`M66_JOB_NOT_FOUND: ${jobId}`);
    if (expectedOwnerId && ctx.owner_id !== expectedOwnerId) {
      throw new Error(
        `M66_CROSS_JOB_ACCESS_DENIED: actor ${expectedOwnerId} cannot mutate job ${jobId} owned by ${ctx.owner_id}`
      );
    }
    return ctx;
  }

  assertJobArtifactOwnership(requestingJobId: string, artifactId: string): void {
    if (!this.artifactRegistry) {
      throw new Error("M66_ARTIFACT_REGISTRY_UNAVAILABLE");
    }
    const art = this.artifactRegistry.getArtifact(artifactId);
    if (!art) throw new Error(`M66_ARTIFACT_NOT_FOUND: ${artifactId}`);
    if (art.job_id !== requestingJobId) {
      throw new Error(
        `M66_CROSS_JOB_ARTIFACT_VIOLATION: job ${requestingJobId} cannot modify artifact ${artifactId} owned by job ${art.job_id}`
      );
    }
  }

  /**
   * Phase K — 7-condition safe shared cache & knowledge reuse across jobs.
   * Never leaks private job data; blocks stale or scientifically unvalidated artifacts.
   */
  lookupSafeSharedCache(input: M66SharedCacheLookupInput): M66SharedCacheLookupResult {
    const reasons: string[] = [];
    const checks = {
      compatible_version: false,
      valid_content_hash: false,
      compatible_producer_version: false,
      compatible_configuration: false,
      valid_authorization: false,
      no_stale_knowledge: false,
      scientific_validation_satisfied: false,
    };

    if (!this.artifactRegistry) {
      reasons.push("M6.4 UniversalArtifactRegistry not attached");
      return { allowed: false, artifact_id: input.artifact_id, reasons, checks };
    }

    const art = this.artifactRegistry.getArtifact(input.artifact_id);
    if (!art) {
      reasons.push(`Artifact not found: ${input.artifact_id}`);
      return { allowed: false, artifact_id: input.artifact_id, reasons, checks };
    }

    // 1. Compatible artifact version
    checks.compatible_version = input.expected_version === undefined || art.version === input.expected_version;
    if (!checks.compatible_version) {
      reasons.push(`Artifact version mismatch (${art.version} != ${input.expected_version})`);
    }

    // 2. Valid SHA256 content hash
    const integrity = this.artifactRegistry.verifyArtifact(art.id, "m66_shared_cache");
    checks.valid_content_hash = integrity.integrity_status === "VERIFIED";
    if (!checks.valid_content_hash) {
      reasons.push(`Artifact integrity check failed (${integrity.integrity_status})`);
    }

    // 3. Compatible producer version
    checks.compatible_producer_version =
      !input.expected_producer_version || art.producer_version === input.expected_producer_version;
    if (!checks.compatible_producer_version) {
      reasons.push(`Producer version mismatch (${art.producer_version} != ${input.expected_producer_version})`);
    }

    // 4. Compatible configuration
    const sourceJobCtx = this.getJobContext(art.job_id);
    const metaRec = art.metadata as unknown as Record<string, unknown>;
    const artConfigHash = metaRec?.config_hash ?? sourceJobCtx?.execution_policy.config_hash;
    checks.compatible_configuration =
      !input.expected_config_hash || !artConfigHash || String(artConfigHash) === input.expected_config_hash;
    if (!checks.compatible_configuration) {
      reasons.push(`Configuration hash mismatch (${artConfigHash} != ${input.expected_config_hash})`);
    }

    // 5. Valid authorization (private job data must NEVER leak cross-job/cross-owner)
    const isPrivate = Boolean(sourceJobCtx?.execution_policy.private_artifacts);
    const sameOwner = art.owner_id === input.requesting_owner_id;
    const sameTenant = art.tenant_id === input.requesting_tenant_id;
    checks.valid_authorization = sameOwner || (!isPrivate && sameTenant);
    if (!checks.valid_authorization) {
      reasons.push("Authorization denied: private job artifact cannot leak across owners/tenants");
    }

    // 6. No stale knowledge dependency
    const notStaleLifecycle = art.lifecycle_status !== "INVALID" && art.lifecycle_status !== "DELETED";
    const notStaleValidation = art.validation_status !== "INVALID";
    checks.no_stale_knowledge = notStaleLifecycle && notStaleValidation;
    if (!checks.no_stale_knowledge) {
      reasons.push(`Artifact is stale or invalid (lifecycle=${art.lifecycle_status}, validation=${art.validation_status})`);
    }

    // 7. Satisfied M6.5 scientific validation
    if (this.traceabilityEngine && input.related_claim_ids && input.related_claim_ids.length > 0) {
      let allClaimsValid = true;
      for (const cid of input.related_claim_ids) {
        const claim = this.traceabilityEngine.getClaim(cid);
        if (!claim || claim.verification_status === "CONTRADICTED" || claim.verification_status === "UNVERIFIED") {
          allClaimsValid = false;
          reasons.push(`Claim ${cid} fails scientific validation (${claim?.verification_status ?? "missing"})`);
        }
      }
      checks.scientific_validation_satisfied = allClaimsValid;
    } else {
      checks.scientific_validation_satisfied = art.validation_status !== "INVALID";
      if (!checks.scientific_validation_satisfied) {
        reasons.push(`Artifact validation status is ${art.validation_status}`);
      }
    }

    const allowed = Object.values(checks).every(Boolean);
    return { allowed, artifact_id: input.artifact_id, reasons, checks };
  }

  /**
   * Phase K — Cross-job knowledge invalidation.
   * Versions a claim in M6.5, marks all affected M6.4 artifacts across ALL jobs as STALE,
   * and NEVER automatically rewrites or deletes existing videos.
   */
  invalidateDerivedOutputsOnClaimChange(input: {
    claim_id: string;
    new_claim_text: string;
    reason: string;
    actor: string;
    supporting_evidence_ids?: string[];
  }): M66CrossJobInvalidationReport {
    if (!this.traceabilityEngine) {
      throw new Error("M66_TRACEABILITY_ENGINE_UNAVAILABLE");
    }
    const { claim: updated, impact } = this.traceabilityEngine.updateClaimVersion(
      input.claim_id,
      { claim_text: input.new_claim_text },
      {
        reason: input.reason,
        actor: input.actor,
        supporting_evidence_ids: input.supporting_evidence_ids,
      }
    );

    const affectedJobIds = new Set<string>();
    if (this.artifactRegistry) {
      for (const artId of impact.stale_artifact_ids) {
        const art = this.artifactRegistry.getArtifact(artId);
        if (art) {
          affectedJobIds.add(art.job_id);
          // Mark validation_status INVALID so shared cache lookup blocks stale reuse
          this.db
            .prepare(`UPDATE m64_artifacts SET validation_status = 'INVALID', updated_at = ? WHERE id = ?`)
            .run(new Date().toISOString(), artId);
        }
      }
    }

    return {
      claim_id: input.claim_id,
      previous_version: impact.previous_version,
      new_version: updated.version,
      affected_job_ids: Array.from(affectedJobIds),
      stale_artifact_ids: impact.stale_artifact_ids,
      auto_rewritten_videos: false,
      generated_at: new Date().toISOString(),
    };
  }

  // ── Scheduler Decisions, Events & Real Observability (Phase M) ─────────────

  private saveSchedulerDecision(dec: M66SchedulerDecision): void {
    this.db
      .prepare(
        `INSERT INTO m66_scheduler_decisions
         (decision_id, job_id, policy, outcome, effective_score, base_priority_weight,
          aging_boost, fairness_penalty, queue_wait_ms, explanation, decided_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        dec.decision_id,
        dec.job_id,
        dec.policy,
        dec.outcome,
        dec.effective_score,
        dec.base_priority_weight,
        dec.aging_boost,
        dec.fairness_penalty,
        dec.queue_wait_ms,
        dec.explanation,
        dec.decided_at
      );
  }

  listSchedulerDecisions(jobId?: string, limit = 100): M66SchedulerDecision[] {
    const rows = jobId
      ? (this.db
          .prepare(`SELECT * FROM m66_scheduler_decisions WHERE job_id = ? ORDER BY decided_at DESC LIMIT ?`)
          .all(jobId, limit) as Array<Record<string, unknown>>)
      : (this.db
          .prepare(`SELECT * FROM m66_scheduler_decisions ORDER BY decided_at DESC LIMIT ?`)
          .all(limit) as Array<Record<string, unknown>>);
    return rows.map((r) => ({
      decision_id: String(r.decision_id),
      job_id: String(r.job_id),
      policy: String(r.policy) as M66SchedulingPolicy,
      outcome: String(r.outcome) as M66SchedulerDecision["outcome"],
      effective_score: Number(r.effective_score),
      base_priority_weight: Number(r.base_priority_weight),
      aging_boost: Number(r.aging_boost),
      fairness_penalty: Number(r.fairness_penalty),
      queue_wait_ms: Number(r.queue_wait_ms),
      explanation: String(r.explanation),
      decided_at: String(r.decided_at),
    }));
  }

  private recordEvent(
    jobId: string,
    sessionId: string | null,
    batchId: string | null,
    eventType: string,
    category: M66FailureCategory | null,
    message: string,
    attemptNumber: number,
    payload: Record<string, unknown>
  ): string {
    const eventId = `m66ev-${Date.now()}-${crypto.randomBytes(3).toString("hex")}`;
    this.db
      .prepare(
        `INSERT INTO m66_execution_events
         (event_id, job_id, session_id, batch_id, event_type, category, message, attempt_number, payload_json, recorded_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        eventId,
        jobId,
        sessionId,
        batchId,
        eventType,
        category,
        message,
        attemptNumber,
        JSON.stringify(payload),
        new Date().toISOString()
      );
    return eventId;
  }

  listFailureRecords(jobId?: string): M66FailureRecord[] {
    const rows = jobId
      ? (this.db
          .prepare(`SELECT * FROM m66_execution_events WHERE event_type = 'JOB_FAILED' AND job_id = ? ORDER BY recorded_at DESC`)
          .all(jobId) as Array<Record<string, unknown>>)
      : (this.db
          .prepare(`SELECT * FROM m66_execution_events WHERE event_type = 'JOB_FAILED' ORDER BY recorded_at DESC LIMIT 100`)
          .all() as Array<Record<string, unknown>>);
    return rows.map((r) => {
      const payload = parseJson<Record<string, unknown>>(String(r.payload_json), {});
      return {
        event_id: String(r.event_id),
        job_id: String(r.job_id),
        session_id: r.session_id ? String(r.session_id) : null,
        batch_id: r.batch_id ? String(r.batch_id) : null,
        category: (r.category ? String(r.category) : "UNKNOWN") as M66FailureCategory,
        message: String(r.message),
        attempt_number: Number(r.attempt_number),
        isolated: Boolean(payload.isolated ?? true),
        session_action: String(payload.session_action ?? "ISOLATED_CONTINUE_OTHER_JOBS"),
        recorded_at: String(r.recorded_at),
      };
    });
  }

  /**
   * Phase M — Real Observability computed strictly from persisted SQLite records
   * and live `node:os` host measurements. Zero fabricated throughput/success rates.
   */
  getObservabilitySnapshot(): M66ObservabilitySnapshot {
    const jobs = this.listJobContexts();
    const counts = {
      total_submitted: jobs.length,
      queued: 0,
      scheduled: 0,
      dispatched: 0,
      actually_running: 0,
      waiting_for_resource: 0,
      paused: 0,
      completed: 0,
      failed: 0,
      partial: 0,
      cancelled: 0,
      active_workflows: 0,
      active_nodes: 0,
    };

    let waitSum = 0;
    let waitCount = 0;
    let durSum = 0;
    let durCount = 0;
    let totalRetries = 0;

    for (const j of jobs) {
      totalRetries += j.retry_count;
      if (j.queue_wait_ms > 0) {
        waitSum += j.queue_wait_ms;
        waitCount++;
      }
      if (j.execution_duration_ms > 0) {
        durSum += j.execution_duration_ms;
        durCount++;
      }
      switch (j.execution_state) {
        case "QUEUED":
          counts.queued++;
          break;
        case "SCHEDULED":
          counts.scheduled++;
          break;
        case "DISPATCHED":
          counts.dispatched++;
          break;
        case "ACTUALLY_RUNNING":
          counts.actually_running++;
          if (j.workflow_execution_id) counts.active_workflows++;
          break;
        case "WAITING_FOR_RESOURCE":
          counts.waiting_for_resource++;
          break;
        case "PAUSED":
          counts.paused++;
          break;
        case "COMPLETED":
          counts.completed++;
          break;
        case "FAILED":
          counts.failed++;
          break;
        case "PARTIAL":
          counts.partial++;
          break;
        case "CANCELLED":
          counts.cancelled++;
          break;
      }
    }

    const activeNodesRow = this.db
      .prepare(`SELECT COUNT(*) AS cnt FROM m66_node_attempts WHERE status = 'RUNNING'`)
      .get() as { cnt: number };
    counts.active_nodes = Number(activeNodesRow.cnt ?? 0);

    const workerUtilization = {} as Record<M66WorkerCategory, { active: number; limit: number }>;
    for (const cat of Object.keys(this.concurrencyLimits) as M66WorkerCategory[]) {
      workerUtilization[cat] = {
        active: this.getActiveCategoryCount(cat),
        limit: this.concurrencyLimits[cat],
      };
    }

    const allocs = this.listAllocations();
    const allocByJob: M66ObservabilitySnapshot["resource_allocation_by_job"] = {};
    for (const a of allocs) {
      const entry = (allocByJob[a.job_id] ??= {
        active_allocations: 0,
        estimated_cpu_units: 0,
        estimated_ram_mb: 0,
        measured_cpu_ms: 0,
        measured_peak_ram_mb: 0,
      });
      if (a.status === "ACTIVE" || a.status === "RESERVED") {
        entry.active_allocations++;
        entry.estimated_cpu_units += a.estimated_cpu_units;
        entry.estimated_ram_mb += a.estimated_ram_mb;
      }
      if (a.measured_cpu_ms) entry.measured_cpu_ms += a.measured_cpu_ms;
      if (a.measured_peak_ram_mb) {
        entry.measured_peak_ram_mb = Math.max(entry.measured_peak_ram_mb, a.measured_peak_ram_mb);
      }
    }

    const failureCategories: Record<string, number> = {};
    for (const f of this.listFailureRecords()) {
      failureCategories[f.category] = (failureCategories[f.category] ?? 0) + 1;
    }

    const host = measureHostResources();
    return {
      captured_at: new Date().toISOString(),
      counts,
      concurrency_limits: { ...this.concurrencyLimits },
      worker_utilization: workerUtilization,
      resource_allocation_by_job: allocByJob,
      timing: {
        avg_queue_wait_ms: waitCount > 0 ? Math.round(waitSum / waitCount) : 0,
        avg_execution_duration_ms: durCount > 0 ? Math.round(durSum / durCount) : 0,
        total_retries: totalRetries,
      },
      failure_categories: failureCategories,
      host: {
        cpu_cores: host.cpuCores,
        total_ram_mb: host.totalRamMb,
        free_ram_mb: host.freeRamMb,
        process_rss_mb: host.processRssMb,
        gpu_available: host.gpuAvailable,
        gpu_note: host.gpuNote,
      },
    };
  }
}
