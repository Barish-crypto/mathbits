import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { buildMusicMotionSyncPlan, loadCachedBeatTimes } from "./musicMotionSync.js";

function fixtureCache(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "mb-beats-"));
  fs.writeFileSync(
    path.join(dir, "beats.json"),
    JSON.stringify({
      tracks: [
        {
          file: "pixabay_epic_adventure_645072.mp3",
          tempoBpm: 112.3,
          beatTimesSec: [0.5, 1.03, 1.57, 2.1, 2.64, 3.17, 3.71, 4.24],
        },
      ],
    })
  );
  return dir;
}

describe("beat cache motion sync (lane 9)", () => {
  it("matches a track by Pixabay id across root/pixabay aliases", () => {
    const dir = fixtureCache();
    const beats = loadCachedBeatTimes(
      path.join(dir, "pixabay", "pixabay_atlasaudio_adventure_epic_645072.mp3")
    );
    assert.equal(beats.length, 8);
    assert.equal(beats[0], 0.5);
  });

  it("returns [] for uncached tracks so RMS fallback applies", () => {
    const dir = fixtureCache();
    assert.deepEqual(loadCachedBeatTimes(path.join(dir, "unknown_track.mp3")), []);
  });

  it("builds a beat_cache plan aligning accents to beats", async () => {
    const dir = fixtureCache();
    const plan = await buildMusicMotionSyncPlan(
      path.join(dir, "pixabay_epic_adventure_645072.mp3"),
      [0, 3, 6]
    );
    assert.equal(plan.method, "beat_cache");
    assert.ok(plan.score > 0);
    assert.ok(plan.offsetSec >= 0 && plan.offsetSec <= 10);
  });
});

import { buildAccentVolumeFilter } from "./musicMotionSync.js";
describe("accent/payoff volume automation (lane 18 feedback)", () => {
  it("punches accents, dips before payoff, hits at payoff", () => {
    const f = buildAccentVolumeFilter([3, 6, 9], 22, 18);
    assert.match(f, /0\.18\*between\(t\\,2\.960\\,3\.140\)/);
    assert.match(f, /-0\.45\*between\(t\\,17\.350\\,17\.950\)/);
    assert.match(f, /0\.45\*between\(t\\,18\.000\\,18\.450\)/);
  });
  it("no payoff -> accents only, no dip/hit", () => {
    const f = buildAccentVolumeFilter([3], 22, null);
    assert.equal(f.includes("-0.45"), false);
  });
});
