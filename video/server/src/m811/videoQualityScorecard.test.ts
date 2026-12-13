import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, it } from "node:test";
import { buildVideoScorecard, prepareCaptionedUpload } from "./videoQualityScorecard.js";

const ARTIFACTS = "C:/Project/video/server/data/m811_autonomous/artifacts";
const UPLOAD = path.join(ARTIFACTS, "m811_job_1797105371126_f606ba", "tiktok_upload.mp4");
const SRT = path.join(ARTIFACTS, "m811_job_1797105371126_f606ba", "subtitles.srt");

describe("M8.11 video quality scorecard / captions", () => {
  it("scores the current upload and flags missing captions", async (t) => {
    if (!fs.existsSync(UPLOAD)) {
      t.skip("upload artifact not present");
      return;
    }
    const scorecard = await buildVideoScorecard({ mp4Path: UPLOAD, voiceUsed: true });
    assert.equal(scorecard.dimensions.find((d) => d.id === "captions")?.status, "WARN");
    assert.equal(scorecard.metrics.freezeEvents, 0);
    assert.ok(scorecard.score >= 80, `unexpected score: ${scorecard.score}`);
  });

  it("burns the job SRT and produces a captioned scorecard", async (t) => {
    if (!fs.existsSync(UPLOAD) || !fs.existsSync(SRT)) {
      t.skip("upload/SRT artifact not present");
      return;
    }
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "m811-scorecard-"));
    try {
      const prepared = await prepareCaptionedUpload({
        mp4Path: UPLOAD,
        srtPath: SRT,
        workDir: tmp,
        voiceUsed: true,
      });
      assert.ok(fs.existsSync(prepared.outputPath), "captioned output missing");
      assert.ok(fs.statSync(prepared.outputPath).size > 50_000, "captioned output too small");
      assert.equal(prepared.scorecard.dimensions.find((d) => d.id === "captions")?.status, "PASS");
      assert.ok(
        (prepared.scorecard.metrics.subtitleCues ?? 0) >= 3,
        `expected caption cues, got ${prepared.scorecard.metrics.subtitleCues}`,
      );
      assert.notEqual(prepared.scorecard.status, "NEEDS_REVIEW");
      assert.ok(prepared.scorecard.score >= 80, `captioned score too low: ${prepared.scorecard.score}`);
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });
});