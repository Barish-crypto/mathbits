import { randomUUID } from "node:crypto";
import type { DatabaseSync } from "node:sqlite";
import { getDb } from "../db/index.js";
import { PIPELINE_STAGES } from "../workflows/engine.js";

export type CheckpointStatus = "pending" | "running" | "completed" | "failed" | "skipped";

/** Stages aligned with WorkflowEngine PIPELINE_STAGES for selective resume. */
export const CHECKPOINT_STAGES = PIPELINE_STAGES;

export const JOB_CHECKPOINTS_MIGRATION_ID = "2026-12-07-m18-job-checkpoints";

export interface JobCheckpoint {
  id: string;
  jobId: string;
  workflowId: string | null;
  stage: string;
  status: CheckpointStatus;
  idempotencyKey: string;
  payload: unknown | null;
  attempts: number;
  updatedAt: string;
  createdAt: string;
}

export interface SaveCheckpointInput {
  jobId: string;
  workflowId?: string | null;
  stage: string;
  status: CheckpointStatus;
  idempotencyKey: string;
  payload?: unknown;
  /** Optional DatabaseSync for tests / explicit connection. */
  db?: DatabaseSync;
}

interface JobCheckpointRow {
  id: string;
  job_id: string;
  workflow_id: string | null;
  stage: string;
  status: string;
  idempotency_key: string;
  payload_json: string | null;
  attempts: number;
  updated_at: string;
  created_at: string;
}

const VALID_STATUSES: readonly CheckpointStatus[] = [
  "pending",
  "running",
  "completed",
  "failed",
  "skipped",
];

function isCheckpointStatus(value: string): value is CheckpointStatus {
  return (VALID_STATUSES as readonly string[]).includes(value);
}

function resolveDb(db?: DatabaseSync): DatabaseSync {
  return db ?? getDb();
}

function nowIso(): string {
  return new Date().toISOString();
}

function parsePayload(raw: string | null): unknown | null {
  if (raw == null || raw === "") return null;
  try {
    return JSON.parse(raw) as unknown;
  } catch {
    return raw;
  }
}

function mapRow(row: JobCheckpointRow): JobCheckpoint {
  if (!isCheckpointStatus(row.status)) {
    throw new Error(`Unknown checkpoint status in DB: ${row.status}`);
  }
  return {
    id: row.id,
    jobId: row.job_id,
    workflowId: row.workflow_id ?? null,
    stage: row.stage,
    status: row.status,
    idempotencyKey: row.idempotency_key,
    payload: parsePayload(row.payload_json),
    attempts: row.attempts ?? 0,
    updatedAt: row.updated_at,
    createdAt: row.created_at,
  };
}

/**
 * Create `job_checkpoints` (idempotent) and optionally register schema_migrations.
 */
export function ensureTables(db: DatabaseSync): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS job_checkpoints (
      id TEXT PRIMARY KEY,
      job_id TEXT NOT NULL,
      workflow_id TEXT,
      stage TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending',
      idempotency_key TEXT UNIQUE NOT NULL,
      payload_json TEXT,
      attempts INTEGER DEFAULT 0,
      updated_at TEXT DEFAULT CURRENT_TIMESTAMP,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    );
    CREATE INDEX IF NOT EXISTS idx_job_checkpoints_job ON job_checkpoints(job_id);
    CREATE INDEX IF NOT EXISTS idx_job_checkpoints_job_stage ON job_checkpoints(job_id, stage);
  `);

  try {
    db.exec(`CREATE TABLE IF NOT EXISTS schema_migrations (
      id TEXT PRIMARY KEY,
      applied_at TEXT DEFAULT CURRENT_TIMESTAMP
    )`);
    db.prepare("INSERT OR IGNORE INTO schema_migrations (id) VALUES (?)").run(
      JOB_CHECKPOINTS_MIGRATION_ID
    );
  } catch {
    // schema_migrations may be unavailable in exotic test harnesses
  }
}

/** Upsert a checkpoint by idempotency_key. */
export function saveCheckpoint(input: SaveCheckpointInput): JobCheckpoint {
  const db = resolveDb(input.db);
  ensureTables(db);

  const jobId = input.jobId?.trim();
  const stage = input.stage?.trim();
  const idempotencyKey = input.idempotencyKey?.trim();
  if (!jobId) throw new Error("jobId is required");
  if (!stage) throw new Error("stage is required");
  if (!idempotencyKey) throw new Error("idempotencyKey is required");
  if (!isCheckpointStatus(input.status)) {
    throw new Error(`Invalid checkpoint status: ${String(input.status)}`);
  }

  const existing = getCheckpoint(idempotencyKey, db);
  const ts = nowIso();
  const payloadJson =
    input.payload === undefined ? null : JSON.stringify(input.payload);
  const workflowId = input.workflowId ?? null;

  if (existing) {
    db.prepare(
      `UPDATE job_checkpoints
       SET job_id = ?, workflow_id = ?, stage = ?, status = ?,
           payload_json = COALESCE(?, payload_json),
           attempts = attempts + 1,
           updated_at = ?
       WHERE idempotency_key = ?`
    ).run(jobId, workflowId, stage, input.status, payloadJson, ts, idempotencyKey);
    const updated = getCheckpoint(idempotencyKey, db);
    if (!updated) throw new Error("checkpoint update failed");
    return updated;
  }

  const id = randomUUID();
  try {
    db.prepare(
      `INSERT INTO job_checkpoints
        (id, job_id, workflow_id, stage, status, idempotency_key, payload_json, attempts, updated_at, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?, ?)`
    ).run(id, jobId, workflowId, stage, input.status, idempotencyKey, payloadJson, ts, ts);
  } catch (err) {
    const raced = getCheckpoint(idempotencyKey, db);
    if (raced) return raced;
    throw err;
  }

  const created = getCheckpoint(idempotencyKey, db);
  if (!created) throw new Error("checkpoint insert failed");
  return created;
}

export function getCheckpoint(
  idempotencyKey: string,
  db?: DatabaseSync
): JobCheckpoint | null {
  const conn = resolveDb(db);
  ensureTables(conn);
  const key = idempotencyKey?.trim();
  if (!key) return null;
  const row = conn
    .prepare("SELECT * FROM job_checkpoints WHERE idempotency_key = ?")
    .get(key) as JobCheckpointRow | undefined;
  return row ? mapRow(row) : null;
}

export function listCheckpointsForJob(
  jobId: string,
  db?: DatabaseSync
): JobCheckpoint[] {
  const conn = resolveDb(db);
  ensureTables(conn);
  const id = jobId?.trim();
  if (!id) return [];
  const rows = conn
    .prepare(
      `SELECT * FROM job_checkpoints
       WHERE job_id = ?
       ORDER BY created_at ASC, rowid ASC`
    )
    .all(id) as unknown as JobCheckpointRow[];
  return rows.map(mapRow);
}

/**
 * Furthest completed stage in PIPELINE_STAGES order for the job,
 * or chronologically latest completed stage if none match the pipeline list.
 */
export function getLastCompletedStage(
  jobId: string,
  db?: DatabaseSync
): string | null {
  const conn = resolveDb(db);
  ensureTables(conn);
  const id = jobId?.trim();
  if (!id) return null;

  const rows = conn
    .prepare(
      `SELECT stage, updated_at FROM job_checkpoints
       WHERE job_id = ? AND status = 'completed'
       ORDER BY updated_at DESC`
    )
    .all(id) as Array<{ stage: string; updated_at: string }>;

  if (rows.length === 0) return null;

  const completed = new Set(rows.map((r) => r.stage));
  let last: string | null = null;
  for (const stage of CHECKPOINT_STAGES) {
    if (completed.has(stage)) last = stage;
  }
  if (last) return last;
  return rows[0]!.stage;
}

/** True when this job already has a completed checkpoint for the stage. */
export function shouldSkipStage(
  jobId: string,
  stage: string,
  db?: DatabaseSync
): boolean {
  const conn = resolveDb(db);
  ensureTables(conn);
  const id = jobId?.trim();
  const st = stage?.trim();
  if (!id || !st) return false;
  const row = conn
    .prepare(
      `SELECT 1 AS ok FROM job_checkpoints
       WHERE job_id = ? AND stage = ? AND status = 'completed'
       LIMIT 1`
    )
    .get(id, st) as { ok: number } | undefined;
  return !!row;
}

/** Mark a pipeline stage completed (idempotent via `${jobId}:${stage}:completed`). */
export function markStageCompleted(
  jobId: string,
  workflowId: string,
  stage: string,
  payload?: unknown,
  db?: DatabaseSync
): JobCheckpoint {
  const key = `${jobId.trim()}:${stage.trim()}:completed`;
  return saveCheckpoint({
    jobId,
    workflowId,
    stage,
    status: "completed",
    idempotencyKey: key,
    payload,
    db,
  });
}

/**
 * Claim a stage for work under an idempotency key.
 * First caller gets `{ claimed: true }`; duplicates get `{ claimed: false, existing }`.
 */
export function claimStage(
  jobId: string,
  workflowId: string,
  stage: string,
  idempotencyKey: string,
  db?: DatabaseSync
): { claimed: boolean; existing?: JobCheckpoint } {
  const conn = resolveDb(db);
  ensureTables(conn);

  const key = idempotencyKey?.trim();
  if (!key) throw new Error("idempotencyKey is required");

  const existing = getCheckpoint(key, conn);
  if (existing) {
    return { claimed: false, existing };
  }

  // Also refuse when stage already completed for this job (resume skip path).
  if (shouldSkipStage(jobId, stage, conn)) {
    const completed = listCheckpointsForJob(jobId, conn).find(
      (c) => c.stage === stage.trim() && c.status === "completed"
    );
    return { claimed: false, existing: completed };
  }

  const ts = nowIso();
  const id = randomUUID();
  try {
    conn
      .prepare(
        `INSERT INTO job_checkpoints
          (id, job_id, workflow_id, stage, status, idempotency_key, payload_json, attempts, updated_at, created_at)
         VALUES (?, ?, ?, ?, 'running', ?, NULL, 1, ?, ?)`
      )
      .run(id, jobId.trim(), workflowId ?? null, stage.trim(), key, ts, ts);
  } catch {
    const raced = getCheckpoint(key, conn);
    if (raced) return { claimed: false, existing: raced };
    throw new Error(`failed to claim stage for key ${key}`);
  }

  const created = getCheckpoint(key, conn);
  if (!created) throw new Error("claim insert failed");
  return { claimed: true, existing: created };
}
