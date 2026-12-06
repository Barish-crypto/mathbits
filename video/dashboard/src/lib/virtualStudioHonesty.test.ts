import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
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

  it("badge class maps tone", () => {
    assert.match(honestyBadgeClass("success"), /teal/);
    assert.match(honestyBadgeClass("danger"), /red/);
  });
});
