/**
 * VP pipeline hook geometry — NaN opts fall back without running studio.
 */
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { normalizeVirtualStudioPipelineGeometry } from "./pipelineHook.js";

describe("normalizeVirtualStudioPipelineGeometry", () => {
  it("keeps finite values", () => {
    const g = normalizeVirtualStudioPipelineGeometry({
      durationSec: 12,
      fps: 30,
      width: 720,
      height: 1280,
    });
    assert.equal(g.durationSec, 12);
    assert.equal(g.fps, 30);
    assert.equal(g.width, 720);
    assert.equal(g.height, 1280);
  });

  it("rejects NaN duration/fps/dims", () => {
    const g = normalizeVirtualStudioPipelineGeometry({
      durationSec: Number.NaN,
      fps: Number.NaN,
      width: Number.NaN,
      height: Number.NaN,
    });
    assert.equal(g.durationSec, 6);
    assert.equal(g.fps, 24);
    assert.equal(g.width, 540);
    assert.equal(g.height, 960);
  });
});
