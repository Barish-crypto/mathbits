import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  buildLoudnessReport,
  buildLoudnormFilter,
  buildTruePeakLimiterFilter,
  loudnessWithinTolerance,
  needsLoudnessCorrection,
  planLoudnessCorrection,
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
    assert.equal(planLoudnessCorrection(fixed, -14, 2), null);
  });

  it("true-peak violation needs correction even when integrated is on target", () => {
    const hot = { loudnessLufs: -14.1, truePeakDbtp: -0.4 };
    assert.equal(loudnessWithinTolerance(hot, -14), false);
    assert.equal(needsLoudnessCorrection(hot, -14, 0), true);
  });

  it("correction is bounded and unmeasured audio is never guessed at", () => {
    const quiet = { loudnessLufs: -20, truePeakDbtp: -6 };
    assert.equal(needsLoudnessCorrection(quiet, -14, 5), false);
    assert.equal(needsLoudnessCorrection(quiet, -14, 3), true);
    assert.equal(needsLoudnessCorrection(null, -14, 0), false);
    assert.equal(loudnessWithinTolerance(null, -14), false);
    assert.equal(planLoudnessCorrection(null, -14, 0), null);
  });

  it("report records measured initial/final, not the declared target", () => {
    const report = buildLoudnessReport({
      targetLufs: -14,
      correctionPasses: 2,
      correctionKinds: ["loudnorm", "loudnorm"],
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
    assert.deepEqual(report.correctionKinds, ["loudnorm", "loudnorm"]);
    assert.equal(report.truePeakCeilingDbtp, -1.5);
    assert.equal(report.truePeakFilterTargetDbtp, -2);

    const unmeasured = buildLoudnessReport({ targetLufs: -14, correctionPasses: 0, history: [] });
    assert.equal(unmeasured.measured, false);
    assert.equal(unmeasured.final, null);
    assert.equal(unmeasured.withinTolerance, false);
  });

  it("loudnorm filter targets true peak 0.5 dB under the ceiling for encode overshoot", () => {
    // Regression lock (Paul re-QA, MP4 19b8a90): filter TP=-1.5 shipped a
    // file measuring -1.23 dBTP. The filter target must keep margin.
    assert.equal(buildLoudnormFilter(-14), "loudnorm=I=-14:TP=-2:LRA=11");
  });
});

describe("true-peak ceiling enforcement (Paul re-QA -1.23 dBTP)", () => {
  it("Paul's MP4 measurement -14.25 LUFS / -1.23 dBTP plans an exact trim", () => {
    const paulMp4 = { loudnessLufs: -14.25, truePeakDbtp: -1.23 };
    assert.equal(loudnessWithinTolerance(paulMp4, -14), false);
    const plan = planLoudnessCorrection(paulMp4, -14, 0);
    assert.equal(plan?.kind, "true_peak_trim");
    if (plan?.kind === "true_peak_trim") {
      assert.equal(plan.gainDb, -0.57);
      assert.ok(Math.abs(plan.projectedLufs - -14.82) < 0.001);
      assert.ok(plan.projectedLufs >= -15, "trim must not push LUFS out of -14±1");
      assert.equal(plan.filter, "volume=-0.57dB");
    }
  });

  it("VieNeu hook sample -14.68 LUFS / -1.44 dBTP plans a limiter, not a LUFS-breaking trim", () => {
    const hook = { loudnessLufs: -14.68, truePeakDbtp: -1.44 };
    assert.equal(loudnessWithinTolerance(hook, -14), false);
    const plan = planLoudnessCorrection(hook, -14, 0);
    // Exact trim would land LUFS at -15.04, outside -14±1: limit peaks.
    assert.equal(plan?.kind, "true_peak_limiter");
    assert.equal(plan?.filter, "alimiter=limit=0.794:level=false");
    assert.equal(buildTruePeakLimiterFilter(), "alimiter=limit=0.794:level=false");
  });

  it("hot-peak fixture on target LUFS is limited, never shipped over ceiling", () => {
    const hot = { loudnessLufs: -14.1, truePeakDbtp: -0.4 };
    const plan = planLoudnessCorrection(hot, -14, 0);
    assert.equal(plan?.kind, "true_peak_limiter");
  });

  it("LUFS out of tolerance plans loudnorm with the margined TP target", () => {
    const cold = { loudnessLufs: -17.7, truePeakDbtp: -0.5 };
    const plan = planLoudnessCorrection(cold, -14, 0);
    assert.equal(plan?.kind, "loudnorm");
    assert.equal(plan?.filter, "loudnorm=I=-14:TP=-2:LRA=11");
  });

  it("a sample exactly at the ceiling passes; 0.01 dB over does not", () => {
    assert.equal(loudnessWithinTolerance({ loudnessLufs: -14, truePeakDbtp: -1.5 }, -14), true);
    assert.equal(loudnessWithinTolerance({ loudnessLufs: -14, truePeakDbtp: -1.49 }, -14), false);
  });
});

describe("final-artifact measurement evidence (Paul quality round)", () => {
  it("manifest records that numbers were measured on the final MP4/AAC artifact", () => {
    const report = buildLoudnessReport({
      targetLufs: -14,
      correctionPasses: 1,
      correctionKinds: ["true_peak_limiter"],
      measuredArtifact:
        "experience.mp4 (final encoded MP4/AAC artifact, re-measured after every correction pass)",
      history: [
        { loudnessLufs: -14.25, truePeakDbtp: -1.23 },
        { loudnessLufs: -14.4, truePeakDbtp: -2.1 },
      ],
    });
    assert.match(report.measuredArtifact ?? "", /final encoded MP4\/AAC/);
    assert.equal(report.final?.truePeakDbtp, -2.1);
    assert.equal(report.withinTolerance, true);
    // Stacked-encode overshoot fixture: a pre-encode TP of -2.22 became
    // -0.76 after MP3->AAC in Paul's simulation; that final-artifact
    // number must never pass the ceiling check.
    assert.equal(loudnessWithinTolerance({ loudnessLufs: -14.2, truePeakDbtp: -0.76 }, -14), false);
    assert.equal(planLoudnessCorrection({ loudnessLufs: -14.2, truePeakDbtp: -0.76 }, -14, 0)?.kind, "true_peak_limiter");
  });
});
