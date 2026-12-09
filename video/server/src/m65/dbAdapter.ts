/**
 * M6.5 — Additive SQLite Knowledge Traceability Schema & Transaction Adapter.
 *
 * Strictly additive (`m65_*` tables) inside the existing `DatabaseSync` DB so
 * M30.3 `kg_*`, M6.4 `m64_*`, and legacy tables remain 100% untouched.
 */
import type { DatabaseSync } from "node:sqlite";

const M65_MIGRATION_ID = "2026-12-09-m65-universal-knowledge-traceability";

export function ensureM65Schema(db: DatabaseSync): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS m65_entities (
      id TEXT PRIMARY KEY,
      entity_type TEXT NOT NULL,
      canonical_name TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      domain TEXT NOT NULL,
      version INTEGER NOT NULL DEFAULT 1,
      provenance TEXT NOT NULL,
      verification_status TEXT NOT NULL DEFAULT 'UNVERIFIED',
      metadata_json TEXT NOT NULL DEFAULT '{}',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_m65_entities_type ON m65_entities(entity_type);
    CREATE INDEX IF NOT EXISTS idx_m65_entities_domain ON m65_entities(domain);
    CREATE INDEX IF NOT EXISTS idx_m65_entities_name ON m65_entities(canonical_name);

    CREATE TABLE IF NOT EXISTS m65_relations (
      id TEXT PRIMARY KEY,
      source_entity_id TEXT NOT NULL,
      target_entity_id TEXT NOT NULL,
      relation_type TEXT NOT NULL,
      evidence_references_json TEXT NOT NULL DEFAULT '[]',
      evidence_strength REAL NOT NULL DEFAULT 0.0,
      verification_status TEXT NOT NULL DEFAULT 'UNVERIFIED',
      provenance TEXT NOT NULL,
      version INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_m65_relations_src ON m65_relations(source_entity_id);
    CREATE INDEX IF NOT EXISTS idx_m65_relations_tgt ON m65_relations(target_entity_id);
    CREATE INDEX IF NOT EXISTS idx_m65_relations_type ON m65_relations(relation_type);

    CREATE TABLE IF NOT EXISTS m65_sources (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      author_or_org TEXT,
      publication_date TEXT,
      location_ref TEXT NOT NULL,
      source_type TEXT NOT NULL,
      access_timestamp TEXT NOT NULL,
      relevant_location TEXT NOT NULL DEFAULT '',
      reliability_assessment TEXT NOT NULL DEFAULT 'UNASSESSED',
      content_hash TEXT,
      consulted INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS m65_evidence (
      id TEXT PRIMARY KEY,
      source_id TEXT NOT NULL,
      source_location TEXT NOT NULL,
      finding TEXT NOT NULL,
      evidence_type TEXT NOT NULL,
      supporting_claim_ids_json TEXT NOT NULL DEFAULT '[]',
      contradicting_claim_ids_json TEXT NOT NULL DEFAULT '[]',
      verification_status TEXT NOT NULL DEFAULT 'UNVERIFIED',
      version INTEGER NOT NULL DEFAULT 1,
      collected_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_m65_evidence_source ON m65_evidence(source_id);

    CREATE TABLE IF NOT EXISTS m65_claims (
      id TEXT PRIMARY KEY,
      claim_text TEXT NOT NULL,
      canonical_concept TEXT NOT NULL,
      claim_type TEXT NOT NULL,
      domain TEXT NOT NULL,
      critical INTEGER NOT NULL DEFAULT 1,
      source_references_json TEXT NOT NULL DEFAULT '[]',
      evidence_references_json TEXT NOT NULL DEFAULT '[]',
      verification_status TEXT NOT NULL DEFAULT 'UNVERIFIED',
      verification_method TEXT NOT NULL DEFAULT 'unverified',
      limitations_json TEXT NOT NULL DEFAULT '[]',
      contradictory_claim_ids_json TEXT NOT NULL DEFAULT '[]',
      version INTEGER NOT NULL DEFAULT 1,
      last_verified_at TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_m65_claims_domain ON m65_claims(domain);
    CREATE INDEX IF NOT EXISTS idx_m65_claims_concept ON m65_claims(canonical_concept);

    CREATE TABLE IF NOT EXISTS m65_trace_mappings (
      id TEXT PRIMARY KEY,
      source_entity_id TEXT NOT NULL,
      source_stage TEXT NOT NULL,
      target_entity_id TEXT NOT NULL,
      target_stage TEXT NOT NULL,
      mapping_type TEXT NOT NULL,
      supporting_evidence_ids_json TEXT NOT NULL DEFAULT '[]',
      verification_status TEXT NOT NULL DEFAULT 'UNVERIFIED',
      job_id TEXT NOT NULL,
      owner_id TEXT NOT NULL,
      workflow_execution_id TEXT,
      artifact_id TEXT,
      scene_id TEXT,
      time_start_sec REAL,
      time_end_sec REAL,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_m65_map_job ON m65_trace_mappings(job_id);
    CREATE INDEX IF NOT EXISTS idx_m65_map_src ON m65_trace_mappings(source_entity_id);
    CREATE INDEX IF NOT EXISTS idx_m65_map_tgt ON m65_trace_mappings(target_entity_id);
    CREATE INDEX IF NOT EXISTS idx_m65_map_art ON m65_trace_mappings(artifact_id);

    CREATE TABLE IF NOT EXISTS m65_script_segments (
      segment_id TEXT PRIMARY KEY,
      job_id TEXT NOT NULL,
      owner_id TEXT NOT NULL,
      order_index INTEGER NOT NULL,
      payload_json TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_m65_script_job ON m65_script_segments(job_id, order_index);

    CREATE TABLE IF NOT EXISTS m65_scene_traces (
      scene_id TEXT PRIMARY KEY,
      job_id TEXT NOT NULL,
      owner_id TEXT NOT NULL,
      payload_json TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_m65_scene_job ON m65_scene_traces(job_id);

    CREATE TABLE IF NOT EXISTS m65_visual_validations (
      validation_id TEXT PRIMARY KEY,
      job_id TEXT NOT NULL,
      scene_id TEXT,
      domain_id TEXT NOT NULL,
      concept_id TEXT NOT NULL,
      payload_json TEXT NOT NULL,
      validated_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_m65_vis_job ON m65_visual_validations(job_id);

    CREATE TABLE IF NOT EXISTS m65_timeline_intervals (
      interval_id TEXT PRIMARY KEY,
      job_id TEXT NOT NULL,
      video_artifact_id TEXT NOT NULL,
      payload_json TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_m65_tl_job ON m65_timeline_intervals(job_id);

    CREATE TABLE IF NOT EXISTS m65_knowledge_versions (
      version_record_id TEXT PRIMARY KEY,
      record_kind TEXT NOT NULL,
      target_id TEXT NOT NULL,
      previous_version INTEGER,
      new_version INTEGER NOT NULL,
      reason TEXT NOT NULL,
      supporting_evidence_ids_json TEXT NOT NULL DEFAULT '[]',
      actor TEXT NOT NULL,
      affected_artifact_ids_json TEXT NOT NULL DEFAULT '[]',
      snapshot_json TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_m65_ver_target ON m65_knowledge_versions(record_kind, target_id, new_version);

    CREATE TABLE IF NOT EXISTS m65_video_knowledge_snapshots (
      snapshot_id TEXT PRIMARY KEY,
      job_id TEXT NOT NULL,
      video_artifact_id TEXT,
      video_sha256 TEXT,
      topic TEXT NOT NULL,
      domain TEXT NOT NULL,
      captured_at TEXT NOT NULL,
      payload_json TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_m65_snap_job ON m65_video_knowledge_snapshots(job_id);
  `);

  try {
    db.exec(`CREATE TABLE IF NOT EXISTS schema_migrations (id TEXT PRIMARY KEY, applied_at TEXT DEFAULT CURRENT_TIMESTAMP)`);
    db.prepare("INSERT OR IGNORE INTO schema_migrations (id) VALUES (?)").run(M65_MIGRATION_ID);
  } catch {
    // ignore
  }
}

const m65TxDepth = new WeakMap<DatabaseSync, number>();

export function runM65Tx<T>(db: DatabaseSync, fn: () => T): T {
  const depth = m65TxDepth.get(db) ?? 0;
  m65TxDepth.set(db, depth + 1);
  const sp = `sp_m65_${depth}`;
  if (depth === 0) db.exec("BEGIN IMMEDIATE");
  else db.exec(`SAVEPOINT ${sp}`);
  try {
    const out = fn();
    if (depth === 0) db.exec("COMMIT");
    else db.exec(`RELEASE SAVEPOINT ${sp}`);
    return out;
  } catch (err) {
    try {
      if (depth === 0) db.exec("ROLLBACK");
      else {
        db.exec(`ROLLBACK TO SAVEPOINT ${sp}`);
        db.exec(`RELEASE SAVEPOINT ${sp}`);
      }
    } catch {
      // ignore
    }
    throw err;
  } finally {
    const next = Math.max(0, (m65TxDepth.get(db) ?? 1) - 1);
    if (next === 0) m65TxDepth.delete(db);
    else m65TxDepth.set(db, next);
  }
}
