/**
 * M6.4 — Additive SQLite Metadata Adapter (Phases C, E, F, H, I, K).
 *
 * Uses existing `node:sqlite` (`DatabaseSync`) conventions with WAL + foreign keys.
 * All tables are strictly additive (`m64_*`) so existing `reel_factory.db` schemas
 * and tests remain 100% untouched.
 */
import type { DatabaseSync } from "node:sqlite";

const M64_MIGRATION_ID = "2026-12-09-m64-universal-artifact-registry";

export function ensureM64Schema(db: DatabaseSync): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS m64_artifact_blobs (
      content_hash TEXT PRIMARY KEY,
      adapter TEXT NOT NULL,
      relative_key TEXT NOT NULL,
      absolute_path TEXT NOT NULL,
      size_bytes INTEGER NOT NULL,
      mime_type TEXT NOT NULL,
      ref_count INTEGER NOT NULL DEFAULT 0,
      external_protected INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      last_referenced_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS m64_artifacts (
      id TEXT PRIMARY KEY,
      type TEXT NOT NULL,
      name TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      logical_key TEXT NOT NULL,
      job_id TEXT NOT NULL,
      owner_id TEXT NOT NULL,
      tenant_id TEXT NOT NULL DEFAULT 'default',
      workflow_execution_id TEXT,
      workflow_node_id TEXT,
      producer TEXT NOT NULL,
      producer_version TEXT NOT NULL DEFAULT '1.0.0',
      version INTEGER NOT NULL,
      parent_version INTEGER,
      parent_artifact_ids_json TEXT NOT NULL DEFAULT '[]',
      dependency_artifact_ids_json TEXT NOT NULL DEFAULT '[]',
      storage_adapter TEXT NOT NULL,
      storage_relative_key TEXT NOT NULL,
      storage_absolute_path TEXT NOT NULL,
      storage_external_protected INTEGER NOT NULL DEFAULT 0,
      storage_class TEXT NOT NULL DEFAULT 'production',
      content_hash TEXT NOT NULL,
      hash_algorithm TEXT NOT NULL DEFAULT 'sha256',
      size_bytes INTEGER NOT NULL,
      mime_type TEXT NOT NULL,
      detected_mime_type TEXT NOT NULL,
      media_metadata_json TEXT,
      registration_status TEXT NOT NULL DEFAULT 'REGISTERED',
      physical_presence TEXT NOT NULL DEFAULT 'PRESENT',
      integrity_status TEXT NOT NULL DEFAULT 'UNVERIFIED',
      integrity_verified_at TEXT,
      validation_status TEXT NOT NULL DEFAULT 'UNVALIDATED',
      approval_status TEXT NOT NULL DEFAULT 'NOT_APPROVED',
      lifecycle_status TEXT NOT NULL DEFAULT 'REGISTERED',
      deduplicated_from_blob INTEGER NOT NULL DEFAULT 0,
      metadata_json TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      UNIQUE(job_id, logical_key, version)
    );

    CREATE INDEX IF NOT EXISTS idx_m64_artifacts_job ON m64_artifacts(job_id);
    CREATE INDEX IF NOT EXISTS idx_m64_artifacts_owner ON m64_artifacts(owner_id);
    CREATE INDEX IF NOT EXISTS idx_m64_artifacts_type ON m64_artifacts(type);
    CREATE INDEX IF NOT EXISTS idx_m64_artifacts_hash ON m64_artifacts(content_hash);
    CREATE INDEX IF NOT EXISTS idx_m64_artifacts_key ON m64_artifacts(job_id, logical_key, version DESC);
    CREATE INDEX IF NOT EXISTS idx_m64_artifacts_lifecycle ON m64_artifacts(lifecycle_status);

    CREATE TABLE IF NOT EXISTS m64_artifact_versions (
      version_id TEXT PRIMARY KEY,
      artifact_id TEXT NOT NULL,
      logical_key TEXT NOT NULL,
      job_id TEXT NOT NULL,
      version INTEGER NOT NULL,
      content_hash TEXT NOT NULL,
      size_bytes INTEGER NOT NULL,
      parent_version INTEGER,
      producer TEXT NOT NULL,
      producer_version TEXT NOT NULL,
      config_hash TEXT,
      change_description TEXT NOT NULL DEFAULT '',
      validation_status TEXT NOT NULL,
      integrity_status TEXT NOT NULL,
      created_at TEXT NOT NULL,
      UNIQUE(job_id, logical_key, version)
    );
    CREATE INDEX IF NOT EXISTS idx_m64_versions_key ON m64_artifact_versions(job_id, logical_key, version DESC);

    CREATE TABLE IF NOT EXISTS m64_artifact_dependencies (
      edge_id TEXT PRIMARY KEY,
      source_artifact_id TEXT NOT NULL,
      target_artifact_id TEXT NOT NULL,
      source_version INTEGER NOT NULL,
      target_version INTEGER NOT NULL,
      relationship_type TEXT NOT NULL,
      created_at TEXT NOT NULL,
      UNIQUE(source_artifact_id, target_artifact_id, relationship_type)
    );
    CREATE INDEX IF NOT EXISTS idx_m64_deps_source ON m64_artifact_dependencies(source_artifact_id);
    CREATE INDEX IF NOT EXISTS idx_m64_deps_target ON m64_artifact_dependencies(target_artifact_id);

    CREATE TABLE IF NOT EXISTS m64_artifact_cache (
      cache_key TEXT PRIMARY KEY,
      artifact_id TEXT NOT NULL,
      config_hash TEXT NOT NULL,
      input_hashes_json TEXT NOT NULL,
      producer TEXT NOT NULL,
      producer_version TEXT NOT NULL,
      size_bytes INTEGER NOT NULL,
      valid INTEGER NOT NULL DEFAULT 1,
      hit_count INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      last_hit_at TEXT
    );

    CREATE TABLE IF NOT EXISTS m64_artifact_audit (
      event_id TEXT PRIMARY KEY,
      artifact_id TEXT NOT NULL,
      job_id TEXT NOT NULL,
      actor TEXT NOT NULL,
      action TEXT NOT NULL,
      details_json TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_m64_audit_artifact ON m64_artifact_audit(artifact_id, created_at DESC);
  `);

  try {
    db.exec(`CREATE TABLE IF NOT EXISTS schema_migrations (id TEXT PRIMARY KEY, applied_at TEXT DEFAULT CURRENT_TIMESTAMP)`);
    db.prepare("INSERT OR IGNORE INTO schema_migrations (id) VALUES (?)").run(M64_MIGRATION_ID);
  } catch {
    // ignore on restricted DBs
  }
}

const txDepth = new WeakMap<DatabaseSync, number>();

export function runInTransaction<T>(db: DatabaseSync, fn: () => T): T {
  const depth = txDepth.get(db) ?? 0;
  txDepth.set(db, depth + 1);
  const savepoint = `sp_m64_${depth}`;
  if (depth === 0) {
    db.exec("BEGIN IMMEDIATE");
  } else {
    db.exec(`SAVEPOINT ${savepoint}`);
  }
  try {
    const res = fn();
    if (depth === 0) {
      db.exec("COMMIT");
    } else {
      db.exec(`RELEASE SAVEPOINT ${savepoint}`);
    }
    return res;
  } catch (err) {
    try {
      if (depth === 0) {
        db.exec("ROLLBACK");
      } else {
        db.exec(`ROLLBACK TO SAVEPOINT ${savepoint}`);
        db.exec(`RELEASE SAVEPOINT ${savepoint}`);
      }
    } catch {
      // ignore rollback failure
    }
    throw err;
  } finally {
    const next = Math.max(0, (txDepth.get(db) ?? 1) - 1);
    if (next === 0) txDepth.delete(db);
    else txDepth.set(db, next);
  }
}
