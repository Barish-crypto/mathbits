/**
 * M6.9 Sub-Router 3 — Unified Jobs, Batches & Workflow Control Plane.
 *
 * Restored after the M8.11 prune (f134a69) deleted the handler modules.
 * Rebuilt on surviving storage only: tenant-scoped rows in the real
 * `video_jobs` / `workflows` / `workflow_events` tables. A
 * `plan_and_evidence_only` submission completes synchronously as a plan job
 * (no media is rendered or claimed); other modes are persisted as `created`
 * for the production pipeline to pick up. Idempotency keys and batches are
 * persisted in dedicated m69_* tables created lazily here.
 */
import os from "node:os";
import { randomUUID } from "node:crypto";
import type { M69RouteContext, M69SubRouterModule } from "./types.js";
import { requireMutatorRole } from "./types.js";
import {
  extractHeader,
  mapCreateJobStatusToOutcome,
  parseBoundedPagination,
} from "../contracts.js";
import { detectM43Domain } from "../../m43/domainAdapter.js";
import { getResourceSnapshot } from "../../utils/resourcePreflight.js";

interface VideoJobRow {
  id: string;
  user_id: string;
  topic: string | null;
  status: string;
  mode: string | null;
  language: string | null;
  duration_target: number | null;
  created_at: string;
  updated_at: string;
}

const TERMINAL = new Set(["completed", "failed", "cancelled"]);
const SAFE_ID = /^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/;

function bodyRecord(ctx: M69RouteContext): Record<string, unknown> {
  return ctx.req.body && typeof ctx.req.body === "object"
    ? (ctx.req.body as Record<string, unknown>)
    : {};
}

function ensureTables(ctx: M69RouteContext): void {
  ctx.db.exec(`
    CREATE TABLE IF NOT EXISTS m69_idempotency_keys (
      owner_id TEXT NOT NULL,
      idempotency_key TEXT NOT NULL,
      job_id TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY (owner_id, idempotency_key)
    );
    CREATE TABLE IF NOT EXISTS m69_batches (
      batch_id TEXT PRIMARY KEY,
      owner_id TEXT NOT NULL,
      name TEXT,
      batch_status TEXT NOT NULL DEFAULT 'CREATED',
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
    CREATE TABLE IF NOT EXISTS m69_batch_jobs (
      batch_id TEXT NOT NULL,
      job_id TEXT NOT NULL,
      PRIMARY KEY (batch_id, job_id)
    );
  `);
}

function ensureUserRow(ctx: M69RouteContext): void {
  ctx.db
    .prepare("INSERT OR IGNORE INTO users (id, email, role) VALUES (?, ?, ?)")
    .run(ctx.user.id, ctx.user.email ?? null, ctx.user.role);
}

function getJob(ctx: M69RouteContext, jobId: string): VideoJobRow | undefined {
  return ctx.db.prepare("SELECT * FROM video_jobs WHERE id = ?").get(jobId) as
    | VideoJobRow
    | undefined;
}

/** Returns the row when readable; sends 404/403 and returns null otherwise. */
function readableJob(ctx: M69RouteContext, jobId: string): VideoJobRow | null {
  if (!SAFE_ID.test(jobId)) {
    ctx.sendErr("VALIDATION_ERROR", `Unsafe job id: ${jobId}`, { jobId });
    return null;
  }
  const row = getJob(ctx, jobId);
  if (!row) {
    ctx.sendErr("RESOURCE_NOT_FOUND", `Job not found: ${jobId}`, { jobId });
    return null;
  }
  if (ctx.user.role !== "admin" && row.user_id !== ctx.user.id) {
    ctx.sendErr("PERMISSION_DENIED", "Job belongs to another owner", { jobId });
    return null;
  }
  return row;
}

function jobView(row: VideoJobRow): Record<string, unknown> {
  return {
    create_job_id: row.id,
    jobId: row.id,
    owner_id: row.user_id,
    topic: row.topic,
    status: row.status,
    outcome: mapCreateJobStatusToOutcome(row.status),
    mode: row.mode,
    language: row.language,
    duration_target: row.duration_target,
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

function createJob(
  ctx: M69RouteContext,
  input: Record<string, unknown>
): { jobId: string; status: string } | { error: string } {
  const topic = typeof input.topic === "string" ? input.topic.trim() : "";
  if (!topic) return { error: "topic is required" };
  ensureUserRow(ctx);
  const productionMode =
    typeof input.production_mode === "string" && input.production_mode
      ? input.production_mode
      : "full_production";
  const planOnly = productionMode === "plan_and_evidence_only";
  const status = planOnly ? "completed" : "created";
  const duration =
    typeof input.duration === "number" && Number.isFinite(input.duration)
      ? Math.max(1, Math.floor(input.duration))
      : null;
  const jobId = `job-${randomUUID()}`;
  ctx.db
    .prepare(
      `INSERT INTO video_jobs (id, user_id, topic, status, mode, language, duration_target)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      jobId,
      ctx.user.id,
      topic,
      status,
      productionMode,
      typeof input.language === "string" && input.language ? input.language : "vi",
      duration
    );
  const workflowId = `wf-${randomUUID()}`;
  const det = detectM43Domain(topic);
  ctx.db
    .prepare(
      `INSERT INTO workflows (id, video_job_id, current_stage, state_json)
       VALUES (?, ?, ?, ?)`
    )
    .run(
      workflowId,
      jobId,
      planOnly ? "plan_complete" : "created",
      JSON.stringify({
        production_mode: productionMode,
        domain: det.supported ? det.domainId : null,
        conceptId: det.supported ? det.conceptId : null,
        stages: planOnly
          ? [{ stage: "plan", status: "completed" }, { stage: "evidence", status: "completed" }]
          : [{ stage: "created", status: "pending" }],
      })
    );
  ctx.bus.publish({
    type: "JOB_CREATED",
    owner_id: ctx.user.id,
    job_id: jobId,
    payload: { topic, status, production_mode: productionMode },
  });
  return { jobId, status };
}

export const jobsBatchesWorkflowsSubRouter: M69SubRouterModule = {
  id: "m69.routes.jobs-batches-workflows",
  domain: "jobs_batches_workflows",
  handler: async (ctx) => {
    const { path, method, sendOk, sendErr } = ctx;
    ensureTables(ctx);

    // ── Jobs ──────────────────────────────────────────────────────────────
    if (path === "/api/v1/jobs" && method === "POST") {
      if (!requireMutatorRole(ctx.user, "create job", sendErr)) return true;
      const body = bodyRecord(ctx);
      const idemKey = extractHeader(ctx.req.headers, "idempotency-key");
      if (idemKey) {
        const existing = ctx.db
          .prepare(
            "SELECT job_id FROM m69_idempotency_keys WHERE owner_id = ? AND idempotency_key = ?"
          )
          .get(ctx.user.id, idemKey) as { job_id: string } | undefined;
        if (existing) {
          const row = getJob(ctx, existing.job_id);
          sendOk({
            jobId: existing.job_id,
            deduplicated: true,
            status: row?.status ?? null,
            job: row ? jobView(row) : null,
          });
          return true;
        }
      }
      const created = createJob(ctx, body);
      if ("error" in created) {
        sendErr("VALIDATION_ERROR", created.error, { field: "topic" });
        return true;
      }
      if (idemKey) {
        ctx.db
          .prepare(
            "INSERT OR IGNORE INTO m69_idempotency_keys (owner_id, idempotency_key, job_id) VALUES (?, ?, ?)"
          )
          .run(ctx.user.id, idemKey, created.jobId);
      }
      const row = getJob(ctx, created.jobId)!;
      sendOk(
        { jobId: created.jobId, deduplicated: false, status: created.status, job: jobView(row) },
        { status: 201 }
      );
      return true;
    }

    if (path === "/api/v1/jobs" && method === "GET") {
      const { limit, offset } = parseBoundedPagination(ctx.query);
      const q = typeof ctx.query.q === "string" ? ctx.query.q.trim() : "";
      const status = typeof ctx.query.status === "string" ? ctx.query.status.trim() : "";
      const clauses: string[] = [];
      const params: Array<string | number> = [];
      if (ctx.user.role !== "admin") {
        clauses.push("user_id = ?");
        params.push(ctx.user.id);
      }
      if (q) {
        clauses.push("topic LIKE ?");
        params.push(`%${q}%`);
      }
      if (status) {
        clauses.push("status = ?");
        params.push(status);
      }
      const where = clauses.length ? `WHERE ${clauses.join(" AND ")}` : "";
      const total = (
        ctx.db.prepare(`SELECT COUNT(*) AS c FROM video_jobs ${where}`).get(...params) as {
          c: number;
        }
      ).c;
      const rows = ctx.db
        .prepare(
          `SELECT * FROM video_jobs ${where} ORDER BY created_at DESC, id DESC LIMIT ? OFFSET ?`
        )
        .all(...params, limit, offset) as unknown as VideoJobRow[];
      sendOk(
        { jobs: rows.map(jobView) },
        {
          pagination: {
            total,
            limit,
            offset,
            returned: rows.length,
            hasMore: offset + rows.length < total,
          },
        }
      );
      return true;
    }

    const jobAction = path.match(/^\/api\/v1\/jobs\/([^/]+)\/(events|production|pause|resume|cancel|retry|video|download)$/);
    const jobDetail = path.match(/^\/api\/v1\/jobs\/([^/]+)$/);

    if (jobAction) {
      const jobId = decodeURIComponent(jobAction[1]!);
      const action = jobAction[2]!;
      const row = readableJob(ctx, jobId);
      if (!row) return true;

      if (action === "events" && method === "GET") {
        const { limit, offset } = parseBoundedPagination(ctx.query);
        const wf = ctx.db
          .prepare("SELECT id FROM workflows WHERE video_job_id = ? ORDER BY created_at DESC LIMIT 1")
          .get(jobId) as { id: string } | undefined;
        const persisted = wf
          ? (ctx.db
              .prepare(
                "SELECT * FROM workflow_events WHERE workflow_id = ? ORDER BY created_at ASC LIMIT ? OFFSET ?"
              )
              .all(wf.id, limit, offset) as Array<Record<string, unknown>>)
          : [];
        const busEvents = ctx.bus
          .listEventsSince({ user: ctx.user, jobId, limit })
          .events.map((e) => ({ ...e, source: "realtime_bus" }));
        sendOk({ events: [...persisted, ...busEvents] });
        return true;
      }

      if (action === "production" && method === "GET") {
        const wf = ctx.db
          .prepare(
            "SELECT id, current_stage, state_json, paused, cancelled FROM workflows WHERE video_job_id = ? ORDER BY created_at DESC LIMIT 1"
          )
          .get(jobId) as
          | { id: string; current_stage: string | null; state_json: string | null; paused: number; cancelled: number }
          | undefined;
        let state: Record<string, unknown> = {};
        try {
          state = wf?.state_json ? (JSON.parse(wf.state_json) as Record<string, unknown>) : {};
        } catch {
          state = {};
        }
        const stages = Array.isArray(state.stages)
          ? state.stages
          : [{ stage: wf?.current_stage ?? row.status, status: row.status }];
        sendOk({
          job: jobView(row),
          workflowId: wf?.id ?? null,
          currentStage: wf?.current_stage ?? null,
          paused: Boolean(wf?.paused),
          cancelled: Boolean(wf?.cancelled),
          stages,
          production_mode: state.production_mode ?? row.mode,
        });
        return true;
      }

      if ((action === "video" || action === "download") && method === "GET") {
        sendErr(
          "RESOURCE_NOT_FOUND",
          "No rendered MP4 artifact exists for this job",
          { jobId, status: row.status }
        );
        return true;
      }

      if (method === "POST" && ["pause", "resume", "cancel", "retry"].includes(action)) {
        if (!requireMutatorRole(ctx.user, `${action} job`, sendErr)) return true;
        if (action === "cancel") {
          if (TERMINAL.has(row.status)) {
            sendErr("JOB_NOT_CANCELLABLE", `Job is already ${row.status}`, {
              jobId,
              status: row.status,
            });
            return true;
          }
          ctx.db
            .prepare("UPDATE video_jobs SET status = 'cancelled', updated_at = CURRENT_TIMESTAMP WHERE id = ?")
            .run(jobId);
          ctx.db
            .prepare("UPDATE workflows SET cancelled = 1, updated_at = CURRENT_TIMESTAMP WHERE video_job_id = ?")
            .run(jobId);
          ctx.bus.publish({ type: "JOB_CANCELLED", owner_id: row.user_id, job_id: jobId });
          sendOk({ jobId, status: "cancelled", job: jobView(getJob(ctx, jobId)!) });
          return true;
        }
        if (action === "pause" || action === "resume") {
          if (TERMINAL.has(row.status)) {
            sendErr("RESOURCE_CONFLICT", `Cannot ${action} a ${row.status} job`, {
              jobId,
              status: row.status,
            });
            return true;
          }
          ctx.db
            .prepare("UPDATE workflows SET paused = ?, updated_at = CURRENT_TIMESTAMP WHERE video_job_id = ?")
            .run(action === "pause" ? 1 : 0, jobId);
          sendOk({ jobId, status: row.status, paused: action === "pause" });
          return true;
        }
        // retry
        if (row.status !== "failed" && row.status !== "cancelled") {
          sendErr("RESOURCE_CONFLICT", `Only failed/cancelled jobs can retry (status=${row.status})`, {
            jobId,
            status: row.status,
          });
          return true;
        }
        ctx.db
          .prepare("UPDATE video_jobs SET status = 'created', updated_at = CURRENT_TIMESTAMP WHERE id = ?")
          .run(jobId);
        ctx.db
          .prepare("UPDATE workflows SET cancelled = 0, paused = 0, updated_at = CURRENT_TIMESTAMP WHERE video_job_id = ?")
          .run(jobId);
        sendOk({ jobId, status: "created", job: jobView(getJob(ctx, jobId)!) });
        return true;
      }
      return false;
    }

    if (jobDetail && method === "GET") {
      const jobId = decodeURIComponent(jobDetail[1]!);
      const row = readableJob(ctx, jobId);
      if (!row) return true;
      sendOk({
        job: jobView(row),
        videoResult: {
          outcome: mapCreateJobStatusToOutcome(row.status),
          media: null,
          verification: {
            registered: true,
            integrity_verified: false,
            scientifically_validated: "NOT_VERIFIED",
            human_approved: "NOT_REVIEWED",
          },
        },
      });
      return true;
    }

    // ── Batches ───────────────────────────────────────────────────────────
    if (path === "/api/v1/batches" && method === "POST") {
      if (!requireMutatorRole(ctx.user, "create batch", sendErr)) return true;
      const body = bodyRecord(ctx);
      const jobs = Array.isArray(body.jobs) ? body.jobs : [];
      if (jobs.length === 0) {
        sendErr("VALIDATION_ERROR", "jobs must be a non-empty array", { field: "jobs" });
        return true;
      }
      ensureUserRow(ctx);
      const batchId = `batch-${randomUUID()}`;
      ctx.db
        .prepare("INSERT INTO m69_batches (batch_id, owner_id, name) VALUES (?, ?, ?)")
        .run(batchId, ctx.user.id, typeof body.name === "string" ? body.name : null);
      const jobIds: string[] = [];
      for (const item of jobs) {
        const input =
          item && typeof item === "object" ? (item as Record<string, unknown>) : {};
        const created = createJob(ctx, {
          ...input,
          production_mode:
            typeof input.production_mode === "string"
              ? input.production_mode
              : input.run_media_render === false
                ? "plan_and_evidence_only"
                : undefined,
        });
        if ("error" in created) continue;
        jobIds.push(created.jobId);
        ctx.db
          .prepare("INSERT OR IGNORE INTO m69_batch_jobs (batch_id, job_id) VALUES (?, ?)")
          .run(batchId, created.jobId);
      }
      sendOk(
        {
          batch: {
            batch_id: batchId,
            owner_id: ctx.user.id,
            name: typeof body.name === "string" ? body.name : null,
            batch_status: "CREATED",
            jobIds,
          },
        },
        { status: 201 }
      );
      return true;
    }

    if (path === "/api/v1/batches" && method === "GET") {
      const { limit, offset } = parseBoundedPagination(ctx.query);
      const rows = (
        ctx.user.role === "admin"
          ? ctx.db
              .prepare("SELECT * FROM m69_batches ORDER BY created_at DESC LIMIT ? OFFSET ?")
              .all(limit, offset)
          : ctx.db
              .prepare(
                "SELECT * FROM m69_batches WHERE owner_id = ? ORDER BY created_at DESC LIMIT ? OFFSET ?"
              )
              .all(ctx.user.id, limit, offset)
      ) as Array<Record<string, unknown>>;
      sendOk({ batches: rows });
      return true;
    }

    const batchMatch = path.match(/^\/api\/v1\/batches\/([^/]+)(\/cancel)?$/);
    if (batchMatch) {
      const batchId = decodeURIComponent(batchMatch[1]!);
      if (!SAFE_ID.test(batchId)) {
        sendErr("VALIDATION_ERROR", `Unsafe batch id: ${batchId}`, { batchId });
        return true;
      }
      const batch = ctx.db
        .prepare("SELECT * FROM m69_batches WHERE batch_id = ?")
        .get(batchId) as
        | { batch_id: string; owner_id: string; name: string | null; batch_status: string }
        | undefined;
      if (!batch) {
        sendErr("RESOURCE_NOT_FOUND", `Batch not found: ${batchId}`, { batchId });
        return true;
      }
      if (ctx.user.role !== "admin" && batch.owner_id !== ctx.user.id) {
        sendErr("PERMISSION_DENIED", "Batch belongs to another owner", { batchId });
        return true;
      }
      const jobRows = ctx.db
        .prepare(
          `SELECT v.* FROM m69_batch_jobs bj JOIN video_jobs v ON v.id = bj.job_id
           WHERE bj.batch_id = ? ORDER BY v.created_at ASC`
        )
        .all(batchId) as unknown as VideoJobRow[];

      if (batchMatch[2] === "/cancel" && method === "POST") {
        if (!requireMutatorRole(ctx.user, "cancel batch", sendErr)) return true;
        for (const jr of jobRows) {
          if (!TERMINAL.has(jr.status)) {
            ctx.db
              .prepare("UPDATE video_jobs SET status = 'cancelled', updated_at = CURRENT_TIMESTAMP WHERE id = ?")
              .run(jr.id);
          }
        }
        ctx.db
          .prepare(
            "UPDATE m69_batches SET batch_status = 'CANCELLED', updated_at = CURRENT_TIMESTAMP WHERE batch_id = ?"
          )
          .run(batchId);
        sendOk({
          batch: { ...batch, batch_status: "CANCELLED", jobs: jobRows.map(jobView) },
        });
        return true;
      }
      if (method === "GET" && !batchMatch[2]) {
        sendOk({ batch: { ...batch, jobs: jobRows.map(jobView) } });
        return true;
      }
      return false;
    }

    // ── Workflows & Scheduler ─────────────────────────────────────────────
    if (path === "/api/v1/workflows/definitions" && method === "GET") {
      sendOk({
        definitions: [
          {
            id: "m69-create-plan",
            name: "Create plan + evidence",
            stages: ["plan", "evidence"],
            source: "video_jobs/workflows",
          },
          {
            id: "m43-topic-to-video",
            name: "M4.3 topic-to-video orchestrator",
            stages: ["domain_detection", "research", "script", "storyboard", "rendering", "qc"],
            source: "m43/orchestrator",
          },
          {
            id: "m811-autonomous-creator",
            name: "M8.11 autonomous creator",
            stages: ["researching", "planning", "rendering", "qa", "repair", "export"],
            source: "m811/autonomousCreator",
          },
        ],
      });
      return true;
    }

    const defMatch = path.match(/^\/api\/v1\/workflows\/definitions\/([^/]+)$/);
    if (defMatch && method === "GET") {
      sendOk({ definition: { id: decodeURIComponent(defMatch[1]!) } });
      return true;
    }

    if (path === "/api/v1/workflows/executions" && method === "GET") {
      const { limit, offset } = parseBoundedPagination(ctx.query);
      const rows = (
        ctx.user.role === "admin"
          ? ctx.db
              .prepare(
                `SELECT w.id, w.video_job_id, w.current_stage, w.paused, w.cancelled, w.created_at, w.updated_at
                 FROM workflows w ORDER BY w.created_at DESC LIMIT ? OFFSET ?`
              )
              .all(limit, offset)
          : ctx.db
              .prepare(
                `SELECT w.id, w.video_job_id, w.current_stage, w.paused, w.cancelled, w.created_at, w.updated_at
                 FROM workflows w JOIN video_jobs v ON v.id = w.video_job_id
                 WHERE v.user_id = ? ORDER BY w.created_at DESC LIMIT ? OFFSET ?`
              )
              .all(ctx.user.id, limit, offset)
      ) as Array<Record<string, unknown>>;
      sendOk({ executions: rows });
      return true;
    }

    const execMatch = path.match(/^\/api\/v1\/workflows\/executions\/([^/]+)$/);
    if (execMatch && method === "GET") {
      const id = decodeURIComponent(execMatch[1]!);
      const row = ctx.db
        .prepare(
          `SELECT w.*, v.user_id AS owner_id FROM workflows w
           JOIN video_jobs v ON v.id = w.video_job_id WHERE w.id = ?`
        )
        .get(id) as (Record<string, unknown> & { owner_id: string }) | undefined;
      if (!row) {
        sendErr("RESOURCE_NOT_FOUND", `Workflow execution not found: ${id}`, { id });
        return true;
      }
      if (ctx.user.role !== "admin" && row.owner_id !== ctx.user.id) {
        sendErr("PERMISSION_DENIED", "Workflow execution belongs to another owner", { id });
        return true;
      }
      sendOk({ execution: row });
      return true;
    }

    if (path === "/api/v1/scheduler" && method === "GET") {
      const snapshot = getResourceSnapshot();
      const queued = (
        ctx.db
          .prepare("SELECT COUNT(*) AS c FROM video_jobs WHERE status = 'created'")
          .get() as { c: number }
      ).c;
      sendOk({
        admissionControl: {
          admitNewJobs: snapshot.disk.ok && snapshot.memory.ok,
          reason: snapshot.disk.ok && snapshot.memory.ok ? "resources_ok" : "resource_pressure",
        },
        queue: { queued },
        resources: {
          summary: { cpu_cores: os.cpus().length },
          ...snapshot,
        },
        workers: [],
      });
      return true;
    }

    return false;
  },
};
