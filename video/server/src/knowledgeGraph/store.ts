/**
 * Knowledge graph persistence (SQLite adjacency).
 */
import { randomUUID } from "node:crypto";
import { getDb } from "../db/index.js";
import { ensureKnowledgeGraphSchema } from "./migrate.js";
import { assertValidRelationType, isAcyclicRelation } from "./relationRegistry.js";
import type {
  KgEdge,
  KgEdgeEvidence,
  KgEdgeLifecycle,
  KgNode,
  KgRelationshipType,
} from "./types.js";
import { KG_SCHEMA_VERSION } from "./types.js";
import type { ClaimVerificationStatus } from "../research/types.js";

export function normalizeAlias(s: string): string {
  return s
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9\u00c0-\u024f]+/gi, " ")
    .trim()
    .replace(/\s+/g, " ");
}

function db() {
  const database = getDb();
  ensureKnowledgeGraphSchema(database);
  return database;
}

function rowToNode(row: Record<string, unknown>): KgNode {
  const payload = JSON.parse(String(row.payload_json || "{}")) as KgNode;
  return {
    ...payload,
    id: String(row.id),
    nodeType: row.node_type as KgNode["nodeType"],
    canonicalName: String(row.canonical_name),
    description: String(row.description || ""),
    language: String(row.language || "en"),
    status: (row.status as KgNode["status"]) || "active",
    taxonomyPath: row.taxonomy_path != null ? String(row.taxonomy_path) : undefined,
    workspaceId: row.workspace_id != null ? String(row.workspace_id) : undefined,
    version: Number(row.version) || 1,
    schemaVersion: KG_SCHEMA_VERSION,
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

function rowToEdge(row: Record<string, unknown>, evidence: KgEdgeEvidence[]): KgEdge {
  const payload = JSON.parse(String(row.payload_json || "{}")) as KgEdge;
  return {
    ...payload,
    id: String(row.id),
    sourceNodeId: String(row.source_node_id),
    targetNodeId: String(row.target_node_id),
    relationshipType: row.relationship_type as KgRelationshipType,
    verificationStatus: row.verification_status as ClaimVerificationStatus,
    lifecycle: row.lifecycle as KgEdgeLifecycle,
    domain: row.domain != null ? String(row.domain) : undefined,
    linkKind: row.link_kind != null ? (row.link_kind as KgEdge["linkKind"]) : undefined,
    version: Number(row.version) || 1,
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
    evidenceRefs: evidence,
    directed: true,
  };
}

function loadEvidence(edgeId: string): KgEdgeEvidence[] {
  const rows = db()
    .prepare("SELECT * FROM kg_edge_evidence WHERE edge_id = ?")
    .all(edgeId) as Array<Record<string, unknown>>;
  return rows.map((r) => {
    const payload = JSON.parse(String(r.payload_json || "{}")) as KgEdgeEvidence;
    return {
      ...payload,
      evidenceId: String(r.evidence_id),
      edgeId: String(r.edge_id),
      claimId: r.claim_id != null ? String(r.claim_id) : undefined,
      sourceId: r.source_id != null ? String(r.source_id) : undefined,
      researchJobId: r.research_job_id != null ? String(r.research_job_id) : undefined,
      verificationStatus: r.verification_status as ClaimVerificationStatus,
      independentGroup: r.independent_group != null ? String(r.independent_group) : undefined,
    };
  });
}

export function upsertNode(input: Omit<KgNode, "version" | "schemaVersion" | "createdAt" | "updatedAt"> & {
  version?: number;
  createdAt?: string;
  updatedAt?: string;
}): KgNode {
  const now = new Date().toISOString();
  const existing = getNode(input.id);
  const node: KgNode = {
    ...input,
    aliases: [...new Set(input.aliases.map((a) => a.trim()).filter(Boolean))],
    domainIds: input.domainIds || [],
    definitions: input.definitions || [],
    attributes: input.attributes || {},
    tags: input.tags || [],
    sourceReferences: input.sourceReferences || [],
    version: existing ? existing.version + 1 : 1,
    schemaVersion: KG_SCHEMA_VERSION,
    createdAt: existing?.createdAt || input.createdAt || now,
    updatedAt: now,
  };
  const payload = JSON.stringify(node);
  db()
    .prepare(
      `INSERT INTO kg_nodes (
        id, node_type, canonical_name, description, language, status, taxonomy_path,
        workspace_id, version, schema_version, payload_json, created_at, updated_at
      ) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)
      ON CONFLICT(id) DO UPDATE SET
        node_type=excluded.node_type,
        canonical_name=excluded.canonical_name,
        description=excluded.description,
        language=excluded.language,
        status=excluded.status,
        taxonomy_path=excluded.taxonomy_path,
        workspace_id=excluded.workspace_id,
        version=excluded.version,
        payload_json=excluded.payload_json,
        updated_at=excluded.updated_at`
    )
    .run(
      node.id,
      node.nodeType,
      node.canonicalName,
      node.description,
      node.language,
      node.status,
      node.taxonomyPath ?? null,
      node.workspaceId ?? null,
      node.version,
      node.schemaVersion,
      payload,
      node.createdAt,
      node.updatedAt
    );

  db().prepare("DELETE FROM kg_aliases WHERE node_id = ?").run(node.id);
  const aliasInsert = db().prepare(
    "INSERT OR IGNORE INTO kg_aliases (alias_norm, node_id, alias_raw) VALUES (?,?,?)"
  );
  const names = [node.canonicalName, ...node.aliases];
  for (const raw of names) {
    const norm = normalizeAlias(raw);
    if (norm) aliasInsert.run(norm, node.id, raw);
  }
  return node;
}

export function getNode(id: string): KgNode | null {
  const row = db().prepare("SELECT * FROM kg_nodes WHERE id = ?").get(id) as
    | Record<string, unknown>
    | undefined;
  return row ? rowToNode(row) : null;
}

export function listNodes(opts?: {
  domainId?: string;
  nodeType?: string;
  limit?: number;
  offset?: number;
}): KgNode[] {
  const limit = Math.min(Math.max(opts?.limit ?? 50, 1), 200);
  const offset = Math.max(opts?.offset ?? 0, 0);
  let sql = "SELECT * FROM kg_nodes WHERE status != 'archived'";
  const params: Array<string | number> = [];
  if (opts?.nodeType) {
    sql += " AND node_type = ?";
    params.push(opts.nodeType);
  }
  sql += " ORDER BY canonical_name LIMIT ? OFFSET ?";
  params.push(limit, offset);
  const rows = db().prepare(sql).all(...params) as Array<Record<string, unknown>>;
  let nodes = rows.map(rowToNode);
  if (opts?.domainId) {
    nodes = nodes.filter((n) => n.domainIds.includes(opts.domainId!));
  }
  return nodes;
}

export function archiveNode(id: string): boolean {
  const n = getNode(id);
  if (!n) return false;
  upsertNode({ ...n, status: "archived" });
  return true;
}

function wouldCreateCycle(sourceId: string, targetId: string, type: KgRelationshipType): boolean {
  if (!isAcyclicRelation(type)) return false;
  // If target can already reach source via same type, adding source→target cycles.
  const visited = new Set<string>();
  const stack = [targetId];
  while (stack.length) {
    const cur = stack.pop()!;
    if (cur === sourceId) return true;
    if (visited.has(cur)) continue;
    visited.add(cur);
    const rows = db()
      .prepare(
        `SELECT target_node_id AS id FROM kg_edges
         WHERE source_node_id = ? AND relationship_type = ? AND lifecycle = 'ACTIVE'`
      )
      .all(cur, type) as Array<{ id: string }>;
    for (const r of rows) stack.push(r.id);
  }
  return false;
}

export function upsertEdge(
  input: Omit<KgEdge, "version" | "createdAt" | "updatedAt" | "directed"> & {
    version?: number;
    createdAt?: string;
    allowVerifiedWrite?: boolean;
  }
): KgEdge {
  assertValidRelationType(input.relationshipType);
  if (!getNode(input.sourceNodeId) || !getNode(input.targetNodeId)) {
    throw new Error("edge endpoints must exist");
  }
  if (input.sourceNodeId === input.targetNodeId) {
    throw new Error("self-loop edges are not allowed");
  }
  if (wouldCreateCycle(input.sourceNodeId, input.targetNodeId, input.relationshipType)) {
    throw new Error(`acyclic violation for ${input.relationshipType}`);
  }
  if (input.verificationStatus === "VERIFIED" && !input.allowVerifiedWrite) {
    throw new Error("VERIFIED edges require allowVerifiedWrite (review privilege)");
  }
  if (
    input.verificationStatus === "VERIFIED" &&
    (!input.evidenceRefs || input.evidenceRefs.length === 0)
  ) {
    throw new Error("VERIFIED requires at least one evidence ref");
  }

  const now = new Date().toISOString();
  const existing = getEdge(input.id);
  const edge: KgEdge = {
    ...input,
    directed: true,
    conditions: input.conditions || [],
    assumptions: input.assumptions || [],
    evidenceRefs: input.evidenceRefs || [],
    sourceReferences: input.sourceReferences || [],
    version: existing ? existing.version + 1 : 1,
    createdAt: existing?.createdAt || input.createdAt || now,
    updatedAt: now,
  };
  const payload = JSON.stringify({ ...edge, evidenceRefs: [] });
  try {
    db()
      .prepare(
        `INSERT INTO kg_edges (
          id, source_node_id, target_node_id, relationship_type, verification_status,
          lifecycle, domain, link_kind, version, payload_json, created_at, updated_at
        ) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)
        ON CONFLICT(id) DO UPDATE SET
          source_node_id=excluded.source_node_id,
          target_node_id=excluded.target_node_id,
          relationship_type=excluded.relationship_type,
          verification_status=excluded.verification_status,
          lifecycle=excluded.lifecycle,
          domain=excluded.domain,
          link_kind=excluded.link_kind,
          version=excluded.version,
          payload_json=excluded.payload_json,
          updated_at=excluded.updated_at`
      )
      .run(
        edge.id,
        edge.sourceNodeId,
        edge.targetNodeId,
        edge.relationshipType,
        edge.verificationStatus,
        edge.lifecycle,
        edge.domain ?? null,
        edge.linkKind ?? null,
        edge.version,
        payload,
        edge.createdAt,
        edge.updatedAt
      );
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    if (/UNIQUE|unique/i.test(msg)) {
      throw new Error("duplicate active/proposed edge for same endpoints+type");
    }
    throw e;
  }

  db().prepare("DELETE FROM kg_edge_evidence WHERE edge_id = ?").run(edge.id);
  const ins = db().prepare(
    `INSERT INTO kg_edge_evidence (
      evidence_id, edge_id, claim_id, source_id, research_job_id,
      verification_status, independent_group, payload_json
    ) VALUES (?,?,?,?,?,?,?,?)`
  );
  for (const ev of edge.evidenceRefs) {
    const evidenceId = ev.evidenceId || `ev-${randomUUID()}`;
    const full = { ...ev, evidenceId, edgeId: edge.id };
    ins.run(
      evidenceId,
      edge.id,
      full.claimId ?? null,
      full.sourceId ?? null,
      full.researchJobId ?? null,
      full.verificationStatus,
      full.independentGroup ?? null,
      JSON.stringify(full)
    );
  }
  return getEdge(edge.id)!;
}

export function getEdge(id: string): KgEdge | null {
  const row = db().prepare("SELECT * FROM kg_edges WHERE id = ?").get(id) as
    | Record<string, unknown>
    | undefined;
  if (!row) return null;
  return rowToEdge(row, loadEvidence(id));
}

export function listEdges(opts?: {
  nodeId?: string;
  relationshipType?: string;
  verificationStatus?: string;
  lifecycle?: string;
  limit?: number;
}): KgEdge[] {
  const limit = Math.min(Math.max(opts?.limit ?? 100, 1), 500);
  let sql = "SELECT * FROM kg_edges WHERE 1=1";
  const params: Array<string | number> = [];
  if (opts?.nodeId) {
    sql += " AND (source_node_id = ? OR target_node_id = ?)";
    params.push(opts.nodeId, opts.nodeId);
  }
  if (opts?.relationshipType) {
    sql += " AND relationship_type = ?";
    params.push(opts.relationshipType);
  }
  if (opts?.verificationStatus) {
    sql += " AND verification_status = ?";
    params.push(opts.verificationStatus);
  }
  if (opts?.lifecycle) {
    sql += " AND lifecycle = ?";
    params.push(opts.lifecycle);
  } else {
    sql += " AND lifecycle IN ('ACTIVE','PROPOSED')";
  }
  sql += " ORDER BY updated_at DESC LIMIT ?";
  params.push(limit);
  const rows = db().prepare(sql).all(...params) as Array<Record<string, unknown>>;
  return rows.map((r) => rowToEdge(r, loadEvidence(String(r.id))));
}

export function setEdgeLifecycle(
  id: string,
  lifecycle: KgEdgeLifecycle,
  opts?: { allowVerifiedWrite?: boolean }
): KgEdge {
  const edge = getEdge(id);
  if (!edge) throw new Error("edge_not_found");
  if (lifecycle === "REJECTED" || lifecycle === "ARCHIVED") {
    return upsertEdge({ ...edge, lifecycle, allowVerifiedWrite: opts?.allowVerifiedWrite });
  }
  return upsertEdge({ ...edge, lifecycle, allowVerifiedWrite: opts?.allowVerifiedWrite });
}

export function graphStats(): {
  nodes: number;
  edges: number;
  proposed: number;
  verified: number;
  contested: number;
} {
  const nodes = (db().prepare("SELECT COUNT(*) AS c FROM kg_nodes WHERE status != 'archived'").get() as { c: number }).c;
  const edges = (db().prepare("SELECT COUNT(*) AS c FROM kg_edges WHERE lifecycle = 'ACTIVE'").get() as { c: number }).c;
  const proposed = (db().prepare("SELECT COUNT(*) AS c FROM kg_edges WHERE lifecycle = 'PROPOSED'").get() as { c: number }).c;
  const verified = (
    db()
      .prepare("SELECT COUNT(*) AS c FROM kg_edges WHERE verification_status = 'VERIFIED' AND lifecycle = 'ACTIVE'")
      .get() as { c: number }
  ).c;
  const contested = (
    db()
      .prepare("SELECT COUNT(*) AS c FROM kg_edges WHERE verification_status = 'CONTESTED' AND lifecycle = 'ACTIVE'")
      .get() as { c: number }
  ).c;
  return { nodes, edges, proposed, verified, contested };
}
