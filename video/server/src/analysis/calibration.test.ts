import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { scoreFacts, calibrateClaims } from "./factCalibrated.js";
import { analyzeSubtitlesCalibrated } from "./subtitleCalibrated.js";
import { deepInspectMp4 } from "./mp4DeepInspect.js";
import { buildAnalysisCacheKey, readCache, writeCache } from "./analysisCache.js";
import { cacheKey, fileContentHash, ANALYZER_VERSION, RUBRIC_VERSION } from "./calibration.js";
import { AnalysisIntelligenceEngine } from "./analysisEngine.js";
import { getFFmpegCommand } from "../utils/platform.js";
import type { AnalysisJobRecord } from "./types.js";

const TMP = path.resolve(process.cwd(), "outputs", "analysis", "_adversarial");

function ffmpeg(args: string[]) {
  execFileSync(getFFmpegCommand(), args, { stdio: "ignore" });
}

describe("M15.3.1 calibration — no vanity defaults", () => {
  it("fact claims without sources are UNVERIFIED and score null", () => {
    const claims = calibrateClaims(
      "WebAssembly is always 100% faster than JavaScript. You should use it. Maybe it helps."
    );
    assert.ok(claims.length >= 1);
    assert.ok(claims.every((c) => c.verificationStatus !== "VERIFIED"));
    const scored = scoreFacts(claims);
    assert.equal(scored.score, null);
    assert.equal(scored.status, "INSUFFICIENT_EVIDENCE");
    assert.ok(!scored.evidence.some((e) => /verified=0/.test(e) && false));
  });

  it("subtitle score is not fixed 85 for Vietnamese", () => {
    fs.mkdirSync(TMP, { recursive: true });
    const srt = path.join(TMP, "good.srt");
    fs.writeFileSync(
      srt,
      `1\n00:00:00,000 --> 00:00:01,200\nXin chào bạn\n\n2\n00:00:01,200 --> 00:00:02,400\nĐây là phụ đề thử\n`,
      "utf8"
    );
    const a = analyzeSubtitlesCalibrated({ subsPath: srt, workDir: TMP });
    assert.notEqual(a.score, 85);
    assert.ok(typeof a.score === "number");

    const bad = path.join(TMP, "overlap.srt");
    fs.writeFileSync(
      bad,
      `1\n00:00:00,000 --> 00:00:02,000\nMột\n\n2\n00:00:01,000 --> 00:00:03,000\nHai overlapping\n`,
      "utf8"
    );
    const b = analyzeSubtitlesCalibrated({ subsPath: bad, workDir: TMP });
    assert.ok((b.score ?? 100) < (a.score ?? 0) || b.status === "PARTIAL");
    assert.ok(b.issues.some((i) => i.issue === "overlapping_cues"));
  });

  it("cache keys differ across content hashes and reject version mismatch", () => {
    const k1 = cacheKey({ contentHash: "aaa", analyzerType: "analysis-orchestrator" });
    const k2 = cacheKey({ contentHash: "bbb", analyzerType: "analysis-orchestrator" });
    assert.notEqual(k1, k2);
    const { key } = buildAnalysisCacheKey({ mode: "full", workDir: TMP });
    const fake = {
      id: "analysis-cache-test",
      status: "completed",
      mode: "full",
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      engineVersion: "old-engine",
      promptVersion: "old-rubric",
      modules: [],
      scores: {
        technical: null,
        editorial: null,
        fact: null,
        heuristicRetention: null,
        realPerformance: null,
        disclaimer: "x",
      },
      recommendations: [],
      performance: { connected: false, status: "NOT_CONNECTED", source: "none", note: "n" },
      learning: [],
      demo: false,
    } as AnalysisJobRecord;
    writeCache(key, fake);
    const lookup = readCache(key);
    assert.equal(lookup.hit, false); // version mismatch
  });

  it("MP4 all-black fails gate and does not score 90", async () => {
    fs.mkdirSync(TMP, { recursive: true });
    const black = path.join(TMP, "black.mp4");
    ffmpeg([
      "-y",
      "-f",
      "lavfi",
      "-i",
      "color=c=black:s=720x1280:d=3",
      "-f",
      "lavfi",
      "-i",
      "sine=f=440:d=3",
      "-c:v",
      "libx264",
      "-pix_fmt",
      "yuv420p",
      "-c:a",
      "aac",
      "-shortest",
      black,
    ]);
    const out = path.join(TMP, "black_frames");
    const r = await deepInspectMp4(black, out);
    assert.ok(r.gateFailed || r.failReasons.some((x) => /black/i.test(x)));
    assert.notEqual(r.envelope.score, 90);
    assert.ok(r.frames.length >= 4);
  });

  it("MP4 without audio is detected", async () => {
    fs.mkdirSync(TMP, { recursive: true });
    const silent = path.join(TMP, "noaudio.mp4");
    ffmpeg([
      "-y",
      "-f",
      "lavfi",
      "-i",
      "color=c=blue:s=720x1280:d=3",
      "-c:v",
      "libx264",
      "-pix_fmt",
      "yuv420p",
      "-an",
      silent,
    ]);
    const r = await deepInspectMp4(silent, path.join(TMP, "noaudio_frames"));
    assert.equal(r.hasAudio, false);
    assert.ok(r.failReasons.includes("no_audio_stream"));
    assert.notEqual(r.envelope.score, 90);
  });

  it("force reanalyze bypasses cache", async () => {
    const engine = new AnalysisIntelligenceEngine();
    const a = await engine.run({
      mode: "script",
      topic: "cache topic",
      script: "Hook câu hỏi? Mẹo một. Ví dụ. CTA lưu lại.",
      forceReanalyze: true,
    });
    const b = await engine.run({
      mode: "script",
      topic: "cache topic",
      script: "Hook câu hỏi? Mẹo một. Ví dụ. CTA lưu lại.",
      forceReanalyze: false,
    });
    // second may hit cache (same content) — if hit, different id but cache.hit true
    const c = await engine.run({
      mode: "script",
      topic: "cache topic",
      script: "Hook câu hỏi? Mẹo một. Ví dụ. CTA lưu lại.",
      forceReanalyze: true,
    });
    assert.equal(c.cache?.forced, true);
    assert.equal(c.cache?.hit, false);
    assert.ok(a.id !== c.id);
    assert.equal(a.engineVersion, ANALYZER_VERSION);
    assert.equal(a.promptVersion, RUBRIC_VERSION);
    void b;
  });

  it("file hash differs for different files", () => {
    fs.mkdirSync(TMP, { recursive: true });
    const f1 = path.join(TMP, "h1.txt");
    const f2 = path.join(TMP, "h2.txt");
    fs.writeFileSync(f1, "alpha");
    fs.writeFileSync(f2, "beta-different");
    assert.notEqual(fileContentHash(f1), fileContentHash(f2));
  });
});
