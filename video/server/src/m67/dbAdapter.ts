/**
 * M6.7 — Additive SQLite Persistence Adapter.
 *
 * Adds `m67_*` tables only. Zero destructive migrations; preserves all M6.1–M6.6 tables.
 */
import type { DatabaseSync } from "node:sqlite";

const M67_MIGRATION_NAME = "2026-12-09-m67-universal-production-templates";

export function ensureM67Schema(db: DatabaseSync): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS m67_schema_migrations (
      name TEXT PRIMARY KEY,
      applied_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS m67_templates (
      template_id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      category TEXT NOT NULL,
      capability_status TEXT NOT NULL,
      latest_version TEXT NOT NULL,
      active_version TEXT,
      state TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_m67_templates_category ON m67_templates(category);
    CREATE INDEX IF NOT EXISTS idx_m67_templates_state ON m67_templates(state);

    CREATE TABLE IF NOT EXISTS m67_template_versions (
      template_id TEXT NOT NULL,
      version TEXT NOT NULL,
      state TEXT NOT NULL,
      capability_status TEXT NOT NULL,
      category TEXT NOT NULL,
      template_json TEXT NOT NULL,
      validation_json TEXT,
      m64_artifact_id TEXT,
      change_reason TEXT NOT NULL,
      actor TEXT NOT NULL,
      created_at TEXT NOT NULL,
      PRIMARY KEY (template_id, version)
    );
    CREATE INDEX IF NOT EXISTS idx_m67_tver_id ON m67_template_versions(template_id);

    CREATE TABLE IF NOT EXISTS m67_template_executions (
      execution_record_id TEXT PRIMARY KEY,
      template_id TEXT NOT NULL,
      template_version TEXT NOT NULL,
      job_id TEXT NOT NULL,
      workflow_execution_id TEXT,
      topic TEXT NOT NULL,
      domain_id TEXT,
      selection_explanation TEXT NOT NULL,
      adaptation_decisions_json TEXT NOT NULL,
      status TEXT NOT NULL,
      artifact_ids_json TEXT NOT NULL,
      mp4_path TEXT,
      mp4_sha256 TEXT,
      scientific_qc_verdict TEXT NOT NULL,
      technical_qc_verdict TEXT NOT NULL,
      human_review_status TEXT NOT NULL,
      render_duration_ms INTEGER,
      measured_cpu_ms INTEGER,
      measured_peak_ram_mb INTEGER,
      retry_count INTEGER NOT NULL DEFAULT 0,
      qc_failure_categories_json TEXT NOT NULL,
      scientific_failure_count INTEGER NOT NULL DEFAULT 0,
      integrity_failure_count INTEGER NOT NULL DEFAULT 0,
      executed_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_m67_exec_tpl ON m67_template_executions(template_id, template_version);
    CREATE INDEX IF NOT EXISTS idx_m67_exec_job ON m67_template_executions(job_id);

    CREATE TABLE IF NOT EXISTS m67_template_recommendations (
      recommendation_id TEXT PRIMARY KEY,
      affected_template_id TEXT NOT NULL,
      affected_version TEXT NOT NULL,
      recommendation_type TEXT NOT NULL,
      summary TEXT NOT NULL,
      evidence_json TEXT NOT NULL,
      expected_benefit TEXT NOT NULL,
      potential_risk TEXT NOT NULL,
      validation_requirement TEXT NOT NULL,
      status TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_m67_rec_tpl ON m67_template_recommendations(affected_template_id);
  `);

  db.prepare(`INSERT OR IGNORE INTO m67_schema_migrations (name, applied_at) VALUES (?, ?)`).run(
    M67_MIGRATION_NAME,
    new Date().toISOString()
  );
}

let m67SpSeq = 0;

export function runM67Tx<T>(db: DatabaseSync, fn: () => T): T {
  const sp = `m67_sp_${++m67SpSeq}`;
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
      // ignore rollback cleanup
    }
    throw err;
  }
}
