import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  buildSimpleVoiceMusicMix,
  buildVoiceMusicMixFilter,
  burnInSubtitleStyle,
} from "./audioMix.js";
import { MUSIC_TAIL_MAX_SEC, voiceMusicTailSec } from "../audio/audioMixEngine.js";

describe("audioMix", () => {
  it("builds sidechain ducking filter by default", () => {
    const f = buildVoiceMusicMixFilter({ musicVolume: 0.07, duckUnderVoice: true });
    assert.match(f, /sidechaincompress/);
    assert.match(f, /asplit=2/);
    assert.match(f, /\[aout\]/);
    assert.match(f, /volume=0\.070/);
    assert.match(f, /threshold=0\.022/);
    assert.match(f, /ratio=14/);
    assert.match(f, /duration=first/);
  });

  it("falls back to volume-only mix when ducking disabled", () => {
    const f = buildVoiceMusicMixFilter({ musicVolume: 0.1, duckUnderVoice: false });
    assert.equal(f.includes("sidechaincompress"), false);
    assert.match(f, /volume=0\.100/);
    assert.match(f, /amix=inputs=2/);
  });

  it("exposes readable burn-in caption style", () => {
    const s = burnInSubtitleStyle();
    assert.match(s, /FontSize=12/);
    assert.match(s, /Alignment=2/);
    assert.match(s, /MarginV=48/);
    // A 26-char caption line must fit the burn-in width (≈0.43 em per VN glyph, 384-wide script).
    const font = Number(/FontSize=(\d+)/.exec(s)![1]);
    const margin = Number(/MarginL=(\d+)/.exec(s)![1]);
    const lineWidth = 26 * 0.43 * font * (1080 / 288) / (1080 / 384);
    assert.ok(lineWidth <= 384 - 2 * margin, `line ${lineWidth.toFixed(0)} vs usable ${384 - 2 * margin}`);
  });

  it("soft-trims voice when timelineSec shorter than voice", () => {
    const f = buildVoiceMusicMixFilter({
      musicVolume: 0.07,
      duckUnderVoice: true,
      voiceDurationSec: 18,
      timelineSec: 15,
    });
    assert.match(f, /atrim=0:15/);
    assert.match(f, /afade=t=out/);
    assert.match(f, /loudnorm/);
  });

  it("voice shorter than timeline: bed capped to ≤1s tail, never extended to timeline", () => {
    const f = buildVoiceMusicMixFilter({
      musicVolume: 0.07,
      duckUnderVoice: true,
      voiceDurationSec: 11.4,
      timelineSec: 15,
    });
    // voice ends naturally (no voice atrim/fade), bed trimmed to voice+1s only
    assert.equal(/\[1:a\][^;]*atrim/.test(f), false);
    assert.match(f, /\[2:a\][^;]*atrim=0:12\.400/);
    assert.equal(/atrim=0:15/.test(f), false);
    assert.match(f, /amix=inputs=2:duration=longest/);
    assert.doesNotMatch(f, /apad|aevalsrc|anullsrc/);
    // final fade anchored at voice+tail (12.4), not at timeline
    assert.match(f, /afade=t=out:st=11\.80/);
  });

  it("voice just under timeline: tail only fills the real gap (≤1s)", () => {
    const f = buildVoiceMusicMixFilter({
      voiceDurationSec: 14.4,
      timelineSec: 15,
      duckUnderVoice: false,
    });
    assert.match(f, /\[2:a\][^;]*atrim=0:15\.000/);
    assert.match(f, /duration=longest/);
    assert.equal(voiceMusicTailSec(14.4, 15) <= MUSIC_TAIL_MAX_SEC, true);
    assert.equal(voiceMusicTailSec(11.4, 15), 1);
    assert.ok(Math.abs(voiceMusicTailSec(14.4, 15) - 0.6) < 1e-9);
    assert.equal(voiceMusicTailSec(15, 15), 0);
    assert.equal(voiceMusicTailSec(18, 15), 0);
    assert.equal(voiceMusicTailSec(0, 15), 0);
  });

  it("voice shorter than timeline: simple fallback mix also caps tail at 1s", () => {
    const f = buildSimpleVoiceMusicMix({
      voiceDurationSec: 11.4,
      timelineSec: 15,
    });
    assert.match(f, /atrim=0:12\.400/);
    assert.match(f, /duration=longest/);
    assert.equal(/atrim=0:15/.test(f), false);
  });

  it("builds advanced loudnorm mix by default", () => {
    const f = buildVoiceMusicMixFilter({
      musicVolume: 0.07,
      duckUnderVoice: true,
      voiceDurationSec: 20,
    });
    assert.match(f, /loudnorm/);
    assert.match(f, /alimiter/);
    assert.match(f, /sidechaincompress/);
    assert.match(f, /threshold=0\.022/);
  });
});
