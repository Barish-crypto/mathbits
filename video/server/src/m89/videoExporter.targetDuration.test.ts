import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { resolveExportSceneDurations } from "./videoExporter.js";
import type { M87ComposedExperience } from "../m87/types.js";

function fakeExperience(sceneDurations: number[]): M87ComposedExperience {
  return {
    scenes: sceneDurations.map((durationSec, i) => ({
      sceneId: `scene_${i}`,
      durationSec,
    })),
  } as unknown as M87ComposedExperience;
}

describe("M89 targetDurationSec scene duration resolution", () => {
  it("preserves the 6s per-scene default when no target is supplied", () => {
    const durs = resolveExportSceneDurations(fakeExperience([6, 6, 6]), {});
    assert.deepEqual(durs, [6, 6, 6]);
  });

  it("scales a 3-scene 18s experience up to 40s while preserving proportions", () => {
    const durs = resolveExportSceneDurations(fakeExperience([6, 6, 6]), { targetDurationSec: 40 });
    assert.equal(durs.length, 3);
    assert.ok(Math.abs(durs[0]! - 13.33) < 0.01);
    assert.ok(Math.abs(durs[1]! - 13.33) < 0.01);
    assert.ok(Math.abs(durs[2]! - 13.34) < 0.01);
    assert.ok(Math.abs(durs.reduce((a, b) => a + b, 0) - 40) < 0.01);
  });

  it("scales an uneven 3-scene experience proportionally", () => {
    const durs = resolveExportSceneDurations(fakeExperience([4, 8, 18]), { targetDurationSec: 30 });
    assert.ok(Math.abs(durs[0]! - 4) < 0.01);
    assert.ok(Math.abs(durs[1]! - 8) < 0.01);
    assert.ok(Math.abs(durs[2]! - 18) < 0.01);
  });

  it("does not let a tiny target produce sub-second scenes", () => {
    const durs = resolveExportSceneDurations(fakeExperience([6, 6, 6]), { targetDurationSec: 2 });
    assert.deepEqual(durs, [1.5, 1.5, 1.5]);
  });
});
