import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  buildLoudnessReport,
  buildLoudnormFilter,
  loudnessWithinTolerance,
  needsLoudnessCorrection,
} from "./loudness.js";

describe("loudness honesty gate (issue #5 QA needs_changes)", () => {
  it("QA-measured COFER sample -17.70 LUFS is outside -14±1 and needs correction", () => {
    const qaSample = { loudnessLufs: -17.7, truePeakDbtp: -1.81, loudnessRangeLu: 2.0 };
    assert.equal(loudnessWithinTolerance(qaSample, -14), false);
    assert.equal(needsLoudnessCorrection(qaSample, -14, 0), true);
  });

  it("iteratively corrected sample -14.40 LUFS / -2.30 dBTP passes and stops", () => {
    const fixed = { loudnessLufs: -14.4, truePeakDbtp: -2.3, loudnessRangeLu: 1.7 };
    assert.equal(loudnessWithinTolerance(fixed, -14), true);
    assert.equal(needsLoudnessCorrection(fixed, -14, 2), false);
  });

  it("true-peak violation needs correction even when integrated is on target", () => {
    const hot = { loudnessLufs: -14.1, truePeakDbtp: -0.4 };
    assert.equal(loudnessWithinTolerance(hot, -14), false);
    assert.equal(needsLoudnessCorrection(hot, -14, 0), true);
  });

  it("correction is bounded and unmeasured audio is never guessed at", () => {
    const quiet = { loudnessLufs: -20, truePeakDbtp: -6 };
    assert.equal(needsLoudnessCorrection(quiet, -14, 3), false);
    assert.equal(needsLoudnessCorrection(null, -14, 0), false);
    assert.equal(loudnessWithinTolerance(null, -14), false);
  });

  it("report records measured initial/final, not the declared target", () => {
    const report = buildLoudnessReport({
      targetLufs: -14,
      correctionPasses: 2,
      history: [
        { loudnessLufs: -17.7, truePeakDbtp: -1.81 },
        { loudnessLufs: -16.56, truePeakDbtp: -4.82 },
        { loudnessLufs: -14.4, truePeakDbtp: -2.3 },
      ],
    });
    assert.equal(report.measured, true);
    assert.equal(report.initial?.loudnessLufs, -17.7);
    assert.equal(report.final?.loudnessLufs, -14.4);
    assert.equal(report.withinTolerance, true);
    assert.equal(report.correctionPasses, 2);

    const unmeasured = buildLoudnessReport({ targetLufs: -14, correctionPasses: 0, history: [] });
    assert.equal(unmeasured.measured, false);
    assert.equal(unmeasured.final, null);
    assert.equal(unmeasured.withinTolerance, false);
  });

  it("loudnorm filter carries target and true-peak ceiling", () => {
    assert.equal(buildLoudnormFilter(-14), "loudnorm=I=-14:TP=-1.5:LRA=11");
  });
});
