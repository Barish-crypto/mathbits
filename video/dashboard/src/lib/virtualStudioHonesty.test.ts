import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  formatFfprobeDuration,
  formatFovDeg,
  formatShotTimeRange,
  formatSpendUsd,
  honestyBadgeClass,
  parseProduceHonesty,
} from "./virtualStudioHonesty.js";

describe("virtualStudioHonesty", () => {
  it("marks 201-shaped success as COMPLETED", () => {
    const view = parseProduceHonesty(
      {
        ok: true,
        status: "completed",
        jobId: "vp-1",
        outputPath: "C:/out/final.mp4",
        spentCents: 0,
      },
      true
    );
    assert.equal(view.lifecycle, "completed");
    assert.equal(view.label, "COMPLETED");
    assert.equal(view.ok, true);
    assert.equal(view.tone, "success");
    assert.equal(view.failReasons.length, 0);
  });

  it("never treats 422 fail body as success even if HTTP mis-read", () => {
    const view = parseProduceHonesty(
      {
        ok: false,
        status: "failed",
        error: "vp_ffprobe_gate_failed:not_h264:mpeg4",
        failReasons: ["not_h264:mpeg4"],
        jobId: "vp-bad",
        spentCents: 0,
      },
      false
    );
    assert.equal(view.lifecycle, "failed");
    assert.equal(view.label, "FAILED");
    assert.equal(view.ok, false);
    assert.equal(view.tone, "danger");
    assert.deepEqual(view.failReasons, ["not_h264:mpeg4"]);
    assert.match(view.summary, /failed|Compose|not_h264/i);
  });

  it("fails closed when ok:false without reasons", () => {
    const view = parseProduceHonesty({ ok: false, status: "failed", error: "boom" }, false);
    assert.equal(view.ok, false);
    assert.equal(view.lifecycle, "failed");
    assert.equal(view.error, "boom");
  });

  it("does not treat jobId-only payload as COMPLETED", () => {
    const view = parseProduceHonesty({ jobId: "vp-pending" }, true);
    assert.equal(view.lifecycle, "unknown");
    assert.equal(view.ok, false);
    assert.equal(view.label, "UNKNOWN");
  });

  it("labels multi-reason failures as PARTIAL (still not success)", () => {
    const view = parseProduceHonesty(
      {
        ok: false,
        status: "failed",
        failReasons: ["not_h264:mpeg4", "duration_short"],
      },
      false
    );
    assert.equal(view.lifecycle, "failed");
    assert.equal(view.label, "PARTIAL");
    assert.equal(view.ok, false);
  });

  it("badge class maps tone", () => {
    assert.match(honestyBadgeClass("success"), /teal/);
    assert.match(honestyBadgeClass("danger"), /red/);
  });

  it("formatSpendUsd / formatFfprobeDuration reject NaN", () => {
    assert.equal(formatSpendUsd(0), "$0.00");
    assert.equal(formatSpendUsd(125), "$1.25");
    assert.equal(formatSpendUsd(Number.NaN), "—");
    assert.equal(formatSpendUsd(undefined), "—");
    assert.equal(formatFfprobeDuration(12.3456), "12.346s");
    assert.equal(formatFfprobeDuration(Number.NaN), "n/a");
    assert.equal(formatFfprobeDuration(null), "n/a");
  });

  it("formatShotTimeRange rejects non-finite bounds", () => {
    assert.equal(formatShotTimeRange(0, 2.5), "0.0–2.5s");
    assert.equal(formatShotTimeRange(Number.NaN, 1), "?–1.0s");
    assert.equal(formatShotTimeRange(1, Number.NaN), "1.0–?s");
  });

  it("formatFovDeg rejects NaN", () => {
    assert.equal(formatFovDeg(45), "45°");
    assert.equal(formatFovDeg(Number.NaN), "—");
    assert.equal(formatFovDeg(undefined), "—");
  });
});
