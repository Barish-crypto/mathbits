import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { kenBurnsZoompan } from "./ffmpegRenderer.js";

describe("kenBurnsZoompan", () => {
  it("never emits NaN frame/fps dimensions", () => {
    const z = kenBurnsZoompan("zoom_in", Number.NaN, Number.NaN, Number.NaN, Number.NaN);
    assert.match(z, /d=60/); // 2s * 30fps default
    assert.match(z, /s=1080x1920/);
    assert.match(z, /fps=30/);
    assert.equal(/NaN/.test(z), false);
  });
});
