import crypto from "node:crypto";
import type { KnowledgeEdge, KnowledgeNode, RelationshipType } from "../types.js";
import type { KnowledgeStore } from "../store.js";

export class GraphError extends Error {
  constructor(message: string, public code: string) {
    super(message);
    this.name = "GraphError";
  }
}

export function createNode(
  store: KnowledgeStore,
  input: Omit<KnowledgeNode, "id" | "version" | "created_at" | "updated_at"> & {
    id?: string;
  }
): KnowledgeNode {
  const id = input.id || `node.${crypto.randomBytes(4).toString("hex")}`;
  if (store.snapshot.nodes.some((n) => n.id === id)) {
    throw new GraphError(`Duplicate node ${id}`, "DUPLICATE");
  }
  // Soft duplicate: same title+type with overlapping domains (cross-domain same title allowed)
  const title = input.title.trim().toLowerCase();
  const dup = store.snapshot.nodes.find((n) => {
    if (n.type !== input.type) return false;
    if (n.title.trim().toLowerCase() !== title) return false;
    const overlap = n.domains.some((d) => input.domains.includes(d));
    return overlap || (n.domains.length === 0 && input.domains.length === 0);
  });
  if (dup) {
    throw new GraphError(`Duplicate entity title/type/domain: ${dup.id}`, "DUPLICATE");
  }
  const now = new Date().toISOString();
  const node: KnowledgeNode = {
    id,
    type: input.type,
    title: input.title,
    description: input.description,
    domains: input.domains.slice(),
    ontology_refs: input.ontology_refs.slice(),
    properties: { ...input.properties },
    source_refs: input.source_refs.slice(),
    evidence_refs: input.evidence_refs.slice(),
    version: 1,
    created_at: now,
    updated_at: now,
  };
  store.snapshot.nodes.push(node);
  store.touch();
  return node;
}

export function createEdge(
  store: KnowledgeStore,
  input: {
    source_node_id: string;
    target_node_id: string;
    relationship_type: RelationshipType;
    description?: string;
    confidence?: KnowledgeEdge["confidence"];
    confidence_justification?: string;
    provenance?: string[];
    id?: string;
  }
): KnowledgeEdge {
  if (!store.snapshot.nodes.some((n) => n.id === input.source_node_id)) {
    throw new GraphError(`Dangling source ${input.source_node_id}`, "DANGLING");
  }
  if (!store.snapshot.nodes.some((n) => n.id === input.target_node_id)) {
    throw new GraphError(`Dangling target ${input.target_node_id}`, "DANGLING");
  }

  // Never auto-upgrade CORRELATES_WITH → CAUSES (and reject silent causal without justification)
  if (input.relationship_type === "CAUSES") {
    const j = input.confidence_justification || "";
    if (!j.trim()) {
      throw new GraphError(
        "CAUSES requires explicit confidence_justification; correlation is not causation",
        "CAUSAL_RESTRICTED"
      );
    }
  }

  const dup = store.snapshot.edges.find(
    (e) =>
      e.source_node_id === input.source_node_id &&
      e.target_node_id === input.target_node_id &&
      e.relationship_type === input.relationship_type
  );
  if (dup) {
    // Preserve multiple valid relationships of different types; same triple rejected
    throw new GraphError(`Duplicate edge ${dup.id}`, "DUPLICATE");
  }

  const edge: KnowledgeEdge = {
    id: input.id || `edge.${crypto.randomBytes(4).toString("hex")}`,
    source_node_id: input.source_node_id,
    target_node_id: input.target_node_id,
    relationship_type: input.relationship_type,
    description: input.description || "",
    confidence: input.confidence || "unknown",
    confidence_justification:
      input.confidence_justification ||
      (input.relationship_type === "CORRELATES_WITH"
        ? "Correlation only — not causal"
        : "unspecified"),
    provenance: input.provenance || [],
    version: 1,
    created_at: new Date().toISOString(),
  };
  store.snapshot.edges.push(edge);
  store.touch();
  return edge;
}

export function getNode(store: KnowledgeStore, id: string): KnowledgeNode | undefined {
  return store.snapshot.nodes.find((n) => n.id === id);
}

export function neighborhood(
  store: KnowledgeStore,
  nodeId: string,
  depth = 1
): { nodes: KnowledgeNode[]; edges: KnowledgeEdge[] } {
  const seen = new Set<string>([nodeId]);
  let frontier = [nodeId];
  const edges: KnowledgeEdge[] = [];
  for (let d = 0; d < depth; d++) {
    const next: string[] = [];
    for (const id of frontier) {
      for (const e of store.snapshot.edges) {
        if (e.source_node_id === id || e.target_node_id === id) {
          edges.push(e);
          const other = e.source_node_id === id ? e.target_node_id : e.source_node_id;
          if (!seen.has(other)) {
            seen.add(other);
            next.push(other);
          }
        }
      }
    }
    frontier = next;
  }
  const nodes = store.snapshot.nodes.filter((n) => seen.has(n.id));
  return { nodes, edges: [...new Map(edges.map((e) => [e.id, e])).values()] };
}

export function queryByDomain(store: KnowledgeStore, domainId: string): KnowledgeNode[] {
  return store.snapshot.nodes.filter((n) => n.domains.includes(domainId));
}

/** BFS shortest path (unweighted). */
export function shortestPath(
  store: KnowledgeStore,
  fromId: string,
  toId: string
): string[] | null {
  if (fromId === toId) return [fromId];
  const adj = new Map<string, string[]>();
  for (const n of store.snapshot.nodes) adj.set(n.id, []);
  for (const e of store.snapshot.edges) {
    adj.get(e.source_node_id)?.push(e.target_node_id);
    adj.get(e.target_node_id)?.push(e.source_node_id);
  }
  const prev = new Map<string, string | null>();
  const q = [fromId];
  prev.set(fromId, null);
  while (q.length) {
    const cur = q.shift()!;
    for (const n of adj.get(cur) || []) {
      if (prev.has(n)) continue;
      prev.set(n, cur);
      if (n === toId) {
        const path = [toId];
        let p = cur;
        while (p) {
          path.push(p);
          p = prev.get(p) as string;
          if (p === fromId) {
            path.push(fromId);
            break;
          }
        }
        return path.reverse();
      }
      q.push(n);
    }
  }
  return null;
}

export function traverse(
  store: KnowledgeStore,
  startId: string,
  relationshipTypes?: RelationshipType[]
): KnowledgeEdge[] {
  return store.snapshot.edges.filter((e) => {
    if (e.source_node_id !== startId && e.target_node_id !== startId) return false;
    if (relationshipTypes?.length) return relationshipTypes.includes(e.relationship_type);
    return true;
  });
}
