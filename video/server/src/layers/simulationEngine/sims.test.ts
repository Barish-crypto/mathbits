import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  hashKey,
  listSimulationIds,
  runSimulation,
  simulateHashMap,
  type SimKind,
} from "./sims.js";
import { detectAlgorithmVizKind, framesForTopic } from "../../direction/algorithmViz.js";

const ALL_KINDS: SimKind[] = [
  "hash_map",
  "linear_search",
  "big_o",
  "stack_queue",
  "sorting",
  "linked_list",
  "graph",
  "gradient",
  "recursion",
  "array",
  "generic",
];

describe("computational Simulation Engine", () => {
  it("registers deterministic sims for every non-engine kind", () => {
    assert.ok(listSimulationIds().length >= 10);
    for (const kind of ALL_KINDS) {
      const r = runSimulation(kind, { shotCount: 8, topic: "O(1) nghĩa là gì" });
      assert.equal(r.deterministic, true);
      assert.equal(r.kind, kind);
      assert.ok(r.frames.length >= 1, kind);
      assert.ok(r.frames.every((f) => Array.isArray(f.array)), kind);
      assert.ok(!r.frames.some((f) => /trước khi sort|sau khi sort/i.test(f.caption || "")), kind);
    }
  });

  it("hash map sim teaches put/get/collision with bucket layout", () => {
    const r = simulateHashMap(12);
    assert.equal(r.simId, "sim-hash-map-v1");
    assert.ok(r.frames.every((f) => f.layout === "buckets"));
    assert.ok(r.frames.every((f) => (f.buckets?.length || 0) >= 4));
    assert.ok(r.frames.some((f) => f.label === "put"));
    assert.ok(r.frames.some((f) => f.label === "get"));
    assert.ok(r.frames.some((f) => /hash|put|get|collision|Hash map/i.test(f.title)));
    assert.ok(!r.frames.some((f) => /unordered|ordered/i.test(f.title)));
    const slot = hashKey("user", 6);
    assert.ok(slot >= 0 && slot < 6);
  });

  it("framesForTopic(Hash map) uses hash_map buckets not sort bars", () => {
    const topic = "Hash map dùng để làm gì";
    assert.equal(detectAlgorithmVizKind(topic, "sorting"), "hash_map");
    const r = framesForTopic(topic, 8, "sorting");
    assert.equal(r.kind, "hash_map");
    assert.ok(r.frames.every((f) => f.layout === "buckets"));
    assert.ok(r.frames.every((f) => !/unordered|trước khi sort/i.test(`${f.title} ${f.caption}`)));
    assert.ok(r.frames.some((f) => (f.buckets || []).some((b) => b.entries.length > 0)));
  });
});
