/**
 * M6.4 — Artifact Dependency Graph Engine (Phase F).
 *
 * Directed edge semantics:
 *   source_artifact_id (upstream input / parent)  --->  target_artifact_id (downstream output / child)
 *
 * Supports:
 * - Missing dependency detection
 * - Cycle detection (DFS 3-color)
 * - Transitive upstream dependencies & downstream dependents
 * - Stale impact analysis when an upstream artifact changes (identifies ONLY
 *   transitive downstream dependents; never marks unrelated artifacts stale;
 *   never deletes dependent artifacts automatically).
 */
import type {
  ArtifactDependencyEdge,
  ArtifactGraphValidationReport,
  ArtifactStaleImpactItem,
  ArtifactStaleImpactReport,
  UniversalArtifact,
} from "./types.js";

export function validateArtifactDependencyGraph(
  artifacts: UniversalArtifact[],
  edges: ArtifactDependencyEdge[]
): ArtifactGraphValidationReport {
  const byId = new Map<string, UniversalArtifact>(artifacts.map((a) => [a.id, a]));
  const adj = new Map<string, string[]>();
  for (const a of artifacts) adj.set(a.id, []);

  const missing: Array<{ artifact_id: string; missing_dependency_id: string }> = [];

  for (const a of artifacts) {
    const declared = new Set([...a.parent_artifact_ids, ...a.dependency_artifact_ids]);
    for (const depId of declared) {
      if (!byId.has(depId)) {
        missing.push({ artifact_id: a.id, missing_dependency_id: depId });
      }
    }
  }

  for (const e of edges) {
    if (!byId.has(e.source_artifact_id)) {
      missing.push({ artifact_id: e.target_artifact_id, missing_dependency_id: e.source_artifact_id });
      continue;
    }
    if (!byId.has(e.target_artifact_id)) {
      continue;
    }
    const list = adj.get(e.source_artifact_id) ?? [];
    list.push(e.target_artifact_id);
    adj.set(e.source_artifact_id, list);
  }

  // DFS 3-color cycle detection
  const color = new Map<string, 0 | 1 | 2>();
  const stack: string[] = [];
  const cycles: string[][] = [];

  const dfs = (u: string) => {
    color.set(u, 1);
    stack.push(u);
    for (const v of adj.get(u) ?? []) {
      const c = color.get(v) ?? 0;
      if (c === 1) {
        const idx = stack.indexOf(v);
        if (idx >= 0) {
          cycles.push([...stack.slice(idx), v]);
        }
      } else if (c === 0) {
        dfs(v);
      }
    }
    stack.pop();
    color.set(u, 2);
  };

  for (const id of byId.keys()) {
    if ((color.get(id) ?? 0) === 0) dfs(id);
  }

  return {
    valid: cycles.length === 0 && missing.length === 0,
    cycles,
    missing_dependencies: missing,
    node_count: artifacts.length,
    edge_count: edges.length,
  };
}

export function wouldCreateCycle(
  edges: ArtifactDependencyEdge[],
  newSourceId: string,
  newTargetId: string
): boolean {
  if (newSourceId === newTargetId) return true;
  // Adding edge newSourceId -> newTargetId creates a cycle iff newSourceId is reachable from newTargetId
  const adj = new Map<string, string[]>();
  for (const e of edges) {
    const list = adj.get(e.source_artifact_id) ?? [];
    list.push(e.target_artifact_id);
    adj.set(e.source_artifact_id, list);
  }
  const visited = new Set<string>();
  const queue = [newTargetId];
  while (queue.length > 0) {
    const cur = queue.shift()!;
    if (cur === newSourceId) return true;
    if (visited.has(cur)) continue;
    visited.add(cur);
    for (const next of adj.get(cur) ?? []) {
      if (!visited.has(next)) queue.push(next);
    }
  }
  return false;
}

export function computeStaleDownstreamImpact(
  changedArtifact: UniversalArtifact,
  allArtifacts: UniversalArtifact[],
  edges: ArtifactDependencyEdge[]
): ArtifactStaleImpactReport {
  const byId = new Map(allArtifacts.map((a) => [a.id, a]));
  const adj = new Map<string, ArtifactDependencyEdge[]>();
  for (const e of edges) {
    const list = adj.get(e.source_artifact_id) ?? [];
    list.push(e);
    adj.set(e.source_artifact_id, list);
  }

  // BFS from changedArtifact (and any prior version sharing the same job_id + logical_key)
  const rootIds = new Set<string>([changedArtifact.id]);
  for (const a of allArtifacts) {
    if (a.job_id === changedArtifact.job_id && a.logical_key === changedArtifact.logical_key && a.version < changedArtifact.version) {
      rootIds.add(a.id);
    }
  }

  const staleMap = new Map<string, ArtifactStaleImpactItem>();
  const queue: Array<{ id: string; depth: number; path: string[] }> = [];
  for (const rid of rootIds) {
    queue.push({ id: rid, depth: 0, path: [rid] });
  }
  const visited = new Set<string>(rootIds);

  while (queue.length > 0) {
    const cur = queue.shift()!;
    for (const edge of adj.get(cur.id) ?? []) {
      const target = byId.get(edge.target_artifact_id);
      if (!target || rootIds.has(target.id)) continue;
      if (!visited.has(target.id)) {
        visited.add(target.id);
        const nextPath = [...cur.path, target.id];
        staleMap.set(target.id, {
          artifact_id: target.id,
          name: target.name,
          type: target.type,
          version: target.version,
          depth: cur.depth + 1,
          dependency_path: nextPath,
          reason: `Depends on upstream ${changedArtifact.logical_key} (v${changedArtifact.version} updated from prior version)`,
        });
        queue.push({ id: target.id, depth: cur.depth + 1, path: nextPath });
      }
    }
  }

  const staleList = Array.from(staleMap.values()).sort((a, b) => a.depth - b.depth || a.artifact_id.localeCompare(b.artifact_id));
  const unaffectedCount = Math.max(0, allArtifacts.length - rootIds.size - staleList.length);

  return {
    changed_artifact_id: changedArtifact.id,
    changed_version: changedArtifact.version,
    checked_at: new Date().toISOString(),
    stale_downstream: staleList,
    unaffected_count: unaffectedCount,
  };
}
