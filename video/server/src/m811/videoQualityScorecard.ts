/**
 * M8.11 — Video quality scorecard + captioned upload pass.
 *
 * The scorecard is a technical/retention heuristic, not a virality prediction.
 * It reuses the M8.11 readiness metrics and adds explicit caption/quality
 * dimensions. The captioned pass burns an existing SRT through the readiness
 * optimizer; it never invents speech-to-text or publishes.
 */
import fs from "node:fs";
import path from "node:path";
import {
  analyzeTikTokReadiness,
  optimizeTikTokVideo,
  prepareTikTokReadyVideo,
  type TikTokReadinessReport,
} from "./tiktokReadiness.js";

export interface VideoScorecardOptions {
  mp4Path: string;
  srtPath?: string;
  safeZoneCompliant?: boolean;
  voiceUsed?: boolean;
  workDir?: string;
}

export interface VideoScorecardDimension {
  id: string;
  label: string;
  status: "PASS" | "WARN" | "FAIL";
  score: number;
  detail: string;
}

export interface VideoScorecard {
  schemaVersion: "m811.video-scorecard.v1";
  score: number;
  status: TikTokReadinessReport["status"];
  summary: string;
  dimensions: VideoScorecardDimension[];
  metrics: TikTokReadinessReport["metrics"];
  blockers: string[];
  warnings: string[];
  recommendations: string[];
  disclaimer: string;
}

function dimension(
  id: string,
  label: string,
  status: "PASS" | "WARN" | "FAIL",
  score: number,
  detail: string,
): VideoScorecardDimension {
  return { id, label, status, score, detail };
}

export async function buildVideoScorecard(
  opts: VideoScorecardOptions,
): Promise<VideoScorecard> {
  const report = await analyzeTikTokReadiness({
    mp4Path: opts.mp4Path,
    srtPath: opts.srtPath,
    safeZoneCompliant: opts.safeZoneCompliant,
    voiceUsed: opts.voiceUsed,
  });
  const m = report.metrics;

  const technical = dimension(
    "technical",
    "Kỹ thuật / container",
    m.width === 1080 && m.height === 1920 && (m.fps ?? 0) >= 30 && (m.durationSec ?? 0) >= 8 && (m.durationSec ?? 0) <= 120 && (m.overallBitrateKbps ?? 0) >= 2500
      ? "PASS"
      : "FAIL",
    m.width === 1080 && m.height === 1920 && (m.fps ?? 0) >= 30 && (m.durationSec ?? 0) >= 8 && (m.durationSec ?? 0) <= 120 && (m.overallBitrateKbps ?? 0) >= 2500
      ? 100
      : 0,
    `${m.width}x${m.height} @ ${m.fps}fps · ${m.durationSec}s · ${m.overallBitrateKbps}kbps`,
  );

  const motion = dimension(
    "motion",
    "Motion / freeze",
    m.freezeRatio <= 0.15 && m.longestFreezeSec <= 2.5 ? "PASS" : "FAIL",
    m.freezeRatio <= 0.15 && m.longestFreezeSec <= 2.5
      ? 100
      : Math.max(0, 100 - Math.round((m.freezeRatio - 0.15) * 400) - Math.round(Math.max(0, m.longestFreezeSec - 2.5) * 40)),
    `freeze ${m.freezeEvents} events / ${m.freezeDurationSec}s (${m.freezeRatio}), longest ${m.longestFreezeSec}s`,
  );

  const audio = dimension(
    "audio",
    "Audio / silence / clip",
    m.hasAudio && (m.silenceRatio ?? 0) <= 0.25 && m.clipped === false ? "PASS" : "WARN",
    m.hasAudio && (m.silenceRatio ?? 0) <= 0.25 && m.clipped === false ? 100 : 60,
    `audio=${m.hasAudio} · silence=${m.silenceRatio} · clipped=${m.clipped} · voice=${m.voiceUsed}`,
  );

  const hasCaptions = Boolean(opts.srtPath) || m.subtitleCues > 0;
  const captionsOk = hasCaptions && m.subtitleCues >= 3 && (m.subtitleScore ?? 0) >= 90 && (m.subtitleIssues ?? 0) <= 3;
  const captions = dimension(
    "captions",
    "Caption / SRT",
    !hasCaptions ? "WARN" : captionsOk ? "PASS" : "WARN",
    !hasCaptions ? 60 : captionsOk ? 100 : 70,
    !hasCaptions
      ? "no SRT/cues (TikTok auto-caption is an option)"
      : `cues=${m.subtitleCues} · score=${m.subtitleScore} · issues=${m.subtitleIssues}`,
  );

  const safety = dimension(
    "safety",
    "Safe zone / black / integrity",
    m.safeZoneCompliant && (m.blackRatio ?? 0) <= 0.01 && report.blockers.length === 0 ? "PASS" : "WARN",
    m.safeZoneCompliant && (m.blackRatio ?? 0) <= 0.01 && report.blockers.length === 0 ? 100 : 70,
    `safeZone=${m.safeZoneCompliant} · black=${m.blackRatio} · blockers=${report.blockers.length}`,
  );

  const dims = [technical, motion, audio, captions, safety];
  const penalty = report.blockers.length * 15 + report.warnings.filter((w) => !/caption/i.test(w)).length * 5;
  const score = Math.max(0, Math.min(100, Math.round(dims.reduce((s, d) => s + d.score, 0) / dims.length) - penalty));
  const recommendations: string[] = [];
  if (!hasCaptions) recommendations.push("Thêm SRT hoặc dùng auto-caption của TikTok trước khi đăng.");
  if (m.freezeRatio > 0.15 || m.longestFreezeSec > 2.5) recommendations.push("Chạy readiness optimizer/đã động để giảm freeze.");
  if (m.silenceRatio !== null && m.silenceRatio > 0.25) recommendations.push("Kiểm tra im lặng/âm thanh trước khi đăng.");
  if (report.blockers.length > 0) recommendations.push(`Sửa blockers: ${report.blockers.join("; ")}`);

  return {
    schemaVersion: "m811.video-scorecard.v1",
    score,
    status: report.status,
    summary: `score ${score}/100 · ${report.status} · ${dims.map((d) => `${d.id}:${d.status}`).join(" ")}`,
    dimensions: dims,
    metrics: m,
    blockers: report.blockers,
    warnings: report.warnings,
    recommendations,
    disclaimer:
      "Technical/retention heuristic only; not a prediction of views, watch time, or virality.",
  };
}

export interface CaptionedUploadOptions extends VideoScorecardOptions {
  /** Optional output path; default is workDir/tiktok_ready.mp4 */
  outputPath?: string;
}

export async function prepareCaptionedUpload(
  opts: CaptionedUploadOptions,
): Promise<{ outputPath: string; report: TikTokReadinessReport; scorecard: VideoScorecard }> {
  if (!opts.srtPath) throw new Error("captioned_upload_requires_srt");
  if (!fs.existsSync(opts.srtPath)) throw new Error(`srt_not_found:${opts.srtPath}`);
  const workDir = opts.workDir ?? path.dirname(opts.mp4Path);
  fs.mkdirSync(workDir, { recursive: true });
  const outputPath = opts.outputPath ?? path.join(workDir, "tiktok_captioned.mp4");
  let lastError: unknown = null;
  for (const motion of [0.22, 0.35]) {
    try {
      await optimizeTikTokVideo({
        inputPath: opts.mp4Path,
        outputPath,
        srtPath: opts.srtPath,
        workDir,
        motion,
        burnSubtitles: true,
      });
      const report = await analyzeTikTokReadiness({
        mp4Path: outputPath,
        srtPath: opts.srtPath,
        safeZoneCompliant: opts.safeZoneCompliant,
        voiceUsed: opts.voiceUsed,
        optimized: true,
      });
      if (report.status !== "NEEDS_REVIEW") {
        const scorecard = await buildVideoScorecard({
          mp4Path: outputPath,
          srtPath: opts.srtPath,
          safeZoneCompliant: opts.safeZoneCompliant,
          voiceUsed: opts.voiceUsed,
        });
        return { outputPath, report, scorecard };
      }
      lastError = new Error(`captioned_output_needs_review:${motion}`);
    } catch (err) {
      lastError = err;
    }
  }
  // Fallback to the standard optimizer (it may return the source when already ready).
  const prepared = await prepareTikTokReadyVideo({
    mp4Path: opts.mp4Path,
    srtPath: opts.srtPath,
    workDir,
    safeZoneCompliant: opts.safeZoneCompliant,
    voiceUsed: opts.voiceUsed,
  });
  const outputPathFallback = opts.outputPath ?? prepared.outputPath;
  const scorecard = await buildVideoScorecard({
    mp4Path: outputPathFallback,
    srtPath: opts.srtPath,
    safeZoneCompliant: opts.safeZoneCompliant,
    voiceUsed: opts.voiceUsed,
  });
  if (lastError) console.warn(`captioned_optimizer_fallback: ${String(lastError)}`);
  return { outputPath: outputPathFallback, report: prepared.report, scorecard };
}