/**
 * Additive SQLite migration for knowledge graph tables.
 */
import type { DatabaseSync } from "node:sqlite";

export const KG_MIGRATION_ID = "2026-12-08-knowledge-graph-m303";

export function ensureKnowledgeGraphSchema(db: DatabaseSync): void {
  db.exec(`CREATE TABLE IF NOT EXISTS schema_migrations (
    id TEXT PRIMARY KEY,
    applied_at TEXT DEFAULT CURRENT_TIMESTAMP
  )`);

  db.exec(`
    CREATE TABLE IF NOT EXISTS kg_nodes (
      id TEXT PRIMARY KEY,
      node_type TEXT NOT NULL,
      canonical_name TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      language TEXT NOT NULL DEFAULT 'en',
      status TEXT NOT NULL DEFAULT 'active',
      taxonomy_path TEXT,
      workspace_id TEXT,
      version INTEGER NOT NULL DEFAULT 1,
      schema_version TEXT NOT NULL DEFAULT '1.0',
      payload_json TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_kg_nodes_canonical ON kg_nodes(canonical_name);
    CREATE INDEX IF NOT EXISTS idx_kg_nodes_type ON kg_nodes(node_type);
    CREATE INDEX IF NOT EXISTS idx_kg_nodes_workspace ON kg_nodes(workspace_id);

    CREATE TABLE IF NOT EXISTS kg_aliases (
      alias_norm TEXT NOT NULL,
      node_id TEXT NOT NULL,
      alias_raw TEXT NOT NULL,
      PRIMARY KEY (alias_norm, node_id),
      FOREIGN KEY (node_id) REFERENCES kg_nodes(id) ON DELETE CASCADE
    );
    CREATE INDEX IF NOT EXISTS idx_kg_aliases_norm ON kg_aliases(alias_norm);

    CREATE TABLE IF NOT EXISTS kg_edges (
      id TEXT PRIMARY KEY,
      source_node_id TEXT NOT NULL,
      target_node_id TEXT NOT NULL,
      relationship_type TEXT NOT NULL,
      verification_status TEXT NOT NULL,
      lifecycle TEXT NOT NULL DEFAULT 'ACTIVE',
      domain TEXT,
      link_kind TEXT,
      version INTEGER NOT NULL DEFAULT 1,
      payload_json TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (source_node_id) REFERENCES kg_nodes(id),
      FOREIGN KEY (target_node_id) REFERENCES kg_nodes(id)
    );
    CREATE INDEX IF NOT EXISTS idx_kg_edges_source ON kg_edges(source_node_id);
    CREATE INDEX IF NOT EXISTS idx_kg_edges_target ON kg_edges(target_node_id);
    CREATE INDEX IF NOT EXISTS idx_kg_edges_type ON kg_edges(relationship_type);
    CREATE INDEX IF NOT EXISTS idx_kg_edges_status ON kg_edges(verification_status);
    CREATE UNIQUE INDEX IF NOT EXISTS idx_kg_edges_dedupe
      ON kg_edges(source_node_id, target_node_id, relationship_type)
      WHERE lifecycle IN ('ACTIVE','PROPOSED');

    CREATE TABLE IF NOT EXISTS kg_edge_evidence (
      evidence_id TEXT PRIMARY KEY,
      edge_id TEXT NOT NULL,
      claim_id TEXT,
      source_id TEXT,
      research_job_id TEXT,
      verification_status TEXT NOT NULL,
      independent_group TEXT,
      payload_json TEXT NOT NULL,
      FOREIGN KEY (edge_id) REFERENCES kg_edges(id) ON DELETE CASCADE
    );
    CREATE INDEX IF NOT EXISTS idx_kg_edge_evidence_edge ON kg_edge_evidence(edge_id);
  `);

  try {
    db.prepare("INSERT OR IGNORE INTO schema_migrations (id) VALUES (?)").run(KG_MIGRATION_ID);
  } catch {
    /* ignore */
  }
}
