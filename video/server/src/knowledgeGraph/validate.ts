/**
 * Graph consistency validation.
 */
import { getNode, listEdges, listNodes } from "./store.js";
import { getRelationType, isAcyclicRelation } from "./relationRegistry.js";
import type { KgRelationshipType } from "./types.js";

export interface ValidationIssue {
  code: string;
  severity: "error" | "warn";
  message: string;
  nodeId?: string;
  edgeId?: string;
}

export function validateGraph(): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  const nodes = listNodes({ limit: 1000 });
  const nodeIds = new Set(nodes.map((n) => n.id));
  const edges = listEdges({ limit: 2000, lifecycle: "ACTIVE" }).concat(
    listEdges({ limit: 500, lifecycle: "PROPOSED" })
  );

  for (const e of edges) {
    if (!getRelationType(e.relationshipType)) {
      issues.push({
        code: "invalid_relationship_type",
        severity: "error",
        message: `Unknown type ${e.relationshipType}`,
        edgeId: e.id,
      });
    }
    if (!nodeIds.has(e.sourceNodeId) || !getNode(e.sourceNodeId)) {
      issues.push({
        code: "broken_node_ref",
        severity: "error",
        message: `Missing source ${e.sourceNodeId}`,
        edgeId: e.id,
      });
    }
    if (!nodeIds.has(e.targetNodeId) || !getNode(e.targetNodeId)) {
      issues.push({
        code: "broken_node_ref",
        severity: "error",
        message: `Missing target ${e.targetNodeId}`,
        edgeId: e.id,
      });
    }
    if (e.verificationStatus === "VERIFIED" && e.evidenceRefs.length === 0) {
      issues.push({
        code: "broken_provenance",
        severity: "error",
        message: "VERIFIED edge without evidence",
        edgeId: e.id,
      });
    }
    if (
      e.relationshipType === "CAUSES" &&
      e.verificationStatus === "VERIFIED" &&
      e.evidenceRefs.length < 1
    ) {
      issues.push({
        code: "unsupported_causal",
        severity: "error",
        message: "CAUSES/VERIFIED requires evidence",
        edgeId: e.id,
      });
    }
    if (e.lifecycle === "PROPOSED" && e.verificationStatus === "VERIFIED") {
      issues.push({
        code: "proposed_marked_verified",
        severity: "error",
        message: "PROPOSED edge cannot be VERIFIED",
        edgeId: e.id,
      });
    }
  }

  // Duplicate active edges
  const keyCount = new Map<string, string[]>();
  for (const e of edges.filter((x) => x.lifecycle === "ACTIVE" || x.lifecycle === "PROPOSED")) {
    const k = `${e.sourceNodeId}|${e.targetNodeId}|${e.relationshipType}|${e.lifecycle}`;
    const list = keyCount.get(k) || [];
    list.push(e.id);
    keyCount.set(k, list);
  }
  for (const [k, ids] of keyCount) {
    if (ids.length > 1) {
      issues.push({
        code: "duplicate_edge",
        severity: "error",
        message: `Duplicate edges for ${k}`,
        edgeId: ids[0],
      });
    }
  }

  // Acyclic checks per type
  const types = new Set(edges.map((e) => e.relationshipType));
  for (const type of types) {
    if (!isAcyclicRelation(type)) continue;
    const cycle = findCycle(type, edges.filter((e) => e.lifecycle === "ACTIVE"));
    if (cycle) {
      issues.push({
        code: "hierarchy_cycle",
        severity: "error",
        message: `Cycle in ${type}: ${cycle.join(" → ")}`,
      });
    }
  }

  return issues;
}

function findCycle(
  type: KgRelationshipType,
  edges: Array<{ id: string; sourceNodeId: string; targetNodeId: string; relationshipType: string }>
): string[] | null {
  const adj = new Map<string, string[]>();
  for (const e of edges) {
    if (e.relationshipType !== type) continue;
    const list = adj.get(e.sourceNodeId) || [];
    list.push(e.targetNodeId);
    adj.set(e.sourceNodeId, list);
  }
  const visiting = new Set<string>();
  const visited = new Set<string>();
  const stack: string[] = [];

  const dfs = (n: string): string[] | null => {
    if (visiting.has(n)) {
      const i = stack.indexOf(n);
      return stack.slice(i).concat(n);
    }
    if (visited.has(n)) return null;
    visiting.add(n);
    stack.push(n);
    for (const m of adj.get(n) || []) {
      const c = dfs(m);
      if (c) return c;
    }
    stack.pop();
    visiting.delete(n);
    visited.add(n);
    return null;
  };

  for (const n of adj.keys()) {
    const c = dfs(n);
    if (c) return c;
  }
  return null;
}
