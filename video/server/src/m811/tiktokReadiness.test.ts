import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { getFFmpegCommand } from "../utils/platform.js";
import { analyzeTikTokReadiness, prepareTikTokReadyVideo } from "./tiktokReadiness.js";

function runFfmpeg(args: string[]): void {
  execFileSync(getFFmpegCommand(), args, { stdio: "pipe", timeout: 120_000 });
}

test("M811 TikTok readiness detects static video and prepares an optimized pass", async () => {
  const workDir = fs.mkdtempSync(path.join(os.tmpdir(), "m811-tiktok-readiness-"));
  const src = path.join(workDir, "static.mp4");
  const srt = path.join(workDir, "captions.srt");

  try {
    runFfmpeg([
      "-hide_banner",
      "-y",
      "-f",
      "lavfi",
      "-i",
      "testsrc2=size=1080x1920:rate=30:duration=4",
      "-f",
      "lavfi",
      "-i",
      "color=c=0x606060:s=1080x1920:d=2:r=30",
      "-f",
      "lavfi",
      "-i",
      "sine=frequency=440:duration=6",
      "-filter_complex",
      "[0:v][1:v]concat=n=2:v=1:a=0[v]",
      "-map",
      "[v]",
      "-map",
      "2:a",
      "-c:v",
      "libx264",
      "-preset",
      "veryfast",
      "-crf",
      "28",
      "-pix_fmt",
      "yuv420p",
      "-c:a",
      "aac",
      "-b:a",
      "128k",
      "-shortest",
      src,
    ]);

    fs.writeFileSync(
      srt,
      [
        "1",
        "00:00:00,000 --> 00:00:02,000",
        "First caption",
        "",
        "2",
        "00:00:02,000 --> 00:00:04,000",
        "Second caption",
        "",
        "3",
        "00:00:04,000 --> 00:00:06,000",
        "Third caption",
        "",
      ].join("\n"),
      "utf8"
    );

    const source = await analyzeTikTokReadiness({
      mp4Path: src,
      srtPath: srt,
      safeZoneCompliant: true,
      voiceUsed: false,
    });
    assert.equal(source.status === "NEEDS_OPTIMIZATION" || source.status === "NEEDS_REVIEW", true, "static source should need optimization");
    assert.ok(source.needsOptimization, "static source should need optimization");

    const prepared = await prepareTikTokReadyVideo({
      mp4Path: src,
      srtPath: srt,
      workDir,
      safeZoneCompliant: true,
      voiceUsed: false,
    });

    assert.equal(prepared.optimized, true, "prepare should produce an optimized artifact");
    assert.equal(prepared.report.outputPath, prepared.outputPath, "report should expose the optimized output path");
    assert.equal(prepared.attempts >= 1, true);
    assert.equal(fs.existsSync(prepared.outputPath), true);
    assert.ok(fs.statSync(prepared.outputPath).size > 50_000, "optimized MP4 should be non-trivial");
    assert.ok(prepared.report.metrics.freezeEvents === 0, "optimized output should have no freeze events");
    assert.notEqual(prepared.report.status, "NEEDS_REVIEW", "optimized output should not be a hard failure");
    assert.ok(prepared.report.metrics.durationSec != null && prepared.report.metrics.durationSec > 5);
  } finally {
    fs.rmSync(workDir, { recursive: true, force: true });
  }
});