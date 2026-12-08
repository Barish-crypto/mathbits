import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  KnowledgeService,
  GraphError,
  SourceError,
  EvidenceError,
  ClaimError,
  createEdge,
  registerSource,
  addEvidence,
  proposeClaim,
  getHistory,
  readHistoricalState,
  PermissionError,
} from "../src/knowledge/index.js";
import { loadRegistry } from "../src/registry.js";
import { runOrchestrator } from "../src/orchestrator/orchestrator.js";

describe("M3 ontology", () => {
  it("seeds 20 domains and allows new domain registration", () => {
    const ks = KnowledgeService.inMemory("admin");
    assert.equal(ks.listDomains().length, 20);
    const neu = ks.registerDomain("Quantum Biology", "Interdisciplinary life/quantum phenomena");
    assert.ok(neu.id.startsWith("domain."));
    assert.equal(ks.listDomains().length, 21);
  });

  it("hierarchy and multi-domain concept", () => {
    const ks = KnowledgeService.inMemory("admin");
    const algo = ks.registerOntologyConcept({
      kind: "Algorithm",
      title: "Sorting",
      definition: "Ordering elements",
      domain_ids: ["domain.computer_science", "domain.mathematics"],
    });
    assert.deepEqual(algo.domain_ids.sort(), [
      "domain.computer_science",
      "domain.mathematics",
    ].sort());
  });

  it("rejects invalid parent refs", () => {
    const ks = KnowledgeService.inMemory("admin");
    assert.throws(() =>
      ks.registerOntologyConcept({
        kind: "Concept",
        title: "x",
        definition: "y",
        parent_ids: ["missing"],
      })
    );
  });
});

describe("M3 knowledge graph", () => {
  it("creates nodes/edges; rejects dangling and duplicate", () => {
    const ks = KnowledgeService.inMemory("orchestrator");
    const a = ks.createKnowledgeNode({
      type: "Algorithm",
      title: "Merge Sort",
      description: "Divide-and-conquer sort",
      domains: ["domain.computer_science"],
      ontology_refs: [],
      properties: {},
      source_refs: [],
      evidence_refs: [],
    });
    const b = ks.createKnowledgeNode({
      type: "Concept",
      title: "Divide and Conquer",
      description: "Paradigm",
      domains: ["domain.computer_science", "domain.mathematics"],
      ontology_refs: [],
      properties: {},
      source_refs: [],
      evidence_refs: [],
    });
    const e = ks.createKnowledgeEdge({
      source_node_id: a.id,
      target_node_id: b.id,
      relationship_type: "SPECIALIZES",
      confidence: "high",
      confidence_justification: "Standard algorithmic classification",
      provenance: ["textbook_pattern"],
    });
    assert.ok(e.id);
    assert.throws(
      () =>
        ks.createKnowledgeEdge({
          source_node_id: a.id,
          target_node_id: "missing",
          relationship_type: "RELATED_TO",
        }),
      GraphError
    );
    assert.throws(
      () =>
        ks.createKnowledgeNode({
          type: "Algorithm",
          title: "Merge Sort",
          description: "dup",
          domains: ["domain.computer_science"],
          ontology_refs: [],
          properties: {},
          source_refs: [],
          evidence_refs: [],
        }),
      GraphError
    );
  });

  it("rejects CAUSES without justification; CORRELATES stays correlation", () => {
    const ks = KnowledgeService.inMemory("orchestrator");
    const a = ks.createKnowledgeNode({
      type: "Entity",
      title: "A",
      description: "a",
      domains: ["domain.physics"],
      ontology_refs: [],
      properties: {},
      source_refs: [],
      evidence_refs: [],
    });
    const b = ks.createKnowledgeNode({
      type: "Entity",
      title: "B",
      description: "b",
      domains: ["domain.physics"],
      ontology_refs: [],
      properties: {},
      source_refs: [],
      evidence_refs: [],
    });
    assert.throws(
      () =>
        createEdge(ks.store, {
          source_node_id: a.id,
          target_node_id: b.id,
          relationship_type: "CAUSES",
        }),
      GraphError
    );
    const corr = ks.createKnowledgeEdge({
      source_node_id: a.id,
      target_node_id: b.id,
      relationship_type: "CORRELATES_WITH",
    });
    assert.match(corr.confidence_justification, /not causal/i);
  });

  it("traversal, domain query, shortest path", () => {
    const ks = KnowledgeService.inMemory("orchestrator");
    const n1 = ks.createKnowledgeNode({
      type: "Concept",
      title: "N1",
      description: "",
      domains: ["domain.mathematics"],
      ontology_refs: [],
      properties: {},
      source_refs: [],
      evidence_refs: [],
    });
    const n2 = ks.createKnowledgeNode({
      type: "Concept",
      title: "N2",
      description: "",
      domains: ["domain.physics"],
      ontology_refs: [],
      properties: {},
      source_refs: [],
      evidence_refs: [],
    });
    ks.createKnowledgeEdge({
      source_node_id: n1.id,
      target_node_id: n2.id,
      relationship_type: "RELATED_TO",
      provenance: ["test"],
    });
    const q = ks.queryGraph({ domain: "domain.mathematics" });
    assert.ok((q as { nodes: unknown[] }).nodes.length >= 1);
    const path = ks.queryGraph({ pathFrom: n1.id, pathTo: n2.id });
    assert.deepEqual((path as { path: string[] }).path, [n1.id, n2.id]);
  });
});

describe("M3 research / evidence / verification / versioning", () => {
  it("source validation, DOI, duplicates, no fabricated consult", () => {
    const ks = KnowledgeService.inMemory("research");
    const s1 = ks.registerSource({
      title: "Introduction to Algorithms",
      authors: ["Cormen", "Leiserson", "Rivest", "Stein"],
      source_type: "academic_book",
      consulted: false,
      publication_date: "2009",
    });
    assert.equal(s1.consulted, false);
    assert.equal(s1.retrieved_at, null);
    const s2 = ks.registerSource({
      title: "Introduction to Algorithms",
      authors: ["Cormen", "Leiserson", "Rivest", "Stein"],
      source_type: "academic_book",
    });
    assert.equal(s1.source_id, s2.source_id);
    assert.throws(
      () =>
        registerSource(ks.store, {
          title: "Bad DOI",
          source_type: "peer_reviewed_paper",
          doi: "not-a-doi",
        }),
      SourceError
    );
  });

  it("evidence requires source/artifact; preserves conflicts", () => {
    const ks = KnowledgeService.inMemory("orchestrator");
    const claim = ks.proposeClaim({
      statement: "Merge sort average time is Θ(n log n)",
      domain: ["domain.computer_science"],
      claim_type: "algorithmic",
      author: "test",
    });
    assert.throws(
      () =>
        addEvidence(ks.store, {
          claim_id: claim.claim_id,
          evidence_type: "supporting",
          supporting_or_refuting: "supporting",
          excerpt_or_data_reference: "x",
        }),
      EvidenceError
    );
    const src = ks.registerSource({
      title: "CLRS",
      source_type: "academic_book",
      consulted: false,
    });
    ks.submitEvidence({
      claim_id: claim.claim_id,
      source_id: src.source_id,
      evidence_type: "supporting",
      supporting_or_refuting: "supporting",
      excerpt_or_data_reference: "Master theorem / recursion tree",
      limitations: ["Secondary textbook citation; not primary paper"],
    });
    ks.submitEvidence({
      claim_id: claim.claim_id,
      artifact_ref: "artifact://independent-run",
      evidence_type: "computational_reproduction",
      supporting_or_refuting: "refuting",
      excerpt_or_data_reference: "Counterexample for a different claim aspect",
    });
    const ev = ks.getEvidence(claim.claim_id);
    assert.ok(ev.length >= 2);
  });

  it("claim transitions; SUPPORTED needs evidence; disagreement preserved", () => {
    const ks = KnowledgeService.inMemory("fact_checker");
    // fact_checker cannot propose — use orchestrator for propose
    const orch = KnowledgeService.inMemory("orchestrator");
    // share store
    const shared = KnowledgeService.inMemory("orchestrator");
    const claim = shared.proposeClaim({
      statement: "Test claim",
      domain: ["domain.computer_science"],
      claim_type: "fact",
      author: "a",
    });
    assert.throws(
      () =>
        shared.submitReview(claim.claim_id, {
          reviewer_id: "r1",
          decision: "SUPPORTED",
          rationale: "no evidence yet",
          at: new Date().toISOString(),
        }),
      ClaimError
    );
    const src = shared.registerSource({
      title: "Ref",
      source_type: "reputable_reference_work",
    });
    shared.submitEvidence({
      claim_id: claim.claim_id,
      source_id: src.source_id,
      evidence_type: "supporting",
      supporting_or_refuting: "supporting",
      excerpt_or_data_reference: "supports",
    });
    shared.submitReview(claim.claim_id, {
      reviewer_id: "r1",
      decision: "SUPPORTED",
      rationale: "evidence present",
      at: new Date().toISOString(),
    });
    // second reviewer can disagree without overwrite
    shared.submitEvidence({
      claim_id: claim.claim_id,
      artifact_ref: "art://x",
      evidence_type: "refuting",
      supporting_or_refuting: "refuting",
      excerpt_or_data_reference: "counter",
      reviewer: "r2",
    });
    shared.submitReview(claim.claim_id, {
      reviewer_id: "r2",
      decision: "REFUTED",
      rationale: "found counter",
      at: new Date().toISOString(),
    });
    const c = shared.getClaim(claim.claim_id)!;
    assert.equal(c.status, "CONTESTED");
    assert.ok(c.reviewer_decisions.length >= 2);
    void orch;
    void ks;
  });

  it("immutable revisions and historical read", () => {
    const ks = KnowledgeService.inMemory("orchestrator");
    const claim = ks.proposeClaim({
      statement: "v1 statement",
      domain: ["domain.mathematics"],
      claim_type: "theorem",
      author: "author",
    });
    const hist = getHistory(ks.store, claim.claim_id);
    assert.ok(hist.length >= 1);
    const snap = readHistoricalState(ks.store, hist[0].revision_id);
    assert.equal((snap as { statement: string }).statement, "v1 statement");
  });
});

describe("M3 reasoning + integration", () => {
  it("cross-domain analogy labeled; path not causation", () => {
    const ks = KnowledgeService.inMemory("orchestrator");
    const n1 = ks.createKnowledgeNode({
      type: "Model",
      title: "Network",
      description: "graph model",
      domains: ["domain.computer_science"],
      ontology_refs: [],
      properties: {},
      source_refs: [],
      evidence_refs: [],
    });
    const n2 = ks.createKnowledgeNode({
      type: "Model",
      title: "Network",
      description: "neural",
      domains: ["domain.neuroscience"],
      ontology_refs: [],
      properties: {},
      source_refs: [],
      evidence_refs: [],
    });
    const shared = ks.reasonShared("domain.computer_science", "domain.neuroscience");
    assert.ok(shared.some((r) => r.labeled_as_analogy));
    ks.createKnowledgeEdge({
      source_node_id: n1.id,
      target_node_id: n2.id,
      relationship_type: "RELATED_TO",
      provenance: ["analogy_note"],
    });
    const path = ks.reasonPath(n1.id, n2.id);
    assert.equal(path.is_causal_claim, false);
    assert.ok(path.caveats.some((c) => /not proof of causation/i.test(c)));
  });

  it("permissions enforce role", () => {
    const edu = KnowledgeService.inMemory("educator");
    assert.throws(
      () =>
        edu.proposeClaim({
          statement: "x",
          domain: ["domain.physics"],
          claim_type: "fact",
          author: "e",
        }),
      PermissionError
    );
  });

  it("JSON persistence round-trip", () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "m3-know-"));
    const ks = new KnowledgeService({ dir, role: "admin", seed: true });
    ks.registerSource({ title: "Persist Test", source_type: "dataset" });
    ks.persist();
    const ks2 = new KnowledgeService({ dir, role: "educator", seed: false });
    assert.ok(ks2.searchSources("Persist").length >= 1);
  });

  it("M1/M2 compatibility still works", async () => {
    const reg = loadRegistry();
    assert.equal(reg.skills.length, 15);
    const { report } = await runOrchestrator(
      { objective: "Brief merge sort explanation", domain: "algorithm" },
      { forceSequential: true },
      reg
    );
    assert.ok(report.tasks.length >= 1);
  });
});
