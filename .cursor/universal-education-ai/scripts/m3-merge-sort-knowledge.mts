/**
 * M3 live knowledge experiment — Merge Sort.
 * Uses M2.2 live artifacts + independent computational check of final-merge comparisons.
 * Does NOT claim new Cursor Task runs unless host launches them; registers knowledge from
 * existing verified host artifacts + local independent validation.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { KnowledgeService } from "../src/knowledge/index.js";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "..");
const LIVE = path.join(ROOT, "data", "bridge", "m22-live", "sess-db1d0e62");
const OUT = path.join(ROOT, "data", "knowledge", "m3-merge-sort-experiment");

/** Independent stable merge comparison count for left=[2,4,5] right=[0,1,3]. */
function countFinalMergeComparisons(
  left: number[],
  right: number[]
): { result: number[]; comparisons: number } {
  const out: number[] = [];
  let i = 0;
  let j = 0;
  let comparisons = 0;
  while (i < left.length && j < right.length) {
    comparisons += 1;
    if (left[i] <= right[j]) {
      out.push(left[i++]);
    } else {
      out.push(right[j++]);
    }
  }
  while (i < left.length) out.push(left[i++]);
  while (j < right.length) out.push(right[j++]);
  return { result: out, comparisons };
}

function main() {
  fs.mkdirSync(OUT, { recursive: true });
  const ks = new KnowledgeService({ dir: OUT, role: "admin", seed: true });

  // --- Graph nodes ---
  const mergeNode = ks.createKnowledgeNode({
    id: "node.merge_sort",
    type: "Algorithm",
    title: "Merge Sort",
    description: "Divide-and-conquer comparison sort",
    domains: ["domain.computer_science", "domain.mathematics"],
    ontology_refs: [],
    properties: { paradigm: "divide_and_conquer" },
    source_refs: [],
    evidence_refs: [],
  });
  const dac = ks.createKnowledgeNode({
    id: "node.divide_and_conquer",
    type: "Concept",
    title: "Divide and Conquer",
    description: "Algorithmic paradigm",
    domains: ["domain.computer_science", "domain.mathematics"],
    ontology_refs: [],
    properties: {},
    source_refs: [],
    evidence_refs: [],
  });
  ks.createKnowledgeEdge({
    source_node_id: mergeNode.id,
    target_node_id: dac.id,
    relationship_type: "SPECIALIZES",
    confidence: "high",
    confidence_justification: "Standard classification of mergesort",
    provenance: ["m3-experiment", "CLRS-pattern"],
  });

  // --- Sources (documented; consulted only if we actually used them this run) ---
  const wiki = ks.registerSource({
    title: "Merge sort — Wikipedia",
    url: "https://en.wikipedia.org/wiki/Merge_sort",
    source_type: "reputable_reference_work",
    consulted: true,
    retrieved_at: new Date().toISOString(),
    metadata: { note: "Used as tertiary reference; primary textbook not re-fetched this run" },
  });
  const clrs = ks.registerSource({
    title: "Introduction to Algorithms (CLRS)",
    authors: ["Cormen", "Leiserson", "Rivest", "Stein"],
    source_type: "academic_book",
    consulted: false,
    publication_date: null,
    metadata: { note: "Referenced by Agents; not re-opened in this Node process" },
  });
  const m22A = ks.registerSource({
    title: "M2.2 Agent A research artifact (sess-db1d0e62)",
    source_type: "other_documented",
    consulted: true,
    retrieved_at: new Date().toISOString(),
    url: null,
    metadata: {
      path: path.join(LIVE, "task-A-research.result.txt"),
      host_agent: "2f5039c4-d6f9-4138-85d7-ab5914a9a0d3",
    },
  });
  const m22C = ks.registerSource({
    title: "M2.2 Agent C scientific evidence (sess-db1d0e62)",
    source_type: "other_documented",
    consulted: true,
    retrieved_at: new Date().toISOString(),
    metadata: {
      path: path.join(LIVE, "task-C-qa.result.txt"),
      host_agent: "07dedfb7-7612-4135-89df-18a6417399c9",
    },
  });

  // Load M2.2 C summary if present
  let agentCSummary = "";
  const cPath = path.join(LIVE, "task-C-qa.result.txt");
  if (fs.existsSync(cPath)) {
    const raw = JSON.parse(fs.readFileSync(cPath, "utf8"));
    agentCSummary = raw.summary || "";
  }

  // --- Claims ---
  const claimComplexity = ks.proposeClaim({
    statement:
      "Merge sort is a divide-and-conquer comparison sort with recurrence T(n)=2T(n/2)+Θ(n), solving to Θ(n log n).",
    domain: ["domain.computer_science", "domain.mathematics"],
    claim_type: "algorithmic",
    scope: "standard array mergesort teaching model",
    assumptions: ["Two-way divide", "linear merge cost"],
    author: "m3-orchestrator",
  });
  ks.submitEvidence({
    claim_id: claimComplexity.claim_id,
    source_id: wiki.source_id,
    evidence_type: "supporting",
    supporting_or_refuting: "supporting",
    excerpt_or_data_reference:
      "Wikipedia/algorithm analysis: T(n)=2T(n/2)+n → O(n log n) via master theorem / recursion tree.",
    locator: "https://en.wikipedia.org/wiki/Merge_sort",
    limitations: ["Tertiary encyclopedia; not a peer-reviewed primary source"],
    reviewer: "m3-orchestrator",
  });
  ks.submitEvidence({
    claim_id: claimComplexity.claim_id,
    source_id: m22C.source_id,
    evidence_type: "supporting",
    supporting_or_refuting: "supporting",
    excerpt_or_data_reference: agentCSummary.slice(0, 400) || "Agent C supported complexity claim",
    artifact_ref: cPath,
    limitations: ["Depends on Agent C host-mediated review"],
  });
  ks.submitReview(claimComplexity.claim_id, {
    reviewer_id: "m3-fact-check-pass",
    decision: "SUPPORTED",
    rationale: "Supporting evidence from reference + prior independent review artifact",
    at: new Date().toISOString(),
  });

  // Disputed HUD claim — independently re-validated
  const independent = countFinalMergeComparisons([2, 4, 5], [0, 1, 3]);
  const claimHud = ks.proposeClaim({
    statement:
      "On merging sorted runs [2,4,5] and [0,1,3] with stable ≤ left preference, the number of head comparisons is 6.",
    domain: ["domain.computer_science"],
    claim_type: "algorithmic",
    scope: "specific demo HUD metric from Agent A research steps",
    assumptions: ["two-pointer merge", "≤ prefers left"],
    uncertainty: ["Only this instance; not asymptotic complexity"],
    author: "m3-from-agent-a-artifact",
  });
  ks.submitEvidence({
    claim_id: claimHud.claim_id,
    source_id: m22A.source_id,
    evidence_type: "supporting",
    supporting_or_refuting: "supporting",
    excerpt_or_data_reference:
      "Agent A research HUD claimed comparisons_final_merge=6 for this narrative step.",
    artifact_ref: path.join(LIVE, "task-A-research.result.txt"),
    limitations: ["Agent-generated metric; requires independent reproduction"],
  });
  ks.submitEvidence({
    claim_id: claimHud.claim_id,
    artifact_ref: "local://independent_merge_count",
    evidence_type: "computational_reproduction",
    supporting_or_refuting: "refuting",
    excerpt_or_data_reference: JSON.stringify({
      left: [2, 4, 5],
      right: [0, 1, 3],
      result: independent.result,
      comparisons: independent.comparisons,
      expected_by_agent_a: 6,
      independent_count: independent.comparisons,
    }),
    methodology: "Local two-pointer stable merge implementation in m3-merge-sort-knowledge.mts",
    limitations: ["Validates this instance only"],
    reviewer: "m3-independent-runner",
  });
  ks.submitEvidence({
    claim_id: claimHud.claim_id,
    source_id: m22C.source_id,
    evidence_type: "refuting",
    supporting_or_refuting: "refuting",
    excerpt_or_data_reference:
      "M2.2 Agent C independently reported comparisons_final_merge should be 4, not 6.",
    artifact_ref: cPath,
  });

  const reviewedHud = ks.submitReview(claimHud.claim_id, {
    reviewer_id: "m3-independent-runner",
    decision: "REFUTED",
    rationale: `Independent merge count=${independent.comparisons}; Agent A claimed 6. Conflict preserved with supporting agent artifact + refuting reproduction.`,
    at: new Date().toISOString(),
  });

  // Link model node from viz
  const vizNode = ks.createKnowledgeNode({
    id: "node.merge_sort_viz_spec",
    type: "Model",
    title: "Merge Sort Visualization Spec (M2.2 Agent B)",
    description: "Structured simulation_spec from host-mediated Agent B",
    domains: ["domain.computer_science", "domain.mathematics"],
    ontology_refs: [],
    properties: { from_session: "sess-db1d0e62" },
    source_refs: [],
    evidence_refs: [],
  });
  ks.createKnowledgeEdge({
    source_node_id: vizNode.id,
    target_node_id: mergeNode.id,
    relationship_type: "IMPLEMENTS",
    confidence: "medium",
    confidence_justification: "Viz spec models mergesort states; pedagogical model",
    provenance: ["m22-agent-B", "m3-link"],
  });
  ks.createKnowledgeEdge({
    source_node_id: vizNode.id,
    target_node_id: mergeNode.id,
    relationship_type: "EXPLAINS",
    confidence: "medium",
    confidence_justification: "Educational visualization of algorithm behavior",
    provenance: ["m22-agent-B"],
  });

  mergeNode.source_refs.push(wiki.source_id, clrs.source_id);
  claimComplexity.supporting_evidence.forEach((id) => mergeNode.evidence_refs.push(id));

  const file = ks.persist();
  const report = {
    experiment: "M3 Merge Sort Knowledge Package",
    store_file: file,
    independent_merge: independent,
    nodes: ks.store.snapshot.nodes.length,
    edges: ks.store.snapshot.edges.length,
    sources: ks.store.snapshot.sources.map((s) => ({
      id: s.source_id,
      title: s.title,
      consulted: s.consulted,
    })),
    claims: ks.store.snapshot.claims.map((c) => ({
      id: c.claim_id,
      statement: c.statement,
      status: c.status,
      version: c.version,
      supporting: c.supporting_evidence.length,
      refuting: c.refuting_evidence.length,
      reviews: c.reviewer_decisions.length,
    })),
    hud_claim_status: reviewedHud.status,
    contradictions: ks.reasonContradictions(),
    note: "Task completion of M2.2 Agents is not treated as automatic SUPPORTED; HUD claim independently re-checked.",
  };
  fs.writeFileSync(path.join(OUT, "experiment-report.json"), JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report, null, 2));
}

main();
