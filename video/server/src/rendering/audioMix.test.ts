import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { buildVoiceMusicMixFilter, burnInSubtitleStyle } from "./audioMix.js";

describe("audioMix", () => {
  it("builds sidechain ducking filter by default", () => {
    const f = buildVoiceMusicMixFilter({ musicVolume: 0.14, duckUnderVoice: true });
    assert.match(f, /sidechaincompress/);
    assert.match(f, /asplit=2/);
    assert.match(f, /\[aout\]/);
    assert.match(f, /volume=0\.140/);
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
    assert.match(s, /FontSize=22/);
    assert.match(s, /Alignment=2/);
    assert.match(s, /MarginV=140/);
  });
});
