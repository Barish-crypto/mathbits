import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { accumulateSilenceSec, subtitleSyncDriftSec } from "./audioScore.js";

describe("audioScore finite guards", () => {
  it("accumulateSilenceSec skips non-finite pairs", () => {
    assert.equal(accumulateSilenceSec([0, Number.NaN, 5], [1, 2, 6], 10), 2);
    assert.equal(accumulateSilenceSec([Number.NaN], [], 10), 0);
    assert.equal(accumulateSilenceSec([8], [], 10), 2);
    assert.equal(accumulateSilenceSec([8], [], Number.NaN), 0);
  });

  it("subtitleSyncDriftSec rejects non-finite ends", () => {
    assert.equal(subtitleSyncDriftSec([], 10), 99);
    assert.equal(subtitleSyncDriftSec([{ startSec: 0, endSec: Number.NaN, text: "x" }], 10), 99);
    assert.equal(subtitleSyncDriftSec([{ startSec: 0, endSec: 9, text: "x" }], Number.NaN), 99);
    assert.equal(subtitleSyncDriftSec([{ startSec: 0, endSec: 9, text: "x" }], 10), 1);
  });

  it("runAudioGates ignores NaN voice/video durations in details", async () => {
    const { runAudioGates } = await import("./audioScore.js");
    const r = await runAudioGates({
      voiceDurationSec: Number.NaN,
      videoDurationSec: Number.NaN,
      phrases: [{ startSec: 0, endSec: Number.NaN, text: "x" }],
    });
    assert.ok(r.failReasons.includes("missing_voice"));
    const voiceGate = r.gates.find((g) => g.checkId === "voice_duration");
    assert.ok(voiceGate);
    assert.match(voiceGate!.details, /voiceDuration=0\.00s/);
    assert.ok(!/NaN/.test(JSON.stringify(r.gates)));
  });
});
