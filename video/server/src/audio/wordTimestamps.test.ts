import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { buildSyncedSubtitleCues, parseVttPhrases, proportionalWordTimestamps } from "./wordTimestamps.js";

describe("wordTimestamps finite guards", () => {
  it("proportionalWordTimestamps rejects NaN duration", () => {
    assert.deepEqual(proportionalWordTimestamps("một hai ba", Number.NaN), []);
  });

  it("buildSyncedSubtitleCues rejects NaN duration", () => {
    assert.deepEqual(buildSyncedSubtitleCues("một hai ba bốn năm sáu", Number.NaN), []);
  });

  it("parseVttPhrases keeps finite cue times", () => {
    const vtt = `WEBVTT

00:00:00.000 --> 00:00:01.000
xin chào

00:00:01.500 --> 00:00:02.500
thế giới
`;
    const cues = parseVttPhrases(vtt);
    assert.equal(cues.length, 2);
    assert.equal(cues[0]!.startSec, 0);
    assert.equal(cues[0]!.endSec, 1);
    assert.ok(Number.isFinite(cues[1]!.startSec) && Number.isFinite(cues[1]!.endSec));
  });
});
