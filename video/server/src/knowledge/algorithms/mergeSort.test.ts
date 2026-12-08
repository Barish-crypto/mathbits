import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  executeMergeSort,
  stableMergeCount,
  MERGE_SORT_DEMO_ARRAY,
  MERGE_SORT_ALGORITHM_ID,
} from "./mergeSort.js";
import { resolveAlgorithmIdFromTopic } from "./registry.js";
import { detectAlgorithmVizKind, mergeSortSteps } from "../../direction/algorithmViz.js";

describe("merge sort engine", () => {
  it("sorts demo array and preserves permutation", () => {
    const r = executeMergeSort({ array: [...MERGE_SORT_DEMO_ARRAY] });
    assert.equal(r.fixturePass, true);
    const out = (r.output as { array: number[] }).array;
    assert.deepEqual(out, [...MERGE_SORT_DEMO_ARRAY].sort((a, b) => a - b));
    assert.ok(r.steps.some((s) => s.label === "divide"));
    assert.ok(r.steps.some((s) => s.label === "merge_compare"));
    assert.ok(r.steps.some((s) => s.label === "done"));
  });

  it("does not invent final-merge comparison count for [2,4,5]x[0,1,3]", () => {
    const { result, comparisons } = stableMergeCount([2, 4, 5], [0, 1, 3]);
    assert.deepEqual(result, [0, 1, 2, 3, 4, 5]);
    assert.equal(comparisons, 4);
  });

  it("topic routes to merge_sort engine / viz kind", () => {
    assert.equal(resolveAlgorithmIdFromTopic("Merge Sort"), MERGE_SORT_ALGORITHM_ID);
    assert.equal(detectAlgorithmVizKind("Merge Sort — How Computers Sort Data"), "merge_sort");
    assert.equal(detectAlgorithmVizKind("Sắp xếp trộn"), "merge_sort");
  });

  it("emits VizFrame bars with Merge Sort labels", () => {
    const frames = mergeSortSteps([...MERGE_SORT_DEMO_ARRAY]);
    assert.ok(frames.length >= 10);
    assert.equal(frames[0]!.algoName, "Merge Sort");
    assert.equal(frames[frames.length - 1]!.label, "done");
  });
});
