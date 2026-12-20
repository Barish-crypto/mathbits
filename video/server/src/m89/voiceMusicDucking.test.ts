import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { buildVoiceMusicMixFilter, resolveViralBgmDuckVolume } from "./videoExporter.js";

describe("voice+music sidechain ducking (lane 9)", () => {
  it("ducks the bed from the voice sidechain, not a static volume", () => {
    const f = buildVoiceMusicMixFilter({
      contentFormat: "explainer",
      totalDurationSec: 90,
      fadeOutStartSec: 89.2,
      fadeOutDurSec: 0.8,
    });
    assert.match(f, /asplit=2\[vo\]\[sc\]/);
    assert.match(f, /\[bgm0\]\[sc\]sidechaincompress=threshold=0\.022:ratio=12/);
    assert.match(f, /\[bgm\]\[vo\]amix=inputs=2/);
    assert.match(f, /afade=t=in:st=0:d=0\.35/);
    assert.match(f, /apad=whole_dur=90\.000/);
  });

  it("bed base level is livelier than the old static duck, capped", () => {
    const f = buildVoiceMusicMixFilter({
      contentFormat: "quiz_reveal",
      totalDurationSec: 22,
      fadeOutStartSec: 21.2,
      fadeOutDurSec: 0.8,
    });
    const m = f.match(/\[0:a\]volume=([0-9.]+)/);
    assert.ok(m);
    const base = Number(m[1]);
    assert.ok(base > resolveViralBgmDuckVolume("quiz_reveal"));
    assert.ok(base <= 0.45);
  });

  it("includes the sfx branch when present", () => {
    const f = buildVoiceMusicMixFilter({
      totalDurationSec: 30,
      fadeOutStartSec: 29.2,
      fadeOutDurSec: 0.8,
      sfxFilter: "sine=frequency=880:duration=0.08[sfx]",
    });
    assert.match(f, /\[bgm\]\[vo\]\[sfx\]amix=inputs=3/);
  });
});

import { buildTransitionSfxFilter } from "./videoExporter.js";
describe("payoff hit sfx (lane 9, vượt v3)", () => {
  it("adds sub+ding hit at payoff second", () => {
    const f = buildTransitionSfxFilter([3, 3, 3, 3], { payoffSec: 9 });
    assert.ok(f);
    assert.match(f, /frequency=58/);
    assert.match(f, /frequency=1320/);
    assert.match(f, /adelay=9000\|9000/);
  });
  it("no payoff -> no hit branches", () => {
    const f = buildTransitionSfxFilter([3, 3], {});
    assert.ok(f);
    assert.equal(f.includes("frequency=58"), false);
  });
});
