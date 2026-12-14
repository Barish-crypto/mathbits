import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { getFFmpegCommand, getFFprobeCommand } from "../utils/platform.js";
import { analyzeTikTokReadiness, buildTikTokOptimizeEncodeArgs, mergeFreezeIntervals, prepareTikTokReadyVideo } from "./tiktokReadiness.js";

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

    // Windows default player + TikTok compatibility: H.264 High, yuv420p,
    // AAC-LC 48kHz stereo (loudnorm alone would leave 96kHz AAC), faststart.
    const probeJson = execFileSync(
      getFFprobeCommand(),
      ["-v", "error", "-show_entries", "stream=codec_type,codec_name,profile,pix_fmt,sample_rate,channels", "-of", "json", prepared.outputPath],
      { encoding: "utf8", timeout: 30_000 }
    );
    const streams = (JSON.parse(probeJson) as { streams: Array<Record<string, string | number>> }).streams;
    const v = streams.find((st) => st.codec_type === "video");
    const a = streams.find((st) => st.codec_type === "audio");
    assert.equal(v?.codec_name, "h264");
    assert.equal(v?.profile, "High");
    assert.equal(v?.pix_fmt, "yuv420p");
    assert.equal(a?.codec_name, "aac");
    assert.equal(a?.profile, "LC");
    assert.equal(String(a?.sample_rate), "48000");
    assert.equal(a?.channels, 2);
    const head = fs.readFileSync(prepared.outputPath);
    assert.ok(head.indexOf("moov") > -1 && head.indexOf("moov") < head.indexOf("mdat"), "faststart: moov must precede mdat");
  } finally {
    fs.rmSync(workDir, { recursive: true, force: true });
  }
});
test("M811 TikTok optimize encode args pin Windows/TikTok-compatible codec profile", () => {
  const args30 = buildTikTokOptimizeEncodeArgs(30).join(" ");
  const args60 = buildTikTokOptimizeEncodeArgs(60).join(" ");
  for (const args of [args30, args60]) {
    assert.match(args, /-c:v libx264/);
    assert.match(args, /-profile:v high/);
    assert.match(args, /-pix_fmt yuv420p/);
    assert.match(args, /-c:a aac -profile:a aac_low/);
    assert.match(args, /-ar 48000 -ac 2/);
    assert.match(args, /-movflags \+faststart/);
  }
  assert.match(args30, /-level:v 4\.1/);
  assert.match(args60, /-level:v 4\.2/);
});

test("mergeFreezeIntervals counts micro-split static beats as one freeze event", () => {
  // freezedetect on CI ffmpeg splits one static board beat into many
  // micro-intervals; counting each split blocked good 60s jobs.
  const micro = Array.from({ length: 20 }, (_, i) => ({ start: i * 0.55, end: i * 0.55 + 0.4 }));
  const merged = mergeFreezeIntervals(micro);
  assert.equal(merged.length, 1);
  assert.ok(Math.abs(merged[0]!.end - merged[0]!.start - 10.85) < 0.01, "full freeze span preserved");
  const separate = mergeFreezeIntervals([
    { start: 0, end: 1 },
    { start: 3, end: 4 },
  ]);
  assert.equal(separate.length, 2, "genuinely separate freezes stay separate");
});
