/**
 * Pure clamps for VP encode/mux — no ffmpeg required.
 */
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { clampVpEncodeFps, clampVpMusicVolume } from "./framesToMp4.js";

describe("framesToMp4 clamps", () => {
  it("clampVpEncodeFps rejects NaN/non-positive", () => {
    assert.equal(clampVpEncodeFps(24), 24);
    assert.equal(clampVpEncodeFps(30), 30);
    assert.equal(clampVpEncodeFps(Number.NaN), 24);
    assert.equal(clampVpEncodeFps(0), 24);
    assert.equal(clampVpEncodeFps(-1), 24);
    assert.equal(clampVpEncodeFps(undefined), 24);
  });

  it("clampVpMusicVolume rejects NaN and clamps range", () => {
    assert.equal(clampVpMusicVolume(0.12), 0.12);
    assert.equal(clampVpMusicVolume(Number.NaN), 0.12);
    assert.equal(clampVpMusicVolume(undefined), 0.12);
    assert.equal(clampVpMusicVolume(0), 0.02);
    assert.equal(clampVpMusicVolume(2), 1);
    assert.equal(clampVpMusicVolume(Number.POSITIVE_INFINITY), 0.12);
    assert.equal(clampVpMusicVolume(0.5, Number.NaN), 0.5);
    assert.equal(clampVpMusicVolume(undefined, Number.POSITIVE_INFINITY), 0.12);
  });
});
