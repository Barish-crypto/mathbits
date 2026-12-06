/**
 * Render job progress honesty — NaN must not surface to API/UI.
 */
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { normalizeRenderProgress } from "./renderJobManager.js";

describe("normalizeRenderProgress", () => {
  it("clamps finite progress", () => {
    assert.equal(normalizeRenderProgress(42), 42);
    assert.equal(normalizeRenderProgress(0), 0);
    assert.equal(normalizeRenderProgress(100), 100);
    assert.equal(normalizeRenderProgress(150), 100);
    assert.equal(normalizeRenderProgress(-5), 0);
  });

  it("rejects non-finite / non-number (Infinity survives || 0)", () => {
    assert.equal(Number.NaN || 0, 0); // NaN is falsy — || 0 happens to work
    assert.equal(Number.POSITIVE_INFINITY || 0, Number.POSITIVE_INFINITY);
    assert.equal(normalizeRenderProgress(Number.NaN), 0);
    assert.equal(normalizeRenderProgress(Number.POSITIVE_INFINITY), 0);
    assert.equal(normalizeRenderProgress(Number.NEGATIVE_INFINITY), 0);
    assert.equal(normalizeRenderProgress(undefined), 0);
    assert.equal(normalizeRenderProgress("50"), 0);
  });
});
