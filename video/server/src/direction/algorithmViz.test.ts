import assert from "node:assert/strict";
import { describe, it } from "node:test";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  buildArrayBarsLavfi,
  detectAlgorithmVizKind,
  framesForTopic,
  sampleBubbleSortFrames,
  attachAlgorithmVisuals,
} from "./algorithmViz.js";
import { executeBubbleSort } from "../knowledge/algorithms/bubbleSort.js";

describe("algorithmViz", () => {
  it("detects bubble sort and samples real execution states", () => {
    assert.equal(detectAlgorithmVizKind("Merge Sort vs Bubble Sort", "sorting"), "sorting");
    assert.equal(detectAlgorithmVizKind("Bubble Sort hoạt động thế nào", "sorting"), "bubble_sort");
    const frames = sampleBubbleSortFrames(5, [4, 2, 3]);
    assert.equal(frames.length, 5);
    assert.equal(frames[0]!.label, "initial");
    assert.equal(frames[frames.length - 1]!.label, "done");
    assert.deepEqual(frames[frames.length - 1]!.array, [2, 3, 4]);
    const full = executeBubbleSort({ array: [4, 2, 3] });
    assert.ok(full.steps.length >= frames.length);
  });

  it("framesForTopic uses the bubble-sort engine id", () => {
    const r = framesForTopic("Bubble Sort hoạt động thế nào", 4, "sorting");
    assert.equal(r.kind, "bubble_sort");
    assert.equal(r.engineId, "exec-bubble-sort-v1");
    assert.ok(r.frames.every((f) => f.array.length === 5));
  });

  it("builds lavfi bars that highlight compare indexes", () => {
    const vf = buildArrayBarsLavfi(1080, 1920, {
      array: [5, 2, 8],
      highlight: [0, 1],
      title: "swap",
    });
    assert.match(vf, /drawbox/);
    assert.match(vf, /0xe9c46a/);
    assert.match(vf, /0x2a9d8f/);
  });

  it("attachAlgorithmVisuals writes per-shot algo PNGs for MathBits", async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "algo-viz-"));
    try {
      const shots = [1, 2, 3].map((i) => ({
        shotId: `shot-${i}`,
        index: i - 1,
        startSec: (i - 1) * 2,
        durationSec: 2,
        narrativePurpose: i === 1 ? ("hook" as const) : ("explanation" as const),
        shotType: "medium" as const,
        cameraMovement: "push_in" as const,
        subject: "x",
        subjectAction: "y",
        environment: "z",
        composition: "centered" as const,
        depthOfField: "medium" as const,
        colorPalette: ["teal"],
        lighting: "day" as const,
        transitionIn: "cut" as const,
        visualAssets: [] as [],
        continuityReferences: [] as string[],
        productionMode: "2d_composition" as const,
        focalLengthMm: 35,
      }));
      const attached = await attachAlgorithmVisuals(shots as never, dir, {
        topic: "Bubble Sort hoạt động thế nào",
        brandId: "xam-nhung-co-tam",
        nicheId: "sorting",
      });
      assert.ok(attached);
      assert.equal(attached!.kind, "bubble_sort");
      assert.equal(attached!.engineId, "exec-bubble-sort-v1");
      assert.equal(attached!.shots.length, 3);
      for (const s of attached!.shots) {
        const asset = s.visualAssets[0]!;
        assert.equal(asset.provider, "algorithm_viz");
        assert.ok(fs.existsSync(asset.localPath));
        assert.ok(fs.statSync(asset.localPath).size > 1000);
        assert.equal(s.alignment?.method, "procedural_by_construction");
        assert.ok((s.alignment?.score || 0) >= 0.9);
      }
      assert.ok(fs.existsSync(path.join(dir, "algorithm_viz.json")));
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
});
