import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { ttsCircuitAlertLines, ttsCircuitIsOpen } from "./ttsCircuitUi.js";

describe("ttsCircuitUi", () => {
  it("closed → no alert", () => {
    assert.equal(ttsCircuitIsOpen({ open: false }), false);
    assert.equal(ttsCircuitAlertLines({ open: false }), null);
  });

  it("open → prefer SAPI copy", () => {
    const lines = ttsCircuitAlertLines({
      open: true,
      openUntil: "2026-12-06T15:00:00.000Z",
      remainingMs: 12_500,
      reason: "transient_exhausted",
    });
    assert.ok(lines);
    assert.match(lines!.title, /SAPI/);
    assert.match(lines!.detail, /transient_exhausted/);
    assert.match(lines!.detail, /12s|13s/);
  });

  it("NaN remainingMs does not print NaNs left", () => {
    const lines = ttsCircuitAlertLines({
      open: true,
      remainingMs: Number.NaN,
      reason: "ip_rate",
    });
    assert.ok(lines);
    assert.match(lines!.detail, /~0s left/);
    assert.doesNotMatch(lines!.detail, /NaN/);
  });

  it("invalid openUntil does not print Invalid Date", () => {
    const lines = ttsCircuitAlertLines({
      open: true,
      openUntil: "not-a-date",
      remainingMs: 1000,
      reason: "x",
    });
    assert.ok(lines);
    assert.match(lines!.detail, /until —/);
    assert.doesNotMatch(lines!.detail, /Invalid Date|NaN/);
  });
});
