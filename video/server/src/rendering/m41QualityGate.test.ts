import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  aggregateM41Status,
  buildM41QualityReport,
  checkAvSyncSkew,
  checkDurationBand,
  checkResolution,
} from "./m41QualityGate.js";

describe("M4.1 quality gate", () => {
  it("FAILED wins over WARNING and PASS", () => {
    assert.equal(
      aggregateM41Status([
        { id: "a", category: "technical", status: "PASS", detail: "", automated: true },
        { id: "b", category: "visual", status: "WARNING", detail: "", automated: true },
        { id: "c", category: "scientific", status: "FAILED", detail: "", automated: true },
      ]),
      "FAILED"
    );
  });

  it("resolution and duration helpers", () => {
    assert.equal(checkResolution(1080, 1920, 1080, 1920).status, "PASS");
    assert.equal(checkResolution(1920, 1080, 1080, 1920).status, "FAILED");
    assert.equal(checkDurationBand(58, 45, 75).status, "PASS");
    assert.equal(checkDurationBand(20, 45, 75).status, "FAILED");
  });

  it("AV sync warns on large skew; NOT_VERIFIED without audio", () => {
    assert.equal(checkAvSyncSkew(60, 59.5).status, "PASS");
    assert.equal(checkAvSyncSkew(60, 50).status, "WARNING");
    assert.equal(checkAvSyncSkew(60, 0).status, "NOT_VERIFIED");
  });

  it("buildM41QualityReport sets automatedOk", () => {
    const r = buildM41QualityReport({
      jobId: "t",
      outputPath: null,
      checks: [checkResolution(1080, 1920, 1080, 1920)],
    });
    assert.equal(r.version, "m4.1");
    assert.equal(r.automatedOk, true);
  });
});
