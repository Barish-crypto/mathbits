import os from "node:os";
import type { DatabaseSync } from "node:sqlite";
import { getDb } from "../db/index.js";

export type WorkerHeartbeatStatus = "alive" | "stopping" | "dead";

export interface WorkerHeartbeatRow {
  worker_id: string;
  hostname: string;
  pid: number;
  status: WorkerHeartbeatStatus;
  last_seen_at: string;
  meta_json: string | null;
  started_at: string;
}

export interface StartHeartbeatOpts {
  workerId?: string;
  intervalMs?: number;
  /** Injected DB for tests; defaults to getDb(). */
  db?: DatabaseSync;
}

export interface HeartbeatHandle {
  workerId: string;
  stop(): void;
}

const MIGRATION_ID = "2026-12-07-m18-worker-heartbeats";
const DEFAULT_INTERVAL_MS = 5000;

let activeHandle: HeartbeatHandle | null = null;
let activeDb: DatabaseSync | null = null;
let activeTimer: ReturnType<typeof setInterval> | null = null;

function nowIso(): string {
  return new Date().toISOString();
}

function isStatus(value: string): value is WorkerHeartbeatStatus {
  return value === "alive" || value === "stopping" || value === "dead";
}

function mapRow(row: {
  worker_id: string;
  hostname: string;
  pid: number;
  status: string;
  last_seen_at: string;
  meta_json: string | null;
  started_at: string;
}): WorkerHeartbeatRow {
  if (!isStatus(row.status)) {
    throw new Error(`Unknown worker heartbeat status: ${row.status}`);
  }
  return {
    worker_id: row.worker_id,
    hostname: row.hostname,
    pid: row.pid,
    status: row.status,
    last_seen_at: row.last_seen_at,
    meta_json: row.meta_json,
    started_at: row.started_at,
  };
}

export function defaultWorkerId(hostname = os.hostname(), pid = process.pid): string {
  return `api-${hostname}-${pid}`;
}

/**
 * Creates worker_heartbeats + records schema_migrations ledger id.
 * Heartbeat-only — does not start a second produce scheduler.
 */
export function ensureTables(db: DatabaseSync): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS worker_heartbeats (
      worker_id TEXT PRIMARY KEY,
      hostname TEXT NOT NULL,
      pid INTEGER NOT NULL,
      status TEXT NOT NULL,
      last_seen_at TEXT NOT NULL,
      meta_json TEXT,
      started_at TEXT NOT NULL
    )
  `);
  db.exec(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      id TEXT PRIMARY KEY,
      applied_at TEXT DEFAULT CURRENT_TIMESTAMP
    )
  `);
  db.prepare("INSERT OR IGNORE INTO schema_migrations (id) VALUES (?)").run(MIGRATION_ID);
}

function resolveDb(db?: DatabaseSync): DatabaseSync {
  if (db) return db;
  if (activeDb) return activeDb;
  return getDb(process.env.DATABASE_PATH || "./data/reel_factory.db");
}

function upsertAlive(
  db: DatabaseSync,
  workerId: string,
  meta?: Record<string, unknown>,
  preserveStartedAt = false
): void {
  ensureTables(db);
  const hostname = os.hostname();
  const pid = process.pid;
  const seen = nowIso();
  const metaJson = meta === undefined ? null : JSON.stringify(meta);

  const existing = db
    .prepare(`SELECT started_at FROM worker_heartbeats WHERE worker_id = ?`)
    .get(workerId) as { started_at: string } | undefined;

  const startedAt =
    preserveStartedAt && existing?.started_at ? existing.started_at : existing?.started_at ?? seen;

  db.prepare(
    `INSERT INTO worker_heartbeats
       (worker_id, hostname, pid, status, last_seen_at, meta_json, started_at)
     VALUES (?, ?, ?, 'alive', ?, ?, ?)
     ON CONFLICT(worker_id) DO UPDATE SET
       hostname = excluded.hostname,
       pid = excluded.pid,
       status = 'alive',
       last_seen_at = excluded.last_seen_at,
       meta_json = COALESCE(excluded.meta_json, worker_heartbeats.meta_json),
       started_at = CASE
         WHEN ? THEN worker_heartbeats.started_at
         ELSE excluded.started_at
       END`
  ).run(workerId, hostname, pid, seen, metaJson, startedAt, preserveStartedAt ? 1 : 0);
}

/** Touch last_seen_at (and optional meta) for an existing or new worker row. */
export function beat(workerId: string, meta?: Record<string, unknown>, db?: DatabaseSync): void {
  if (!workerId?.trim()) {
    throw new Error("workerId is required");
  }
  upsertAlive(resolveDb(db), workerId, meta, true);
}

export function listWorkers(db: DatabaseSync): WorkerHeartbeatRow[] {
  ensureTables(db);
  const rows = db
    .prepare(
      `SELECT worker_id, hostname, pid, status, last_seen_at, meta_json, started_at
       FROM worker_heartbeats
       ORDER BY last_seen_at DESC`
    )
    .all() as Array<{
    worker_id: string;
    hostname: string;
    pid: number;
    status: string;
    last_seen_at: string;
    meta_json: string | null;
    started_at: string;
  }>;
  return rows.map(mapRow);
}

/** Workers whose last_seen_at is older than maxAgeMs (any status except already dead). */
export function findStaleWorkers(db: DatabaseSync, maxAgeMs: number): WorkerHeartbeatRow[] {
  if (!Number.isFinite(maxAgeMs) || maxAgeMs < 0) {
    throw new Error("maxAgeMs must be a non-negative finite number");
  }
  ensureTables(db);
  const cutoff = new Date(Date.now() - maxAgeMs).toISOString();
  const rows = db
    .prepare(
      `SELECT worker_id, hostname, pid, status, last_seen_at, meta_json, started_at
       FROM worker_heartbeats
       WHERE status != 'dead' AND last_seen_at < ?
       ORDER BY last_seen_at ASC`
    )
    .all(cutoff) as Array<{
    worker_id: string;
    hostname: string;
    pid: number;
    status: string;
    last_seen_at: string;
    meta_json: string | null;
    started_at: string;
  }>;
  return rows.map(mapRow);
}

export function markDead(db: DatabaseSync, workerId: string): void {
  if (!workerId?.trim()) {
    throw new Error("workerId is required");
  }
  ensureTables(db);
  db.prepare(
    `UPDATE worker_heartbeats
     SET status = 'dead', last_seen_at = ?
     WHERE worker_id = ?`
  ).run(nowIso(), workerId);
}

/**
 * Marks stale workers dead and returns the list that was recovered.
 * Heartbeat-only — does not start a second produce scheduler.
 */
export function recoverStaleWorkers(db: DatabaseSync, maxAgeMs: number): WorkerHeartbeatRow[] {
  const stale = findStaleWorkers(db, maxAgeMs);
  for (const row of stale) {
    markDead(db, row.worker_id);
  }
  return stale.map((row) => ({ ...row, status: "dead" as const }));
}

/**
 * Process-local singleton heartbeat for the API server.
 * Writes/updates the worker row and beats on an unref'd interval (default 5s).
 */
export function startHeartbeat(opts: StartHeartbeatOpts = {}): HeartbeatHandle {
  if (activeHandle) {
    return activeHandle;
  }

  const workerId = opts.workerId?.trim() || defaultWorkerId();
  const intervalMs =
    opts.intervalMs !== undefined && Number.isFinite(opts.intervalMs) && opts.intervalMs > 0
      ? opts.intervalMs
      : DEFAULT_INTERVAL_MS;
  const db = opts.db ?? getDb(process.env.DATABASE_PATH || "./data/reel_factory.db");

  upsertAlive(db, workerId);
  activeDb = db;

  activeTimer = setInterval(() => {
    try {
      beat(workerId, undefined, db);
    } catch {
      // Keep the interval alive; next tick may succeed.
    }
  }, intervalMs);
  if (typeof activeTimer.unref === "function") {
    activeTimer.unref();
  }

  const handle: HeartbeatHandle = {
    workerId,
    stop(): void {
      if (activeTimer) {
        clearInterval(activeTimer);
        activeTimer = null;
      }
      try {
        ensureTables(db);
        db.prepare(
          `UPDATE worker_heartbeats
           SET status = 'stopping', last_seen_at = ?
           WHERE worker_id = ? AND status = 'alive'`
        ).run(nowIso(), workerId);
      } catch {
        // ignore stop-time write failures
      }
      if (activeHandle === handle) {
        activeHandle = null;
        activeDb = null;
      }
    },
  };

  activeHandle = handle;
  return handle;
}

/** Test helper: clear process-local singleton without writing DB. */
export function resetHeartbeatSingletonForTests(): void {
  if (activeTimer) {
    clearInterval(activeTimer);
    activeTimer = null;
  }
  activeHandle = null;
  activeDb = null;
}
