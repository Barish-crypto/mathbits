import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { formatAnalyticsCount } from "./analyticsFormat.js";

describe("formatAnalyticsCount", () => {
  it("formats finite counts", () => {
    assert.equal(formatAnalyticsCount(0), "0");
    assert.equal(formatAnalyticsCount(999), "999");
    assert.equal(formatAnalyticsCount(1500), "1.5K");
    assert.equal(formatAnalyticsCount(2_500_000), "2.5M");
  });

  it("returns em dash for NaN/Infinity/non-number", () => {
    assert.equal(formatAnalyticsCount(Number.NaN), "—");
    assert.equal(formatAnalyticsCount(Number.POSITIVE_INFINITY), "—");
    assert.equal(formatAnalyticsCount("x" as unknown as number), "—");
  });
});
