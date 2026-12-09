import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { executeBubbleSort } from "./algorithms/bubbleSort.js";
import { executeBinarySearch } from "./algorithms/binarySearch.js";
import { getAlgorithmEngine, listAlgorithmEngines } from "./algorithms/registry.js";
import { inventorySummary } from "./inventory.js";
import { surveyPromptsChatCapabilities } from "./mcpCapabilities.js";
import {
  getKnowledgeObject,
  listKnowledgeObjects,
  searchKnowledgeObjects,
} from "./seed/catalog.js";
import { buildTeachingPlan } from "./teacher.js";
import { loadTaxonomy, listDomains, findTopicsByQuery } from "./taxonomy.js";
import { runEducationalKnowledgeWorkflow } from "./workflow.js";
import type { KnowledgeKind } from "./types.js";

describe("M30.1 knowledge taxonomy", () => {
  it("loads 12 data-driven domains from JSON", () => {
    const doc = loadTaxonomy(true);
    assert.equal(listDomains().length, 12);
    assert.ok(doc.disclaimer.toLowerCase().includes("extensible"));
    assert.equal(doc.domains[0]?.id, "cs-algorithms");
  });

  it("finds sorting topics by query", () => {
    const hits = findTopicsByQuery("sorting");
    assert.ok(hits.some((h) => h.topic.knowledgeObjectIds.includes("algo-bubble-sort")));
  });
});

describe("M30.1 knowledge kinds", () => {
  it("keeps algorithm distinct from concept", () => {
    const algo = getKnowledgeObject("algo-bubble-sort");
    const concept = getKnowledgeObject("concept-comparison-sort");
    assert.ok(algo);
    assert.ok(concept);
    const kinds = new Set<KnowledgeKind>(listKnowledgeObjects().map((o) => o.kind));
    assert.ok(kinds.has("algorithm"));
    assert.ok(kinds.has("concept"));
    assert.equal(algo!.kind, "algorithm");
    assert.equal(concept!.kind, "concept");
  });

  it("attaches non-AI provenance on bubble sort", () => {
    const algo = getKnowledgeObject("algo-bubble-sort");
    assert.ok(algo);
    assert.ok(algo!.evidence.length >= 1);
    for (const e of algo!.evidence) {
      assert.equal(e.isAiGenerated, false);
      assert.ok(e.retrievedAt);
      assert.ok(e.claimSupported);
    }
  });
});

describe("M30.1 bubble sort engine", () => {
  it("emits deterministic states and passes fixtures", () => {
    const a = executeBubbleSort({ array: [3, 2, 1] });
    const b = executeBubbleSort({ array: [3, 2, 1] });
    assert.equal(a.deterministic, true);
    assert.deepEqual(a.output, { array: [1, 2, 3] });
    assert.equal(a.fixturePass, true);
    assert.deepEqual(
      a.steps.map((s) => s.state.array),
      b.steps.map((s) => s.state.array)
    );
    assert.ok(a.steps.some((s) => s.label === "swap"));
  });

  it("rejects non-finite input (execution safety)", () => {
    assert.throws(() => executeBubbleSort({ array: [1, Number.NaN] }));
    assert.throws(() => executeBubbleSort({ array: Array.from({ length: 65 }, (_, i) => i) }));
  });

  it("runs seeded fixtures via engine registry", () => {
    const engine = getAlgorithmEngine("algo-bubble-sort");
    assert.ok(engine);
    const ko = getKnowledgeObject("algo-bubble-sort");
    assert.ok(ko && ko.kind === "algorithm");
    for (const fix of ko.testFixtures) {
      const result = engine!.execute(fix.input);
      assert.deepEqual(result.output, fix.expectedOutput);
      assert.equal(result.fixturePass, true);
    }
  });
});

describe("M30.1 binary search engine", () => {
  it("emits lo/mid/hi steps and finds the target", () => {
    const r = executeBinarySearch({
      array: [11, 18, 24, 37, 45, 58, 63, 79],
      target: 24,
    });
    assert.equal(r.deterministic, true);
    assert.equal(r.fixturePass, true);
    assert.deepEqual(r.output, { index: 2 });
    assert.ok(r.steps.some((s) => s.label === "setup"));
    assert.ok(r.steps.some((s) => s.label === "mid"));
    assert.ok(r.steps.some((s) => s.label === "found"));
    assert.ok(listAlgorithmEngines().some((e) => e.algorithmId === "algo-binary-search"));
  });

  it("rejects unsorted arrays", () => {
    assert.throws(() => executeBinarySearch({ array: [3, 1, 2], target: 1 }));
  });
});

describe("M30.1 teacher", () => {
  it("states known/assumed/simplified/uncertain/out-of-scope", () => {
    const ko = getKnowledgeObject("algo-bubble-sort")!;
    const plan = buildTeachingPlan(ko, "beginner");
    assert.ok(plan.whatIsKnown.length);
    assert.ok(plan.whatIsAssumed.length);
    assert.ok(plan.whatIsSimplified.length);
    assert.ok(plan.outOfScope.some((x) => /execution states/i.test(x)));
    assert.ok(plan.sourceIds.length);
  });
});

describe("M30.1 inventory honesty", () => {
  it("marks M4.2 domain viz as partial and keeps graph DB missing", () => {
    const { items, counts } = inventorySummary();
    assert.ok(counts.E >= 1);
    assert.ok(items.some((i) => i.id === "knowledge-graph-db" && i.status === "E"));
    assert.ok(items.some((i) => i.id === "scientific-simulation-kernel" && i.status === "C"));
    assert.ok(items.some((i) => i.id === "domain-visualization-engine" && i.status === "C"));
    assert.ok(items.some((i) => i.id === "epic-music-library" && i.status === "B"));
    assert.ok(items.some((i) => i.id === "agents-9" && i.status === "A"));
  });
});

describe("M30.1 educational workflow", () => {
  it("runs end-to-end without MCP requirement", async () => {
    const pkg = await runEducationalKnowledgeWorkflow({
      knowledgeObjectId: "algo-bubble-sort",
      level: "beginner",
      executionInput: { array: [4, 2, 3] },
      persist: true,
      mcpMock: true,
    });
    assert.equal(pkg.knowledgeObject.id, "algo-bubble-sort");
    assert.equal(pkg.mcp.requiredForBasicFlow, false);
    assert.ok(pkg.execution);
    assert.deepEqual(pkg.execution!.output, { array: [2, 3, 4] });
    assert.equal(pkg.videoCompat.canFeedFreeProduce, true);
    assert.ok(pkg.teachingPlan.explanation);
    assert.ok(pkg.honesty.notImplemented.includes("knowledge-graph-db"));
    assert.ok(pkg.honesty.inventoryOnlyModules.includes("domain-visualization-engine"));
  });

  it("resolves bubble sort from natural query", async () => {
    const hits = searchKnowledgeObjects("bubble");
    assert.ok(hits.some((h) => h.id === "algo-bubble-sort"));
    const pkg = await runEducationalKnowledgeWorkflow({
      query: "bubble sort",
      persist: false,
      mcpMock: true,
    });
    assert.equal(pkg.knowledgeObject.kind, "algorithm");
  });

  it("resolves merge sort engine + knowledge object from query", async () => {
    assert.ok(listAlgorithmEngines().some((e) => e.algorithmId === "algo-merge-sort"));
    const hits = searchKnowledgeObjects("merge sort");
    assert.ok(hits.some((h) => h.id === "algo-merge-sort"));
    const pkg = await runEducationalKnowledgeWorkflow({
      query: "merge sort",
      executionInput: { array: [38, 27, 43, 3, 9, 82, 10] },
      persist: false,
      mcpMock: true,
    });
    assert.equal(pkg.knowledgeObject.id, "algo-merge-sort");
    assert.ok(pkg.execution);
    assert.deepEqual((pkg.execution!.output as { array: number[] }).array, [
      3, 9, 10, 27, 38, 43, 82,
    ]);
    assert.equal(pkg.execution!.engineId, "exec-merge-sort-v1");
  });
});

describe("M30.1 MCP registry", () => {
  it("surveys capabilities with mock and forbids code execution", async () => {
    const survey = await surveyPromptsChatCapabilities({ mock: true });
    assert.equal(survey.requiredForBasicFlow, false);
    const code = survey.capabilities.find((c) => c.id === "mcp-code-exec");
    assert.ok(code);
    assert.equal(code!.status, "forbidden");
    assert.equal(code!.permission, "denied");
  });
});
