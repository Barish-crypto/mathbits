import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { formatSrtTimestamp } from "./srtTime.js";

describe("formatSrtTimestamp", () => {
  it("formats finite seconds", () => {
    assert.equal(formatSrtTimestamp(0), "00:00:00,000");
    assert.equal(formatSrtTimestamp(1.5), "00:00:01,500");
    assert.equal(formatSrtTimestamp(3661.25), "01:01:01,250");
  });

  it("never emits NaN timestamps", () => {
    assert.equal(formatSrtTimestamp(Number.NaN), "00:00:00,000");
    assert.equal(formatSrtTimestamp(-1), "00:00:00,000");
    assert.equal(formatSrtTimestamp(Number.POSITIVE_INFINITY), "00:00:00,000");
  });
});
