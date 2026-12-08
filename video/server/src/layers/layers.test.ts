import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { layerManifest } from "./types.js";
import {
  executeBinarySearch,
  getAlgorithmEngine,
  listAlgorithmEngines,
  BINARY_SEARCH_DEMO_ARRAY,
  BINARY_SEARCH_DEMO_TARGET,
} from "./algorithmEngine/index.js";
import { listSimulationIds, runSimulation, vizFrameAt } from "./simulationEngine/index.js";
import { binarySearchSteps } from "../direction/algorithmViz.js";

describe("five-layer MathBits stack", () => {
  it("exposes all five layers in the manifest", () => {
    const m = layerManifest();
    assert.equal(m.version, "layers-1.0.0");
    assert.equal(Object.keys(m.layers).length, 5);
    assert.equal(m.layers.algorithm.status, "live");
    assert.equal(m.layers.simulation.status, "live");
    assert.equal(m.layers.rendering.status, "partial");
    assert.equal(m.layers.virtual_camera.status, "live");
    assert.equal(m.layers.learning_export.status, "partial");
  });

  it("Algorithm Engine + Simulation share Binary Search steps", () => {
    assert.ok(getAlgorithmEngine("algo-binary-search"));
    assert.ok(listAlgorithmEngines().length >= 2);
    const exec = executeBinarySearch({
      array: [...BINARY_SEARCH_DEMO_ARRAY],
      target: BINARY_SEARCH_DEMO_TARGET,
    });
    const boards = binarySearchSteps([...BINARY_SEARCH_DEMO_ARRAY], BINARY_SEARCH_DEMO_TARGET);
    assert.equal(boards.length, exec.steps.length);
    assert.equal(boards[0]?.label, "setup");
    assert.equal(boards[boards.length - 1]?.label, "found");
    const mid = vizFrameAt(boards, 0.5);
    assert.ok(mid.markers?.lo != null || mid.markers?.mid != null);
  });

  it("Simulation Engine covers hash_map computationally", () => {
    assert.ok(listSimulationIds().includes("sim-hash-map-v1"));
    const sim = runSimulation("hash_map", { shotCount: 10 });
    assert.equal(sim.deterministic, true);
    assert.ok(sim.frames.every((f) => f.layout === "buckets"));
  });
});
