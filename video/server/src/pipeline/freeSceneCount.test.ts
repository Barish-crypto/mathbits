/**
 * Free-produce scene count clamp — no DB/ffmpeg.
 */
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { clampFreeSceneCount } from "./freeProductionPipeline.js";

describe("clampFreeSceneCount", () => {
  it("keeps finite in-range values", () => {
    assert.equal(clampFreeSceneCount(3), 3);
    assert.equal(clampFreeSceneCount(2), 2);
    assert.equal(clampFreeSceneCount(6), 6);
  });

  it("rejects NaN and clamps bounds", () => {
    assert.equal(clampFreeSceneCount(Number.NaN), 3);
    assert.equal(clampFreeSceneCount(undefined), 3);
    assert.equal(clampFreeSceneCount(0), 3);
    assert.equal(clampFreeSceneCount(1), 2);
    assert.equal(clampFreeSceneCount(99), 6);
  });
});
