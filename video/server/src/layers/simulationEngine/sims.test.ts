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

  it("BFS/DFS topics win over stack/queue keyword collisions", () => {
    assert.equal(detectAlgorithmVizKind("BFS queue vs DFS stack — thứ tự thăm cây A-E"), "graph");
    assert.equal(detectAlgorithmVizKind("So sánh BFS FIFO và DFS LIFO trên cây A-E"), "graph");
    assert.equal(detectAlgorithmVizKind("Stack vs Queue cơ bản"), "stack_queue");
  });

  it("BFS vs DFS uses graph layout with both traversals — never binary_search board", () => {
    const topic = "BFS vs DFS";
    assert.equal(detectAlgorithmVizKind(topic), "graph");
    const r = framesForTopic(topic, 24);
    assert.equal(r.kind, "graph");
    assert.ok(r.frames.every((f) => f.layout === "graph"));
    assert.ok(r.frames.some((f) => f.algoName === "BFS"));
    assert.ok(r.frames.some((f) => f.algoName === "DFS"));
    assert.ok(r.frames.every((f) => !/binary_search|Binary Search/i.test(`${f.algoName} ${f.title}`)));
    assert.ok(r.frames.some((f) => /đã thăm/i.test(f.status || "")));
    assert.ok(r.frames.some((f) => /hàng đợi|ngăn xếp/i.test(f.caption || "")));
  });

  it("job-free-1796770062179: BFS vs DFS keeps unique teaching keys (no densify triplicate)", () => {
    const sim = runSimulation("graph", { shotCount: 36, topic: "BFS vs DFS khác nhau thế nào" });
    assert.match(sim.simId, /bfs-dfs-v3/);
    assert.equal(sim.frames.length, 12);
    const signatures = sim.frames.map(
      (f) => `${f.algoName}|${f.status}|${f.caption}|${(f.highlight || []).join(",")}`
    );
    assert.equal(new Set(signatures).size, signatures.length, "every graph key must be unique");
    // Adjacent keys must differ visually (highlight or status) so morph is not a freeze pad.
    for (let i = 1; i < sim.frames.length; i++) {
      const a = sim.frames[i - 1]!;
      const b = sim.frames[i]!;
      const sameHighlight =
        JSON.stringify(a.highlight || []) === JSON.stringify(b.highlight || []);
      const sameStatus = (a.status || "") === (b.status || "");
      const sameCaption = (a.caption || "") === (b.caption || "");
      assert.ok(!(sameHighlight && sameStatus && sameCaption), `duplicate pad at ${i}`);
    }
  });

  it("graphs-ml niche does not force Gradient/Recursion onto BFS board", () => {
    assert.equal(detectAlgorithmVizKind("Gradient Descent là gì", "graphs-ml"), "gradient");
    assert.equal(detectAlgorithmVizKind("Recursion giải thích dễ", "graphs-ml"), "recursion");
    assert.equal(detectAlgorithmVizKind("BFS vs DFS", "graphs-ml"), "graph");
    assert.equal(framesForTopic("Gradient Descent là gì", 8, "graphs-ml").kind, "gradient");
    assert.equal(framesForTopic("Recursion giải thích dễ", 8, "graphs-ml").kind, "recursion");
  });

  it("Gradient Descent uses loss-landscape bars — never BFS/binary_search board", () => {
    const topic = "Gradient Descent là gì";
    const r = framesForTopic(topic, 16, "graphs-ml");
    assert.equal(r.kind, "gradient");
    assert.ok(r.frames.every((f) => f.layout === "bars"));
    assert.ok(r.frames.every((f) => f.algoName === "Gradient Descent"));
    assert.ok(r.frames.every((f) => (f.array?.length || 0) >= 7));
    assert.ok(r.frames.every((f) => typeof f.cursorX === "number"));
    assert.ok(r.frames.some((f) => (f.cursorX || 0) > 3.2));
    assert.ok(r.frames.some((f) => (f.cursorX || 9) < 3.2));
    assert.ok(r.frames.some((f) => /loss|grad|đáy|Trượt|truot/i.test(`${f.title} ${f.caption}`)));
    assert.ok(r.frames.every((f) => !/BFS|DFS|binary_search|Binary Search/i.test(`${f.algoName} ${f.title}`)));
    const sim = runSimulation("gradient", { shotCount: 12, topic });
    assert.equal(sim.simId, "sim-gradient-v3");
    assert.ok(sim.frames.some((f) => f.label === "done"));
  });

  it("Stack/LinkedList/Recursion/BigO cells never claim Binary Search identity", () => {
    for (const topic of [
      "Stack vs Queue",
      "Linked list vs array",
      "Recursion giải thích dễ",
      "O(1) nghĩa là gì",
    ]) {
      const r = framesForTopic(topic, 12);
      assert.ok(r.frames.length >= 1, topic);
      assert.ok(
        r.frames.every((f) => !/^Binary Search$/i.test(String(f.algoName || ""))),
        topic
      );
      if (topic.startsWith("Stack")) {
        assert.ok(r.frames.some((f) => f.algoName === "Stack"));
        assert.ok(r.frames.some((f) => f.algoName === "Queue"));
      }
      if (topic.startsWith("Linked")) {
        assert.ok(r.frames.some((f) => f.algoName === "Linked List"));
        assert.ok(r.frames.some((f) => f.algoName === "Array"));
      }
    }
  });
});
