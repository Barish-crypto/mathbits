import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { buildVoiceMusicMixFilter, burnInSubtitleStyle } from "./audioMix.js";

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
    assert.match(s, /FontSize=14/);
    assert.match(s, /Alignment=2/);
    assert.match(s, /MarginV=48/);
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
