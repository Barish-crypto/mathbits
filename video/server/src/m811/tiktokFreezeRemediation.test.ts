/**
 * M8.11 — TikTok freeze remediation regression.
 *
 * The named latest upload already measures 0 freeze; older artifacts can be
 * frozen (e.g. static/cover sections). This test proves the reproducible fix:
 * prepareTikTokReadyVideo() re-encodes with motion and re-measures, and the
 * output must be 0 freeze / OPTIMIZED. Skips when the runtime artifact is absent.
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, it } from "node:test";
import { analyzeTikTokReadiness, prepareTikTokReadyVideo } from "./tiktokReadiness.js";

const ARTIFACTS = "C:/Project/video/server/data/m811_autonomous/artifacts";
const OLD_FROZEN = path.join(ARTIFACTS, "m811_job_1797024151942_b0b3f3", "tiktok_upload.mp4");
const LATEST_UPLOAD = path.join(ARTIFACTS, "m811_job_1797105371126_f606ba", "tiktok_upload.mp4");

describe("M8.11 tiktok freeze remediation", () => {
  it("removes freeze from an older frozen upload via the readiness optimizer", async (t) => {
    if (!fs.existsSync(OLD_FROZEN)) {
      t.skip("old frozen artifact not present");
      return;
    }
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "m811-freeze-"));
    try {
      const copy = path.join(tmp, "tiktok_upload.mp4");
      fs.copyFileSync(OLD_FROZEN, copy);
      const prepared = await prepareTikTokReadyVideo({
        mp4Path: copy,
        safeZoneCompliant: true,
        voiceUsed: true,
      });
      assert.equal(prepared.report.metrics.freezeEvents, 0, "optimized output still has freeze events");
      assert.equal(prepared.report.metrics.longestFreezeSec, 0, "optimized output still has a long freeze");
      assert.equal(prepared.report.status, "OPTIMIZED");
      assert.ok(prepared.optimized, "expected an optimized pass");
      assert.ok(fs.existsSync(prepared.outputPath), "optimized output missing");
      assert.ok(fs.statSync(prepared.outputPath).size > 50_000, "optimized output too small");
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });

  it("latest named upload has no freeze", async (t) => {
    if (!fs.existsSync(LATEST_UPLOAD)) {
      t.skip("latest upload artifact not present");
      return;
    }
    const report = await analyzeTikTokReadiness({
      mp4Path: LATEST_UPLOAD,
      safeZoneCompliant: true,
      voiceUsed: true,
    });
    assert.equal(report.metrics.freezeEvents, 0, "latest upload has freeze events");
    assert.equal(report.metrics.longestFreezeSec, 0, "latest upload has a long freeze");
    assert.notEqual(report.status, "NEEDS_REVIEW");
  });
});