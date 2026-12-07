/**
 * Provider adapter pure clamps — no network.
 */
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { nonNegativeIntOr, parsePositiveDurationSec } from "../../utils/finiteNumber.js";

describe("provider finite helpers", () => {
  it("parsePositiveDurationSec rejects NaN ffprobe stdout", () => {
    assert.equal(parsePositiveDurationSec("12.5"), 12.5);
    assert.equal(parsePositiveDurationSec("NaN"), 0);
    assert.equal(parsePositiveDurationSec(Number.NaN), 0);
  });

  it("nonNegativeIntOr for tokensUsed", () => {
    assert.equal(nonNegativeIntOr(42, 0), 42);
    assert.equal(nonNegativeIntOr(0, 0), 0);
    assert.equal(nonNegativeIntOr(Number.NaN, 0), 0);
    assert.equal(nonNegativeIntOr(Number.POSITIVE_INFINITY, 0), 0);
  });
});
