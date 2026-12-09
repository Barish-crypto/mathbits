import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, it } from "node:test";
import {
  motionAccentTimes,
  pickMusicStartOffset,
  scoreMusicOffset,
  renderMotionSyncedMusic,
} from "./musicMotionSync.js";
import { renderMoodMusic } from "./musicLibrary.js";

describe("musicMotionSync", () => {
  it("builds accents from shot durations including mid-shot hits", () => {
    const accents = motionAccentTimes([4, 5, 6], 15);
    assert.ok(accents.includes(0));
    assert.ok(accents.some((a) => Math.abs(a - 4) < 0.01));
    assert.ok(accents.some((a) => Math.abs(a - 9) < 0.01));
    assert.ok(accents.length >= 4);
  });

  it("falls back to teaching pulse grid for a single long board", () => {
    const accents = motionAccentTimes([20], 20);
    assert.ok(accents.length >= 5);
    assert.equal(accents[0], 0);
  });

  it("scores offsets higher when peaks align with accents", () => {
    const peaks = [1.0, 2.7, 4.4, 6.1];
    const accents = [0, 1.7, 3.4];
    const good = scoreMusicOffset(peaks, accents, 1.0);
    const bad = scoreMusicOffset(peaks, accents, 0.35);
    assert.ok(good > bad);
  });

  it("pickMusicStartOffset finds near-aligning offset", () => {
    const peaks = [2.0, 3.7, 5.4, 7.1];
    const accents = [0, 1.7, 3.4];
    const { offsetSec, score } = pickMusicStartOffset(peaks, accents, {
      maxOffsetSec: 4,
      stepSec: 0.05,
    });
    assert.ok(score > 0.3);
    assert.ok(Math.abs(offsetSec - 2.0) <= 0.15);
  });

  it("renders motion-synced bed from a real source mp3", async () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "m-sync-"));
    const src = path.join(tmp, "src.mp3");
    const out = path.join(tmp, "synced.mp3");
    await renderMoodMusic(src, "epic_trend", 8);
    const accents = motionAccentTimes([2.5, 2.5, 3], 8);
    const r = await renderMotionSyncedMusic(src, out, 8, accents);
    assert.ok(fs.existsSync(r.localPath));
    assert.ok(fs.statSync(r.localPath).size > 5_000);
    assert.ok(Array.isArray(r.plan.accentSec));
    assert.ok(r.plan.accentSec.length >= 2);
  });
});
