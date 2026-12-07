/**
 * Bounded graph query: neighbors, BFS traverse, shortest path, subgraph.
 */
import { getEdge, getNode, listEdges } from "./store.js";
import type { KgEdge, KgExplainedPath, KgNode, KgPathStep, KgRelationshipType } from "./types.js";
import { allowsCausalInterpretation } from "./relationRegistry.js";

const DEFAULT_MAX_DEPTH = 3;
const DEFAULT_MAX_NODES = 80;

export function getNeighbors(
  nodeId: string,
  opts?: {
    direction?: "out" | "in" | "both";
    relationshipTypes?: KgRelationshipType[];
    verificationStatuses?: string[];
  }
): { node: KgNode; edge: KgEdge; direction: "out" | "in" }[] {
  const direction = opts?.direction || "both";
  const edges = listEdges({ nodeId, limit: 200 }).filter((e) => e.lifecycle === "ACTIVE");
  const out: { node: KgNode; edge: KgEdge; direction: "out" | "in" }[] = [];
  for (const e of edges) {
    if (opts?.relationshipTypes && !opts.relationshipTypes.includes(e.relationshipType)) continue;
    if (opts?.verificationStatuses && !opts.verificationStatuses.includes(e.verificationStatus))
      continue;
    if ((direction === "out" || direction === "both") && e.sourceNodeId === nodeId) {
      const n = getNode(e.targetNodeId);
      if (n) out.push({ node: n, edge: e, direction: "out" });
    }
    if ((direction === "in" || direction === "both") && e.targetNodeId === nodeId) {
      const n = getNode(e.sourceNodeId);
      if (n) out.push({ node: n, edge: e, direction: "in" });
    }
  }
  return out;
}

export function traverse(
  startId: string,
  opts?: { maxDepth?: number; maxNodes?: number; relationshipTypes?: KgRelationshipType[] }
): { nodes: KgNode[]; edges: KgEdge[] } {
  const maxDepth = Math.min(Math.max(opts?.maxDepth ?? DEFAULT_MAX_DEPTH, 0), 6);
  const maxNodes = Math.min(Math.max(opts?.maxNodes ?? DEFAULT_MAX_NODES, 1), 200);
  const start = getNode(startId);
  if (!start) return { nodes: [], edges: [] };

  const nodes = new Map<string, KgNode>([[start.id, start]]);
  const edges = new Map<string, KgEdge>();
  let frontier = [startId];
  for (let depth = 0; depth < maxDepth && nodes.size < maxNodes; depth++) {
    const next: string[] = [];
    for (const id of frontier) {
      for (const nb of getNeighbors(id, { relationshipTypes: opts?.relationshipTypes })) {
        if (!edges.has(nb.edge.id)) edges.set(nb.edge.id, nb.edge);
        if (!nodes.has(nb.node.id) && nodes.size < maxNodes) {
          nodes.set(nb.node.id, nb.node);
          next.push(nb.node.id);
        }
      }
    }
    frontier = next;
  }
  return { nodes: [...nodes.values()], edges: [...edges.values()] };
}

export function shortestPath(
  fromId: string,
  toId: string,
  opts?: { maxDepth?: number; relationshipTypes?: KgRelationshipType[] }
): KgExplainedPath | null {
  const maxDepth = Math.min(Math.max(opts?.maxDepth ?? 5, 1), 8);
  if (!getNode(fromId) || !getNode(toId)) return null;
  if (fromId === toId) {
    return { nodeIds: [fromId], steps: [], warnings: [], notDirectCausation: true };
  }

  const parent = new Map<string, { via: KgEdge; from: string }>();
  const visited = new Set<string>([fromId]);
  let frontier = [fromId];
  let found = false;
  for (let depth = 0; depth < maxDepth && !found; depth++) {
    const next: string[] = [];
    for (const id of frontier) {
      for (const nb of getNeighbors(id, {
        direction: "out",
        relationshipTypes: opts?.relationshipTypes,
      })) {
        if (visited.has(nb.node.id)) continue;
        visited.add(nb.node.id);
        parent.set(nb.node.id, { via: nb.edge, from: id });
        if (nb.node.id === toId) {
          found = true;
          break;
        }
        next.push(nb.node.id);
      }
      if (found) break;
    }
    frontier = next;
  }
  if (!found) return null;

  const nodeIds = [toId];
  const stepsRev: KgPathStep[] = [];
  let cur = toId;
  while (cur !== fromId) {
    const p = parent.get(cur)!;
    stepsRev.push({
      edgeId: p.via.id,
      relationshipType: p.via.relationshipType,
      fromNodeId: p.from,
      toNodeId: cur,
      verificationStatus: p.via.verificationStatus,
      description: p.via.description,
    });
    nodeIds.push(p.from);
    cur = p.from;
  }
  nodeIds.reverse();
  const steps = stepsRev.reverse();
  const warnings: string[] = [
    "Multi-hop path is not a direct causal claim.",
  ];
  if (steps.some((s) => allowsCausalInterpretation(s.relationshipType) && s.verificationStatus !== "VERIFIED")) {
    warnings.push("Path includes causal-typed edges that are not VERIFIED.");
  }
  if (steps.some((s) => s.verificationStatus === "CONTESTED" || s.verificationStatus === "UNVERIFIED")) {
    warnings.push("Path includes contested or unverified relationships.");
  }
  return { nodeIds, steps, warnings, notDirectCausation: true };
}

export function explainPath(path: KgExplainedPath): string {
  const lines: string[] = [];
  for (const step of path.steps) {
    const from = getNode(step.fromNodeId)?.canonicalName || step.fromNodeId;
    const to = getNode(step.toNodeId)?.canonicalName || step.toNodeId;
    const edge = getEdge(step.edgeId);
    lines.push(
      `${from} —[${step.relationshipType} / ${step.verificationStatus}]→ ${to}: ${step.description}`
    );
    if (edge?.conditions.length) lines.push(`  conditions: ${edge.conditions.join("; ")}`);
    if (edge?.evidenceRefs.length) {
      lines.push(
        `  evidence: ${edge.evidenceRefs.map((e) => e.sourceId || e.claimId || e.evidenceId).join(", ")}`
      );
    }
  }
  lines.push(...path.warnings.map((w) => `warning: ${w}`));
  return lines.join("\n");
}

export function extractSubgraph(centerId: string, depth = 1): {
  center: KgNode | null;
  nodes: KgNode[];
  edges: KgEdge[];
} {
  const center = getNode(centerId);
  if (!center) return { center: null, nodes: [], edges: [] };
  const { nodes, edges } = traverse(centerId, { maxDepth: depth, maxNodes: 60 });
  return { center, nodes, edges };
}
