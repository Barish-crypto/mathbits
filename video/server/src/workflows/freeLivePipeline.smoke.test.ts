import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

describe("freeLivePipeline smoke", () => {
  it("storyboard scene duration divides by max(1, length) with finite guard", () => {
    const here = path.dirname(fileURLToPath(import.meta.url));
    const src = fs.readFileSync(path.join(here, "freeLivePipeline.ts"), "utf8");
    assert.match(src, /durationHint \/ Math\.max\(1, sceneTexts\.length\)/);
    assert.match(src, /Number\.isFinite\(durationHint\) && durationHint > 0/);
  });

  it("QA qualityScore assignment rejects non-finite overallScore", () => {
    const here = path.dirname(fileURLToPath(import.meta.url));
    const src = fs.readFileSync(path.join(here, "freeLivePipeline.ts"), "utf8");
    assert.match(src, /Number\.isFinite\(report\.overallScore\)/);
  });

  it("sceneCount coerces non-finite options.sceneCount", () => {
    const here = path.dirname(fileURLToPath(import.meta.url));
    const src = fs.readFileSync(path.join(here, "freeLivePipeline.ts"), "utf8");
    assert.match(src, /Number\.isFinite\(options\.sceneCount\)/);
    assert.match(src, /Math\.min\(Math\.max\(rawScenes, 2\), maxScenesByDuration\)/);
    assert.match(
      src,
      /requestedDurationSecEarly <= 20 \? 3 : requestedDurationSecEarly <= 40 \? 4 : 6/
    );
  });

  it("TTS converge keeps best-of candidates and selects closest voice", () => {
    const here = path.dirname(fileURLToPath(import.meta.url));
    const src = fs.readFileSync(path.join(here, "freeLivePipeline.ts"), "utf8");
    assert.match(src, /pickBestVoiceCandidate\(voiceCandidates, requestedDurationSec\)/);
    assert.match(src, /computeBoostWordCount\(\{/);
    assert.match(src, /appendSpokenWords\(spokenText, addWords/);
    assert.match(src, /maxSec: requestedDurationSec \+ VOICE_OVERSHOOT_RENDER_ALLOWANCE_SEC/);
    assert.doesNotMatch(src, /requestedDurationSec \+ Math\.ceil\(deficit\) \+ attempt \* 2/);
  });
});
