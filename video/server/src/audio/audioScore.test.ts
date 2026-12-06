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
});
