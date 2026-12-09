/**
 * M6.6 — Additive SQLite Persistence Adapter.
 *
 * Adds `m66_*` tables only. Zero destructive migrations; zero modifications to
 * existing M6.1, M6.2, M6.4, or M6.5 tables.
 */
import type { DatabaseSync } from "node:sqlite";

const M66_MIGRATION_NAME = "2026-12-09-m66-multi-job-autonomous-execution";

export function ensureM66Schema(db: DatabaseSync): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS m66_schema_migrations (
      name TEXT PRIMARY KEY,
      applied_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS m66_sessions (
      session_id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      tenant_id TEXT NOT NULL,
      owner_id TEXT NOT NULL,
      session_policy_json TEXT NOT NULL,
      session_status TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS m66_batches (
      batch_id TEXT PRIMARY KEY,
      session_id TEXT NOT NULL,
      name TEXT NOT NULL,
      tenant_id TEXT NOT NULL,
      owner_id TEXT NOT NULL,
      scheduling_policy TEXT NOT NULL,
      concurrency_limit INTEGER NOT NULL,
      failure_policy TEXT NOT NULL,
      batch_status TEXT NOT NULL,
      total_requested INTEGER NOT NULL,
      accepted_count INTEGER NOT NULL,
      deduplicated_count INTEGER NOT NULL,
      rejected_count INTEGER NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS m66_batch_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      batch_id TEXT NOT NULL,
      item_index INTEGER NOT NULL,
      topic TEXT NOT NULL,
      status TEXT NOT NULL,
      job_id TEXT,
      idempotency_key TEXT,
      reason TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_m66_batch_items_batch ON m66_batch_items(batch_id);

    CREATE TABLE IF NOT EXISTS m66_job_contexts (
      job_id TEXT PRIMARY KEY,
      session_id TEXT,
      batch_id TEXT,
      tenant_id TEXT NOT NULL,
      owner_id TEXT NOT NULL,
      topic TEXT NOT NULL,
      workflow_template_id TEXT NOT NULL,
      workflow_execution_id TEXT,
      priority TEXT NOT NULL,
      deadline_at TEXT,
      execution_state TEXT NOT NULL,
      resource_budget_json TEXT NOT NULL,
      artifact_namespace TEXT NOT NULL,
      execution_policy_json TEXT NOT NULL,
      idempotency_key TEXT,
      current_attempt INTEGER NOT NULL DEFAULT 0,
      retry_count INTEGER NOT NULL DEFAULT 0,
      queue_wait_ms INTEGER NOT NULL DEFAULT 0,
      execution_duration_ms INTEGER NOT NULL DEFAULT 0,
      last_error TEXT,
      last_failure_category TEXT,
      created_at TEXT NOT NULL,
      scheduled_at TEXT,
      dispatched_at TEXT,
      started_at TEXT,
      completed_at TEXT,
      updated_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_m66_jobs_state ON m66_job_contexts(execution_state);
    CREATE INDEX IF NOT EXISTS idx_m66_jobs_session ON m66_job_contexts(session_id);
    CREATE INDEX IF NOT EXISTS idx_m66_jobs_batch ON m66_job_contexts(batch_id);
    CREATE INDEX IF NOT EXISTS idx_m66_jobs_owner ON m66_job_contexts(owner_id);

    CREATE TABLE IF NOT EXISTS m66_idempotency_keys (
      idempotency_key TEXT PRIMARY KEY,
      job_id TEXT NOT NULL,
      owner_id TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS m66_dispatch_leases (
      job_id TEXT PRIMARY KEY,
      lease_id TEXT NOT NULL UNIQUE,
      attempt_number INTEGER NOT NULL,
      dispatcher_id TEXT NOT NULL,
      acquired_at TEXT NOT NULL,
      heartbeat_at TEXT NOT NULL,
      expires_at TEXT NOT NULL,
      released_at TEXT
    );

    CREATE TABLE IF NOT EXISTS m66_resource_allocations (
      allocation_id TEXT PRIMARY KEY,
      job_id TEXT NOT NULL,
      owner_id TEXT NOT NULL,
      worker_category TEXT NOT NULL,
      units INTEGER NOT NULL,
      estimated_cpu_units INTEGER NOT NULL,
      estimated_ram_mb INTEGER NOT NULL,
      estimated_vram_mb INTEGER NOT NULL,
      measured_cpu_ms INTEGER,
      measured_peak_ram_mb INTEGER,
      scheduler_lease_id TEXT,
      status TEXT NOT NULL,
      created_at TEXT NOT NULL,
      released_at TEXT
    );
    CREATE INDEX IF NOT EXISTS idx_m66_alloc_job ON m66_resource_allocations(job_id);
    CREATE INDEX IF NOT EXISTS idx_m66_alloc_cat_status ON m66_resource_allocations(worker_category, status);

    CREATE TABLE IF NOT EXISTS m66_scheduler_decisions (
      decision_id TEXT PRIMARY KEY,
      job_id TEXT NOT NULL,
      policy TEXT NOT NULL,
      outcome TEXT NOT NULL,
      effective_score REAL NOT NULL,
      base_priority_weight REAL NOT NULL,
      aging_boost REAL NOT NULL,
      fairness_penalty REAL NOT NULL,
      queue_wait_ms INTEGER NOT NULL,
      explanation TEXT NOT NULL,
      decided_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_m66_sched_job ON m66_scheduler_decisions(job_id);

    CREATE TABLE IF NOT EXISTS m66_node_attempts (
      attempt_id TEXT PRIMARY KEY,
      job_id TEXT NOT NULL,
      workflow_execution_id TEXT,
      node_id TEXT NOT NULL,
      attempt_number INTEGER NOT NULL,
      status TEXT NOT NULL,
      worker_id TEXT NOT NULL,
      result_hash TEXT,
      error_category TEXT,
      error_message TEXT,
      started_at TEXT NOT NULL,
      ended_at TEXT
    );
    CREATE INDEX IF NOT EXISTS idx_m66_node_attempts_job ON m66_node_attempts(job_id, node_id, attempt_number);

    CREATE TABLE IF NOT EXISTS m66_execution_events (
      event_id TEXT PRIMARY KEY,
      job_id TEXT NOT NULL,
      session_id TEXT,
      batch_id TEXT,
      event_type TEXT NOT NULL,
      category TEXT,
      message TEXT NOT NULL,
      attempt_number INTEGER NOT NULL DEFAULT 0,
      payload_json TEXT NOT NULL,
      recorded_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_m66_events_job ON m66_execution_events(job_id);
    CREATE INDEX IF NOT EXISTS idx_m66_events_type ON m66_execution_events(event_type);
  `);

  db.prepare(
    `INSERT OR IGNORE INTO m66_schema_migrations (name, applied_at) VALUES (?, ?)`
  ).run(M66_MIGRATION_NAME, new Date().toISOString());
}

let spSeq = 0;

/** SAVEPOINT-safe nested transaction wrapper for Node SQLite (`DatabaseSync`). */
export function runM66Tx<T>(db: DatabaseSync, fn: () => T): T {
  const sp = `m66_sp_${++spSeq}`;
  db.exec(`SAVEPOINT ${sp}`);
  try {
    const out = fn();
    db.exec(`RELEASE SAVEPOINT ${sp}`);
    return out;
  } catch (err) {
    try {
      db.exec(`ROLLBACK TO SAVEPOINT ${sp}`);
      db.exec(`RELEASE SAVEPOINT ${sp}`);
    } catch {
      // ignore nested rollback cleanup error
    }
    throw err;
  }
}
