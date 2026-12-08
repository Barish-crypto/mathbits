/**
 * M3 acceptance — Merge Sort knowledge package must satisfy all 7 criteria.
 */
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { KnowledgeStore, getHistory } from "../src/knowledge/index.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const PKG = path.join(ROOT, "data", "knowledge", "merge-sort-package");
const RETRIEVED = path.join(PKG, "retrieved");
const MANIFEST = path.join(PKG, "package-manifest.json");
const STORE = path.join(PKG, "knowledge-store.json");

const REQUIRED_CONCEPTS = ["Merge Sort", "Divide and Conquer", "Recursion"];
const REQUIRED_URLS = [
  "https://en.wikipedia.org/wiki/Merge_sort",
  "https://courses.csail.mit.edu/6.006/spring11/rec/rec08.pdf",
  "https://people.seas.harvard.edu/~cs125/fall16/lec4.pdf",
];

describe("M3 acceptance Merge Sort package", () => {
  it("artifacts exist on disk", () => {
    assert.ok(fs.existsSync(STORE), "knowledge-store.json");
    assert.ok(fs.existsSync(MANIFEST), "package-manifest.json");
    assert.ok(fs.existsSync(path.join(PKG, "PACKAGE.md")), "PACKAGE.md");
    for (const f of [
      "wikipedia-merge-sort.md",
      "mit-6.006-rec08.md",
      "harvard-cs125-lec4.md",
    ]) {
      const p = path.join(RETRIEVED, f);
      assert.ok(fs.existsSync(p), f);
      assert.ok(fs.statSync(p).size > 500, `${f} non-trivial`);
    }
  });

  it("1. Concepts include Merge Sort, Divide and Conquer, Recursion", () => {
    const store = new KnowledgeStore(PKG);
    const titles = store.snapshot.nodes.map((n) => n.title);
    for (const t of REQUIRED_CONCEPTS) {
      assert.ok(titles.includes(t), `missing concept ${t}`);
    }
  });

  it("2. Sources are real URLs, consulted, with local retrieved copies", () => {
    const store = new KnowledgeStore(PKG);
    const consulted = store.snapshot.sources.filter((s) => s.consulted);
    assert.ok(consulted.length >= 3);
    for (const url of REQUIRED_URLS) {
      const src = consulted.find((s) => s.url === url);
      assert.ok(src, `missing retrieved source ${url}`);
      assert.ok(src.retrieved_at, "retrieved_at set");
      const local = src.metadata?.local_copy as string | undefined;
      assert.ok(local, "local_copy metadata");
      assert.ok(fs.existsSync(path.join(PKG, local)), `local file ${local}`);
    }
  });

  it("3. Claims cover complexity, stability, and operating principle", () => {
    const store = new KnowledgeStore(PKG);
    const stmts = store.snapshot.claims.map((c) => c.statement.toLowerCase());
    assert.ok(stmts.some((s) => s.includes("o(n log n)") || s.includes("t(n)=2t(n/2)")));
    assert.ok(stmts.some((s) => s.includes("stable")));
    assert.ok(
      stmts.some(
        (s) => s.includes("dividing") || s.includes("recursively") || s.includes("merging")
      )
    );
  });

  it("4. Evidence includes mathematical and computational records", () => {
    const store = new KnowledgeStore(PKG);
    assert.ok(store.snapshot.evidence.length >= 5);
    const types = new Set(store.snapshot.evidence.map((e) => e.evidence_type));
    assert.ok(types.has("mathematical_proof"));
    assert.ok(types.has("computational_reproduction"));
    for (const e of store.snapshot.evidence) {
      assert.ok(e.source_id || e.artifact_ref);
      assert.ok(e.excerpt_or_data_reference.trim().length > 0);
    }
  });

  it("5. Relationships link Merge Sort to recursion and complexity", () => {
    const store = new KnowledgeStore(PKG);
    const edges = store.snapshot.edges;
    assert.ok(
      edges.some(
        (e) =>
          e.source_node_id === "concept.merge_sort" &&
          e.target_node_id === "concept.recursion" &&
          e.relationship_type === "DEPENDS_ON"
      )
    );
    assert.ok(
      edges.some(
        (e) =>
          e.source_node_id === "concept.merge_sort" &&
          e.target_node_id === "concept.complexity_analysis" &&
          e.relationship_type === "MEASURED_BY"
      )
    );
    assert.ok(
      edges.some(
        (e) =>
          e.source_node_id === "concept.merge_sort" &&
          e.target_node_id === "concept.divide_and_conquer"
      )
    );
  });

  it("6. Verification retains SUPPORTED conclusions and CONTESTED debate", () => {
    const store = new KnowledgeStore(PKG);
    const supported = store.snapshot.claims.filter((c) => c.status === "SUPPORTED");
    const contested = store.snapshot.claims.filter((c) => c.status === "CONTESTED");
    assert.ok(supported.length >= 3, "at least 3 supported claims");
    assert.equal(contested.length, 1, "HUD comparison claim contested");
    const hud = contested[0];
    assert.ok(hud.supporting_evidence.length >= 1);
    assert.ok(hud.refuting_evidence.length >= 1);
    assert.ok(hud.reviewer_decisions.length >= 1);
  });

  it("7. Versioning stores change history with reasons", () => {
    const store = new KnowledgeStore(PKG);
    const complexity = store.snapshot.claims.find((c) =>
      c.statement.toLowerCase().includes("o(n log n)")
    );
    assert.ok(complexity);
    const hist = getHistory(store, complexity!.claim_id);
    assert.ok(hist.length >= 3);
    assert.ok(hist.every((r) => r.change_description && r.author && r.timestamp));
    assert.ok(
      hist.some((r) => /clarif|educator|wording/i.test(r.change_description)),
      "clarification revision present"
    );
    assert.ok(complexity!.version >= 3);
  });

  it("manifest matches store criteria checklist", () => {
    const manifest = JSON.parse(fs.readFileSync(MANIFEST, "utf8"));
    assert.equal(manifest.package_id, "knowledge.merge_sort.v1");
    assert.ok(manifest.criteria["1_concepts"].includes("Recursion"));
    assert.ok(manifest.criteria["2_sources_retrieved"].length >= 3);
    assert.ok(manifest.criteria["6_verification"].contested.length >= 1);
    assert.equal(manifest.criteria["6_verification"].independent_merge.comparisons, 4);
    assert.ok(manifest.criteria["7_versioning"].revision_count >= 3);
  });
});
