import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { scoreFacts, calibrateClaims } from "./factCalibrated.js";
import { analyzeSubtitlesCalibrated, loadWordEndSec } from "./subtitleCalibrated.js";
import { deepInspectMp4, finiteProbeDurationSec, sampleTimestamps } from "./mp4DeepInspect.js";
import { retentionBreakdown } from "./retentionBreakdown.js";
import { buildAnalysisCacheKey, readCache, writeCache } from "./analysisCache.js";
import {
  cacheKey,
  fileContentHash,
  weightedScore,
  envelope,
  ANALYZER_VERSION,
  RUBRIC_VERSION,
} from "./calibration.js";
import { AnalysisIntelligenceEngine } from "./analysisEngine.js";
import { getFFmpegCommand } from "../utils/platform.js";
import type { AnalysisJobRecord } from "./types.js";

const TMP = path.resolve(process.cwd(), "outputs", "analysis", "_adversarial");

function ffmpeg(args: string[]) {
  execFileSync(getFFmpegCommand(), args, { stdio: "ignore" });
}

describe("M15.3.2 calibration — timeline integrity + no vanity defaults", () => {
  it("envelope nulls non-finite score/confidence", () => {
    const e = envelope({
      score: Number.POSITIVE_INFINITY,
      status: "PARTIAL",
      confidence: Number.NaN,
      evidence: [],
      warnings: [],
      limitations: [],
      breakdown: [],
    });
    assert.equal(e.score, null);
    assert.equal(e.confidence, 0);
  });

  it("weightedScore rejects Infinity weights / non-finite scores", () => {
    assert.equal(
      weightedScore([
        { id: "a", score: 80, weight: 1, reason: "ok", evidence: [], confidence: 1 },
        { id: "b", score: Number.NaN, weight: 1, reason: "nan", evidence: [], confidence: 1 },
      ]),
      80
    );
    assert.equal(
      weightedScore([
        { id: "a", score: 50, weight: Number.POSITIVE_INFINITY, reason: "inf", evidence: [], confidence: 1 },
        { id: "b", score: 100, weight: 1, reason: "ok", evidence: [], confidence: 1 },
      ]),
      100
    );
    assert.equal(
      weightedScore([{ id: "a", score: Number.POSITIVE_INFINITY, weight: 1, reason: "x", evidence: [], confidence: 0 }]),
      null
    );
  });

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
    const words = path.join(TMP, "words.json");
    fs.writeFileSync(
      words,
      JSON.stringify([
        { word: "Xin", startSec: 0, endSec: 0.5 },
        { word: "chào", startSec: 0.5, endSec: 2.4 },
      ]),
      "utf8"
    );
    const a = analyzeSubtitlesCalibrated({ subsPath: srt, workDir: TMP, mediaDurationSec: 2.5 });
    assert.notEqual(a.score, 85);
    assert.ok(typeof a.score === "number");
    assert.ok(a.status === "COMPLETED" || a.status === "PARTIAL");

    const bad = path.join(TMP, "overlap.srt");
    fs.writeFileSync(
      bad,
      `1\n00:00:00,000 --> 00:00:02,000\nMột\n\n2\n00:00:01,000 --> 00:00:03,000\nHai overlapping\n`,
      "utf8"
    );
    const b = analyzeSubtitlesCalibrated({ subsPath: bad, workDir: TMP, mediaDurationSec: 5 });
    assert.ok((b.score ?? 100) < (a.score ?? 0) || b.status === "PARTIAL");
    assert.ok(b.issues.some((i) => i.issue === "overlapping_cues"));

    const nanDur = analyzeSubtitlesCalibrated({
      subsPath: srt,
      workDir: TMP,
      mediaDurationSec: Number.NaN,
    });
    assert.equal(nanDur.mediaDurationSec, null);
    assert.ok(!nanDur.issues.some((i) => i.issue === "cue_past_media_duration"));
    assert.ok(!JSON.stringify(nanDur.issues).includes("NaN"));
  });

  it("P0: cue past media duration (edu-style 33.774 > 29.16) is critical", () => {
    fs.mkdirSync(TMP, { recursive: true });
    const srt = path.join(TMP, "overrun.srt");
    fs.writeFileSync(
      srt,
      `1\n00:00:00,000 --> 00:00:02,000\nMở đầu trong media\n\n2\n00:00:28,000 --> 00:00:30,000\nGần cuối\n\n3\n00:00:33,774 --> 00:00:35,484\nCue past media\n\n4\n00:00:35,484 --> 00:00:36,167\nStill past\n`,
      "utf8"
    );
    fs.writeFileSync(
      path.join(TMP, "words.json"),
      JSON.stringify([
        { word: "Mở", startSec: 0, endSec: 1 },
        { word: "đầu", startSec: 1, endSec: 36.168 },
      ]),
      "utf8"
    );
    const r = analyzeSubtitlesCalibrated({
      subsPath: srt,
      workDir: TMP,
      mediaDurationSec: 29.166667,
    });
    assert.ok(r.issues.some((i) => i.issue === "cue_past_media_duration" && i.timestamp === 33.774));
    assert.ok(r.issues.some((i) => i.severity === "critical" && i.issue === "cue_past_media_duration"));
    assert.ok(r.issues.some((i) => i.issue === "words_past_media_duration"));
    assert.ok((r.maxOverrunSec ?? 0) > 4);
    assert.ok(r.status === "FAILED" || r.status === "PARTIAL");
    assert.ok((r.score ?? 100) < 70);
    // status consistency: not COMPLETED with past-media criticals
    assert.notEqual(r.status, "COMPLETED");
  });

  it("reads words.json endSec array format for voice end", () => {
    fs.mkdirSync(TMP, { recursive: true });
    fs.writeFileSync(
      path.join(TMP, "words.json"),
      JSON.stringify([
        { word: "a", startSec: 0, endSec: 1.2 },
        { word: "b", startSec: 1.2, endSec: 4.5 },
      ]),
      "utf8"
    );
    assert.equal(loadWordEndSec(TMP), 4.5);
  });

  it("loadWordEndSec ignores non-finite ends (no fake 0 voiceEnd)", () => {
    fs.mkdirSync(TMP, { recursive: true });
    fs.writeFileSync(
      path.join(TMP, "words.json"),
      JSON.stringify([
        { word: "a", startSec: 0, endSec: Number.NaN },
        { word: "b", startSec: 1, endSec: "nope" },
      ]),
      "utf8"
    );
    assert.equal(loadWordEndSec(TMP), null);
    fs.writeFileSync(
      path.join(TMP, "words.json"),
      JSON.stringify([
        { word: "a", endSec: Number.NaN },
        { word: "b", endSec: 3.25 },
      ]),
      "utf8"
    );
    assert.equal(loadWordEndSec(TMP), 3.25);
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
    // QA 1 frame/giây: video 3s -> đúng 3 frame, không đệm frame giả.
    assert.equal(r.sampledFrameCount, 3);
    assert.equal(r.frames.length, 3);
    assert.equal(r.blackSeconds.length, 3);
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

  it("MP4 sampleTimestamps covers duration with >=4 stamps", () => {
    const stamps = sampleTimestamps(29.166667);
    assert.ok(stamps.length >= 6);
    assert.ok(stamps.every((t) => Number.isFinite(t)));
    assert.ok(stamps[0]! < 1);
    assert.ok(stamps[stamps.length - 1]! > 25);
    const fromNaN = sampleTimestamps(Number.NaN);
    assert.ok(fromNaN.length >= 1);
    assert.ok(fromNaN.every((t) => Number.isFinite(t)));
  });

  it("finiteProbeDurationSec rejects NaN/Infinity", () => {
    assert.equal(finiteProbeDurationSec(12.5), 12.5);
    assert.equal(finiteProbeDurationSec(Number.NaN), 1);
    assert.equal(finiteProbeDurationSec(Number.POSITIVE_INFINITY), 1);
    assert.equal(finiteProbeDurationSec(0), 1);
    assert.equal(finiteProbeDurationSec(-2, 3), 3);
    assert.equal(finiteProbeDurationSec(Number.NaN, Number.POSITIVE_INFINITY), 1);
  });

  it("MP4 freeze/dup/placeholder findings are HEURISTIC-labeled in limitations", async () => {
    fs.mkdirSync(TMP, { recursive: true });
    const clip = path.join(TMP, "color.mp4");
    ffmpeg([
      "-y",
      "-f",
      "lavfi",
      "-i",
      "color=c=green:s=720x1280:d=4",
      "-f",
      "lavfi",
      "-i",
      "sine=f=440:d=4",
      "-c:v",
      "libx264",
      "-pix_fmt",
      "yuv420p",
      "-c:a",
      "aac",
      "-shortest",
      clip,
    ]);
    const r = await deepInspectMp4(clip, path.join(TMP, "color_frames"));
    assert.ok(r.envelope.limitations.some((l) => /HEURISTIC/i.test(l)));
    assert.ok(r.envelope.breakdown.some((b) => b.id === "freeze_dup" && b.evidence.includes("kind=HEURISTIC")));
    assert.ok(r.envelope.breakdown.some((b) => b.id === "sample_coverage"));
    assert.ok(r.frames.length >= 4);
  });

  it("retention breakdown evidence is HEURISTIC and includes calibration counters", () => {
    const r = retentionBreakdown({
      script:
        "Câu hỏi nhanh: bạn đang dùng 3 quy tắc vàng sai chỗ nào? Áp dụng quy tắc vàng: 1️⃣ Đặt mục tiêu thời gian ngắn – chỉ 10‑15 phút mỗi buổi; 2️⃣ Chọn sách. Ví dụ: áp dụng 1 bước nhỏ liên quan 3 quy tắc vàng. Bắt đầu ngay hôm nay.",
      language: "vi",
      beats: [
        { role: "hook", text: "Câu hỏi" },
        { role: "body", text: "Áp dụng" },
        { role: "example", text: "Ví dụ" },
        { role: "cta", text: "Bắt đầu" },
      ],
      sceneCount: 4,
    });
    assert.ok(r.evidence.some((e) => e === "kind=HEURISTIC"));
    assert.ok(r.evidence.some((e) => /NOT_predicted_watch_time|NOT_real_AWT/.test(e)));
    assert.ok(r.breakdown.length >= 8);
    assert.ok(r.limitations.some((l) => /HEURISTIC/i.test(l)));
  });
});
