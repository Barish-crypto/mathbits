import type { ReasoningResult } from "../types.js";
import type { KnowledgeStore } from "../store.js";
import { neighborhood, shortestPath } from "../graph/graph.js";
import { getEvidenceForClaim, listConflicts } from "../evidence/evidence.js";

/**
 * Cross-domain reasoning — paths are not causation; analogies must be labeled.
 */
export function findSharedConcepts(
  store: KnowledgeStore,
  domainA: string,
  domainB: string
): ReasoningResult[] {
  const a = store.snapshot.nodes.filter((n) => n.domains.includes(domainA));
  const b = store.snapshot.nodes.filter((n) => n.domains.includes(domainB));
  const results: ReasoningResult[] = [];
  for (const na of a) {
    for (const nb of b) {
      if (na.id === nb.id) {
        results.push({
          kind: "shared_concept",
          description: `Node ${na.title} spans ${domainA} and ${domainB}`,
          node_ids: [na.id],
          edge_ids: [],
          labeled_as_analogy: false,
          is_causal_claim: false,
          evidence_backed: na.evidence_refs.length > 0,
          caveats: ["Multi-domain association is not proof of deeper identity"],
        });
      } else if (
        na.title.toLowerCase() === nb.title.toLowerCase() &&
        na.id !== nb.id
      ) {
        results.push({
          kind: "analogy",
          description: `Similar titles "${na.title}" across domains — may be analogy only`,
          node_ids: [na.id, nb.id],
          edge_ids: [],
          labeled_as_analogy: true,
          is_causal_claim: false,
          evidence_backed: false,
          caveats: [
            "Similar terminology does not prove conceptual identity",
            "Labeled as analogy until evidence links them",
          ],
        });
      }
    }
  }
  return results;
}

export function detectClaimContradictions(store: KnowledgeStore): ReasoningResult[] {
  const out: ReasoningResult[] = [];
  for (const c of store.snapshot.claims) {
    const conflicts = listConflicts(store, c.claim_id);
    if (conflicts.length && c.supporting_evidence.length && c.refuting_evidence.length) {
      out.push({
        kind: "contradiction",
        description: `Claim ${c.claim_id} has supporting and refuting evidence`,
        node_ids: [],
        edge_ids: [],
        labeled_as_analogy: false,
        is_causal_claim: false,
        evidence_backed: true,
        caveats: ["Conflict preserved — do not auto-resolve"],
      });
    }
  }
  return out;
}

export function findMissingEvidence(store: KnowledgeStore): ReasoningResult[] {
  return store.snapshot.claims
    .filter((c) => c.status === "PROPOSED" || c.status === "INSUFFICIENT_EVIDENCE")
    .filter((c) => getEvidenceForClaim(store, c.claim_id).length === 0)
    .map((c) => ({
      kind: "missing_evidence" as const,
      description: `Claim ${c.claim_id} lacks evidence records`,
      node_ids: [],
      edge_ids: [],
      labeled_as_analogy: false,
      is_causal_claim: false,
      evidence_backed: false,
      caveats: ["Missing evidence is not evidence of absence"],
    }));
}

export function crossDomainPath(
  store: KnowledgeStore,
  fromId: string,
  toId: string
): ReasoningResult {
  const path = shortestPath(store, fromId, toId);
  if (!path) {
    return {
      kind: "path",
      description: "No path found",
      node_ids: [],
      edge_ids: [],
      labeled_as_analogy: false,
      is_causal_claim: false,
      evidence_backed: false,
      caveats: ["No graph path"],
    };
  }
  const edges = store.snapshot.edges.filter(
    (e) => path.includes(e.source_node_id) && path.includes(e.target_node_id)
  );
  const hasCausal = edges.some((e) => e.relationship_type === "CAUSES");
  return {
    kind: "path",
    description: `Path length ${path.length - 1}`,
    node_ids: path,
    edge_ids: edges.map((e) => e.id),
    labeled_as_analogy: false,
    is_causal_claim: hasCausal,
    evidence_backed: edges.every((e) => e.provenance.length > 0),
    caveats: [
      "A graph path is not proof of causation",
      ...(hasCausal
        ? ["Path includes CAUSES edges — verify each causal justification"]
        : ["No CAUSES edges on path — do not invent causation"]),
    ],
  };
}

export function proposeHypothesis(
  description: string,
  nodeIds: string[],
  caveats: string[] = []
): ReasoningResult {
  return {
    kind: "hypothesis",
    description,
    node_ids: nodeIds,
    edge_ids: [],
    labeled_as_analogy: /analogy/i.test(description),
    is_causal_claim: /caus/i.test(description),
    evidence_backed: false,
    caveats: [
      "Hypothesis until supported by evidence",
      ...caveats,
    ],
  };
}

export function inspectNeighborhood(store: KnowledgeStore, nodeId: string, depth = 2) {
  return neighborhood(store, nodeId, depth);
}
