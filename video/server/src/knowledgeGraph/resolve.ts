/**
 * Concept resolution + duplicate detection (no silent merge of ambiguous nodes).
 */
import { getNode, listNodes, normalizeAlias } from "./store.js";
import { getDb } from "../db/index.js";
import { ensureKnowledgeGraphSchema } from "./migrate.js";
import type { KgNode, KgResolveCandidate } from "./types.js";

export function resolveConcept(
  query: string,
  opts?: { domainId?: string; limit?: number }
): { ambiguous: boolean; candidates: KgResolveCandidate[] } {
  const q = query.trim();
  if (!q) return { ambiguous: false, candidates: [] };
  const limit = Math.min(Math.max(opts?.limit ?? 10, 1), 30);

  if (getNode(q)) {
    return { ambiguous: false, candidates: [{ node: getNode(q)!, score: 1, match: "exact_id" }] };
  }

  ensureKnowledgeGraphSchema(getDb());
  const norm = normalizeAlias(q);
  const byAlias = getDb()
    .prepare(
      `SELECT n.* FROM kg_aliases a
       JOIN kg_nodes n ON n.id = a.node_id
       WHERE a.alias_norm = ? AND n.status != 'archived'`
    )
    .all(norm) as Array<Record<string, unknown>>;

  const candidates: KgResolveCandidate[] = [];
  const seen = new Set<string>();
  for (const row of byAlias) {
    const node = getNode(String(row.id));
    if (!node || seen.has(node.id)) continue;
    if (opts?.domainId && !node.domainIds.includes(opts.domainId)) continue;
    seen.add(node.id);
    const match =
      normalizeAlias(node.canonicalName) === norm ? "canonical" : "alias";
    candidates.push({ node, score: match === "canonical" ? 0.98 : 0.9, match });
  }

  // Fuzzy: substring on canonical names (bounded)
  if (candidates.length < limit) {
    for (const node of listNodes({ limit: 200 })) {
      if (seen.has(node.id)) continue;
      if (opts?.domainId && !node.domainIds.includes(opts.domainId)) continue;
      const hay = normalizeAlias(`${node.canonicalName} ${node.aliases.join(" ")}`);
      if (!hay.includes(norm) && !norm.includes(hay)) continue;
      seen.add(node.id);
      candidates.push({ node, score: 0.55, match: "fuzzy" });
      if (candidates.length >= limit) break;
    }
  }

  candidates.sort((a, b) => b.score - a.score);
  const top = candidates.slice(0, limit);
  const ambiguous =
    top.length > 1 &&
    top[0]!.score < 0.99 &&
    top.filter((c) => c.score >= top[0]!.score - 0.05).length > 1;
  return { ambiguous, candidates: top };
}

export interface DuplicatePair {
  a: KgNode;
  b: KgNode;
  reason: "exact_canonical" | "shared_alias" | "potential_semantic";
  autoMergeSafe: boolean;
}

export function detectDuplicateNodes(): DuplicatePair[] {
  const nodes = listNodes({ limit: 500 });
  const byCanon = new Map<string, KgNode[]>();
  for (const n of nodes) {
    const k = normalizeAlias(n.canonicalName);
    const list = byCanon.get(k) || [];
    list.push(n);
    byCanon.set(k, list);
  }
  const pairs: DuplicatePair[] = [];
  for (const group of byCanon.values()) {
    if (group.length < 2) continue;
    for (let i = 0; i < group.length; i++) {
      for (let j = i + 1; j < group.length; j++) {
        const sameDomain =
          group[i]!.domainIds.some((d) => group[j]!.domainIds.includes(d)) ||
          (!group[i]!.domainIds.length && !group[j]!.domainIds.length);
        pairs.push({
          a: group[i]!,
          b: group[j]!,
          reason: "exact_canonical",
          autoMergeSafe: sameDomain && group[i]!.nodeType === group[j]!.nodeType,
        });
      }
    }
  }

  // Shared alias across different canonicals
  const aliasRows = getDb()
    .prepare("SELECT alias_norm, GROUP_CONCAT(node_id) AS ids FROM kg_aliases GROUP BY alias_norm")
    .all() as Array<{ alias_norm: string; ids: string }>;
  for (const row of aliasRows) {
    const ids = [...new Set(String(row.ids || "").split(",").filter(Boolean))];
    if (ids.length < 2) continue;
    for (let i = 0; i < ids.length; i++) {
      for (let j = i + 1; j < ids.length; j++) {
        const a = getNode(ids[i]!);
        const b = getNode(ids[j]!);
        if (!a || !b) continue;
        if (normalizeAlias(a.canonicalName) === normalizeAlias(b.canonicalName)) continue;
        pairs.push({ a, b, reason: "shared_alias", autoMergeSafe: false });
      }
    }
  }
  return pairs;
}
