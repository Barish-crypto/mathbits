import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  executeMergeSort,
  stableMergeCount,
  MERGE_SORT_DEMO_ARRAY,
} from "./mergeSort.js";
import { mergeSortSteps } from "../../direction/algorithmViz.js";

describe("merge sort timeline repair invariants", () => {
  it("demo sorts to expected permutation with divide+merge labels", () => {
    const r = executeMergeSort({ array: [...MERGE_SORT_DEMO_ARRAY] });
    assert.equal(r.fixturePass, true);
    assert.deepEqual((r.output as { array: number[] }).array, [3, 9, 10, 27, 38, 43, 82]);
    const labels = new Set(r.steps.map((s) => s.label));
    assert.ok(labels.has("divide"));
    assert.ok(labels.has("merge_compare"));
    assert.ok(labels.has("done"));
  });

  it("VizFrame sequence starts unsorted and ends sorted — no wrap", () => {
    const frames = mergeSortSteps([...MERGE_SORT_DEMO_ARRAY]);
    assert.deepEqual(frames[0]!.array, [...MERGE_SORT_DEMO_ARRAY]);
    assert.deepEqual(frames[frames.length - 1]!.array, [3, 9, 10, 27, 38, 43, 82]);
    assert.equal(frames[frames.length - 1]!.label, "done");
    assert.notDeepEqual(frames[0]!.array, frames[frames.length - 1]!.array);
  });

  it("independent example merge stays at 4 comparisons", () => {
    assert.equal(stableMergeCount([2, 4, 5], [0, 1, 3]).comparisons, 4);
  });
});
