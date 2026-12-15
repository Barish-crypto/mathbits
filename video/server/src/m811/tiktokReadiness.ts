/**
 * M8.11 TikTok readiness + deterministic retention pass.
 *
 * This is infrastructure, not a manual edit: after a CREATE job renders, it measures
 * static/freeze ratio, audio, captions and stream basics; when the source is not
 * TikTok-ready it applies a reproducible FFmpeg motion/re-encode pass, re-measures,
 * and only then exposes the primary MP4.
 *
 * HONESTY: this is a technical/retention heuristic. It is not a prediction of views,
 * watch time, or virality. A READY result means "no obvious technical/retention blocker",
 * not "this will go viral".
 */
import fs from "node:fs";
import path from "node:path";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { getFFmpegCommand, getFFprobeCommand } from "../utils/platform.js";
import { deepInspectMp4 } from "../analysis/mp4DeepInspect.js";
import { analyzeSubtitlesCalibrated } from "../analysis/subtitleCalibrated.js";

const execFileAsync = promisify(execFile);

export type TikTokReadinessStatus = "READY" | "OPTIMIZED" | "NEEDS_OPTIMIZATION" | "NEEDS_REVIEW";
export type TikTokCheckStatus = "PASS" | "WARN" | "FAIL";

export interface TikTokReadinessCheck {
  id: string;
  label: string;
  status: TikTokCheckStatus;
  value: string;
  threshold: string;
  action?: string;
}

export interface TikTokReadinessReport {
  schemaVersion: "m811.tiktok-readiness.v1";
  status: TikTokReadinessStatus;
  /** 0-100 technical/retention readiness; not a virality score. */
  score: number;
  analyzedAt: string;
  sourcePath: string;
  outputPath?: string;
  optimized: boolean;
  needsOptimization: boolean;
  metrics: {
    durationSec: number | null;
    width: number | null;
    height: number | null;
    fps: number | null;
    overallBitrateKbps: number | null;
    audioCodec: string | null;
    hasAudio: boolean;
    voiceUsed: boolean;
    silenceRatio: number | null;
    clipped: boolean | null;
    freezeEvents: number;
    freezeDurationSec: number;
    freezeRatio: number;
    longestFreezeSec: number;
    duplicatePairs: number;
    blackRatio: number | null;
    subtitleCues: number;
    subtitleScore: number | null;
    subtitleIssues: number;
    safeZoneCompliant: boolean;
  };
  checks: TikTokReadinessCheck[];
  blockers: string[];
  warnings: string[];
  disclaimer: string;
}

export interface PrepareTikTokReadyParams {
  mp4Path: string;
  srtPath?: string;
  workDir?: string;
  safeZoneCompliant?: boolean;
  voiceUsed?: boolean;
}

export interface PrepareTikTokReadyResult {
  report: TikTokReadinessReport;
  /** Path the job should expose as its primary video (optimized when possible). */
  outputPath: string;
  optimized: boolean;
  attempts: number;
}

interface FreezeIntervals {
  events: number;
  totalSec: number;
  longestSec: number;
  intervals: Array<{ start: number; end: number }>;
}

export function mergeFreezeIntervals(intervals: Array<{ start: number; end: number }>): Array<{ start: number; end: number }> {
  const sorted = [...intervals].sort((a, b) => a.start - b.start);
  const merged: Array<{ start: number; end: number }> = [];
  for (const iv of sorted) {
    const last = merged[merged.length - 1];
    // freezedetect splits one static beat into many micro-intervals whose
    // exact boundaries vary by ffmpeg version; beats separated by a
    // sub-0.35s blip are one freeze event, not many. Total/longest freeze
    // duration still counts the full span, so the gate is not weakened.
    if (last && iv.start <= last.end + 0.35) last.end = Math.max(last.end, iv.end);
    else merged.push({ ...iv });
  }
  return merged;
}

async function detectFreezeIntervals(mp4Path: string): Promise<FreezeIntervals> {
  try {
    const { stderr } = await execFileAsync(
      getFFmpegCommand(),
      ["-hide_banner", "-i", mp4Path, "-vf", "freezedetect=n=0.001:d=0.3", "-map", "0:v", "-f", "null", "-"],
      { timeout: 180_000, maxBuffer: 20 * 1024 * 1024 }
    );
    const text = String(stderr || "");
    const starts = [...text.matchAll(/freeze_start:\s*([0-9.]+)/g)].map((m) => Number(m[1]));
    const durs = [...text.matchAll(/freeze_duration:\s*([0-9.]+)/g)].map((m) => Number(m[1]));
    const raw = starts.map((s, i) => ({ start: s, end: s + (durs[i] ?? 0) })).filter((iv) => Number.isFinite(iv.start) && Number.isFinite(iv.end) && iv.end > iv.start);
    const intervals = mergeFreezeIntervals(raw);
    return {
      events: intervals.length,
      totalSec: Number(intervals.reduce((sum, iv) => sum + (iv.end - iv.start), 0).toFixed(3)),
      longestSec: Number((intervals.reduce((max, iv) => Math.max(max, iv.end - iv.start), 0)).toFixed(3)),
      intervals,
    };
  } catch {
    return { events: 0, totalSec: 0, longestSec: 0, intervals: [] };
  }
}

function overallBitrateKbps(bytes: number, durationSec: number | null): number | null {
  if (!Number.isFinite(bytes) || bytes <= 0) return null;
  if (!Number.isFinite(durationSec) || durationSec == null || durationSec <= 0) return null;
  return Math.round((bytes * 8 / 1000) / durationSec);
}

function check(
  id: string,
  label: string,
  status: TikTokCheckStatus,
  value: string,
  threshold: string,
  action?: string
): TikTokReadinessCheck {
  return { id, label, status, value, threshold, action };
}

export async function analyzeTikTokReadiness(opts: {
  mp4Path: string;
  srtPath?: string;
  safeZoneCompliant?: boolean;
  voiceUsed?: boolean;
  optimized?: boolean;
}): Promise<TikTokReadinessReport> {
  const analyzedAt = new Date().toISOString();
  const workDir = path.dirname(opts.mp4Path);
  const inspectDir = path.join(workDir, "qa_frames_tiktok");
  fs.mkdirSync(inspectDir, { recursive: true });

  const deep = await deepInspectMp4(opts.mp4Path, inspectDir);
  const freeze = await detectFreezeIntervals(opts.mp4Path);
  const duration = typeof deep.durationSec === "number" && Number.isFinite(deep.durationSec) ? deep.durationSec : null;
  const bitrate = overallBitrateKbps(deep.bytes, duration);
  const sub = analyzeSubtitlesCalibrated({
    subsPath: opts.srtPath,
    workDir,
    mediaDurationSec: duration,
  });
  const voiceUsed = Boolean(opts.voiceUsed);
  const safeZone = opts.safeZoneCompliant !== false;
  const freezeRatio = duration != null && duration > 0 ? freeze.totalSec / duration : 0;

  const checks: TikTokReadinessCheck[] = [];

  const resolutionOk = !!deep.width && !!deep.height && deep.width >= 1080 && deep.height >= 1920;
  const fpsOk = typeof deep.fps === "number" && deep.fps >= 30;
  const durationOk = duration != null && duration >= 8 && duration <= 120;
  const containerStatus: TikTokCheckStatus =
    resolutionOk && fpsOk && durationOk
      ? "PASS"
      : (deep.width != null && deep.height != null && deep.width >= 720 && deep.height >= 1280 &&
          (deep.fps == null || deep.fps >= 23) && duration != null && duration >= 5)
        ? "WARN"
        : "FAIL";
  checks.push(
    check(
      "container",
      "Định dạng 9:16 / độ phân giải / fps / độ dài",
      containerStatus,
      `${deep.width ?? "?"}x${deep.height ?? "?"} @ ${deep.fps ?? "?"}fps · ${duration?.toFixed(1) ?? "?"}s`,
      "1080x1920, >=30fps, 8–120s (mặc định 90s)",
      containerStatus === "FAIL" ? "Render lại ở 1080x1920/30–60fps, 8–120s." : undefined
    )
  );

  const bitrateStatus: TikTokCheckStatus = bitrate != null && bitrate >= 2500 ? "PASS" : bitrate != null && bitrate >= 1500 ? "WARN" : "FAIL";
  checks.push(
    check(
      "bitrate",
      "Độ phân bit tổng (thông số kỹ thuật)",
      bitrateStatus,
      bitrate != null ? `${bitrate} kbps` : "unknown",
      ">= 2500 kbps cho 1080p60",
      bitrate != null && bitrate < 2500 ? "Re-encode CRF 18 để giảm nén/mờ chữ." : undefined
    )
  );

  const motionStatus: TikTokCheckStatus =
    freezeRatio <= 0.15 && freeze.longestSec <= 2.5
      ? "PASS"
      : freezeRatio <= 0.35 && freeze.longestSec <= 4.5
        ? "WARN"
        : "FAIL";
  checks.push(
    check(
      "motion",
      "Động lượng / khung hình tĩnh",
      motionStatus,
      `freeze ${freeze.totalSec.toFixed(2)}/${duration?.toFixed(2) ?? "?"}s (${(freezeRatio * 100).toFixed(1)}%), dài nhất ${freeze.longestSec.toFixed(2)}s`,
      "<= 15% thời lượng, longest <= 2.5s",
      motionStatus === "FAIL" ? "Áp dụng motion pass (zoom/pan) + re-encode." : undefined
    )
  );

  const silence = typeof deep.silenceRatio === "number" && Number.isFinite(deep.silenceRatio) ? deep.silenceRatio : null;
  const clipped = deep.clipped === true;
  const audioStatus: TikTokCheckStatus =
    deep.hasAudio && silence != null && silence <= 0.25 && !clipped
      ? "PASS"
      : deep.hasAudio && silence != null && silence <= 0.45 && !clipped
        ? "WARN"
        : "FAIL";
  checks.push(
    check(
      "audio",
      "Âm thanh / im lặng / cắt",
      audioStatus,
      deep.hasAudio ? `silence=${silence?.toFixed(2) ?? "?"}, clipped=${clipped ? "yes" : "no"}` : "no audio stream",
      "has audio, silence <= 25%, không clipping",
      !deep.hasAudio ? "Thiếu audio stream." : clipped ? "Giảm peak / re-normalize." : silence != null && silence > 0.25 ? "Giảm đoạn im lặng hoặc thêm nhạc/narration." : undefined
    )
  );

  checks.push(
    check(
      "voice",
      "Giọng đọc (nếu có)",
      voiceUsed ? "PASS" : "WARN",
      voiceUsed ? "voice + music" : "music only",
      "voiceover được khuyến nghị; music-only vẫn có thể đăng",
      voiceUsed ? undefined : "Cân nhắc voiceover tiếng Việt; nếu không, caption phải đủ mạnh."
    )
  );

  let captionStatus: TikTokCheckStatus = "WARN";
  let captionValue = "no SRT";
  if (opts.srtPath && fs.existsSync(opts.srtPath)) {
    captionValue = `${sub.cues} cues · score ${sub.score ?? "?"} · issues ${sub.issues.length}`;
    if (sub.cues < 3) captionStatus = "FAIL";
    else if (sub.issues.some((i) => i.severity === "critical")) captionStatus = "FAIL";
    else if (sub.issues.length > 0 || (sub.score != null && sub.score < 90)) captionStatus = "WARN";
    else captionStatus = "PASS";
  }
  checks.push(
    check(
      "captions",
      "Caption / SRT",
      captionStatus,
      captionValue,
      ">= 3 cues, không critical, score >= 90",
      captionStatus === "FAIL" ? "Sửa SRT (thời lượng, overlap, rỗng) rồi re-render/burn." : captionStatus === "WARN" ? "Rà caption trước khi đăng; có thể dùng auto-caption của TikTok." : undefined
    )
  );

  checks.push(
    check(
      "safe_zone",
      "Vùng an toàn TikTok",
      safeZone ? "PASS" : "FAIL",
      safeZone ? "compliant" : "not compliant",
      "safe-zone 9:16",
      safeZone ? undefined : "Tránh chữ/nhãn ở vùng UI TikTok; re-render hoặc crop."
    )
  );

  const criticalFail = deep.gateFailed || deep.failReasons.some((r) =>
    /missing_final|no_video|mostly_black|black_segment_mid|placeholder_stretch|ffprobe_failed|final_mp4_too_small|excessive_silence|av_duration_mismatch/.test(r)
  );
  const integrityStatus: TikTokCheckStatus = criticalFail ? "FAIL" : deep.failReasons.length > 0 || deep.envelope.status === "PARTIAL" ? "WARN" : "PASS";
  checks.push(
    check(
      "integrity",
      "Tính toàn vẹn file / black / placeholder",
      integrityStatus,
      `gateFailed=${deep.gateFailed ? "yes" : "no"}, failReasons=${deep.failReasons.length}, black=${deep.blackRatio?.toFixed(2) ?? "?"}`,
      "không gate-fail, không black/placeholder nghiêm trọng",
      criticalFail ? "File có lỗi nghiêm trọng; không nên đăng." : undefined
    )
  );

  const blockers = checks.filter((c) => c.status === "FAIL").map((c) => c.id);
  const warnings = checks.filter((c) => c.status === "WARN").map((c) => c.id);
  const score = Math.round(checks.reduce((sum, c) => sum + (c.status === "PASS" ? 100 : c.status === "WARN" ? 65 : 0), 0) / checks.length);

  const needsOptimization =
    blockers.length > 0 ||
    freezeRatio > 0.15 ||
    (bitrate != null && bitrate < 2500) ||
    !opts.srtPath;

  const status: TikTokReadinessStatus = blockers.length > 0
    ? "NEEDS_REVIEW"
    : opts.optimized
      ? "OPTIMIZED"
      : needsOptimization
        ? "NEEDS_OPTIMIZATION"
        : "READY";

  return {
    schemaVersion: "m811.tiktok-readiness.v1",
    status,
    score,
    analyzedAt,
    sourcePath: opts.mp4Path,
    optimized: Boolean(opts.optimized),
    needsOptimization,
    metrics: {
      durationSec: duration,
      width: deep.width ?? null,
      height: deep.height ?? null,
      fps: deep.fps ?? null,
      overallBitrateKbps: bitrate,
      audioCodec: deep.audioCodec ?? null,
      hasAudio: deep.hasAudio,
      voiceUsed,
      silenceRatio: silence,
      clipped,
      freezeEvents: freeze.events,
      freezeDurationSec: freeze.totalSec,
      freezeRatio: Number(freezeRatio.toFixed(4)),
      longestFreezeSec: freeze.longestSec,
      duplicatePairs: deep.duplicatePairs,
      blackRatio: deep.blackRatio ?? null,
      subtitleCues: sub.cues,
      subtitleScore: sub.score ?? null,
      subtitleIssues: sub.issues.length,
      safeZoneCompliant: safeZone,
    },
    checks,
    blockers,
    warnings,
    disclaimer:
      "TikTok readiness là heuristic kỹ thuật/retention (static, audio, caption, độ phân giải), không phải dự báo view, watch time hoặc viral.",
  };
}

/**
 * Encode tail for the readiness optimizer: H.264 High profile, yuv420p,
 * AAC-LC 48kHz stereo, faststart moov. Exported for compatibility tests —
 * Windows' default player and TikTok both accept this combination, while
 * HEVC/AV1/yuv422/10-bit or 96kHz AAC (loudnorm upsampling) do not play
 * reliably there.
 */
export function buildTikTokOptimizeEncodeArgs(outFps: number): string[] {
  return [
    "-c:v",
    "libx264",
    "-preset",
    "veryfast",
    "-crf",
    "18",
    "-profile:v",
    "high",
    "-level:v",
    outFps > 30 ? "4.2" : "4.1",
    "-pix_fmt",
    "yuv420p",
    "-c:a",
    "aac",
    "-profile:a",
    "aac_low",
    "-b:a",
    "192k",
    "-ar",
    "48000",
    "-ac",
    "2",
    "-movflags",
    "+faststart",
  ];
}

export async function optimizeTikTokVideo(opts: {
  inputPath: string;
  outputPath: string;
  srtPath?: string;
  workDir?: string;
  motion?: number;
  burnSubtitles?: boolean;
}): Promise<{ outputPath: string; bytes: number }> {
  if (!fs.existsSync(opts.inputPath)) throw new Error(`input_mp4_missing:${opts.inputPath}`);
  const workDir = opts.workDir ?? path.dirname(opts.inputPath);
  fs.mkdirSync(workDir, { recursive: true });
  fs.mkdirSync(path.dirname(opts.outputPath), { recursive: true });

  const probe = await execFileAsync(
    getFFprobeCommand(),
    [
      "-v",
      "error",
      "-select_streams",
      "v:0",
      "-show_entries",
      "stream=avg_frame_rate,r_frame_rate",
      "-show_entries",
      "format=duration",
      "-of",
      "json",
      opts.inputPath,
    ],
    { timeout: 30_000 }
  );
  const parsed = JSON.parse(String(probe.stdout)) as {
    format?: { duration?: string };
    streams?: Array<{ avg_frame_rate?: string; r_frame_rate?: string }>;
  };
  const parseFps = (raw?: string): number => {
    if (!raw || raw === "0/0") return 30;
    const [n, d] = raw.split("/").map(Number);
    if (!Number.isFinite(n) || !Number.isFinite(d) || d === 0) return 30;
    return n / d > 0 ? n / d : 30;
  };
  const fps = parseFps(parsed.streams?.[0]?.avg_frame_rate || parsed.streams?.[0]?.r_frame_rate);
  const duration = Number.parseFloat(String(parsed.format?.duration ?? "0"));
  // Follow the source fps (gate accepts >=30) instead of forcing 60: zoompan
  // at 60fps + preset slow made readiness optimization alone take ~1min on
  // 2-core CI runners for a 12s clip.
  const outFps = Math.min(60, Math.max(30, Math.round(fps)));
  const frames = Math.max(1, Math.round((Number.isFinite(duration) && duration > 0 ? duration : 10) * outFps));
  const motion = Number.isFinite(opts.motion ?? 0.22) ? Math.min(0.6, Math.max(0.05, opts.motion ?? 0.22)) : 0.22;

  const filters = [
    "scale=1152:2048:flags=lanczos",
    `zoompan=z='1+${motion}*on/${frames}':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=1:s=1080x1920:fps=${outFps}`,
  ];
  let localSrt: string | null = null;
  if (opts.burnSubtitles && opts.srtPath && fs.existsSync(opts.srtPath)) {
    // The subtitles filter resolves relative paths next to the input file, not the process cwd.
    // Copy next to the work dir and run ffmpeg with cwd=workDir so the basename resolves.
    localSrt = path.join(workDir, `.tiktok_subtitles_${process.pid}.srt`);
    fs.copyFileSync(opts.srtPath, localSrt);
    filters.push(
      `subtitles=${path.basename(localSrt)}:force_style='FontName=Malgun Gothic,FontSize=24,PrimaryColour=&H00FFFFFF,OutlineColour=&H00000000,BorderStyle=1,Outline=2,ShadowColour=&H80000000,Shadow=1,Alignment=2,MarginV=140'`
    );
  }

  const args = [
    "-hide_banner",
    "-y",
    "-i",
    opts.inputPath,
    "-vf",
    filters.join(","),
    // loudnorm upsamples to 192kHz internally; without resampling back the
    // AAC stream lands at 96kHz, which Windows Media Foundation / TikTok
    // handle poorly. Pin the whole encode to the broadly compatible
    // H.264 High + yuv420p + AAC-LC 48kHz stereo + faststart profile.
    "-af",
    "loudnorm=I=-14:TP=-1.5:LRA=11,aresample=48000",
    ...buildTikTokOptimizeEncodeArgs(outFps),
    opts.outputPath,
  ];
  try {
    await execFileAsync(getFFmpegCommand(), args, {
      cwd: workDir,
      timeout: 10 * 60_000,
      maxBuffer: 20 * 1024 * 1024,
    });
  } finally {
    if (localSrt) {
      try {
        fs.unlinkSync(localSrt);
      } catch {
        // best-effort temp cleanup
      }
    }
  }
  const bytes = fs.statSync(opts.outputPath).size;
  if (bytes < 50_000) throw new Error("optimized_mp4_too_small");
  return { outputPath: opts.outputPath, bytes };
}

export async function prepareTikTokReadyVideo(opts: PrepareTikTokReadyParams): Promise<PrepareTikTokReadyResult> {
  const workDir = opts.workDir ?? path.dirname(opts.mp4Path);
  const source = await analyzeTikTokReadiness({
    mp4Path: opts.mp4Path,
    srtPath: opts.srtPath,
    safeZoneCompliant: opts.safeZoneCompliant,
    voiceUsed: opts.voiceUsed,
    optimized: false,
  });

  if (!source.needsOptimization) {
    return { report: { ...source, outputPath: opts.mp4Path }, outputPath: opts.mp4Path, optimized: false, attempts: 0 };
  }

  let best: { report: TikTokReadinessReport; outputPath: string } | null = null;
  let attempts = 0;
  const motions = [0.22, 0.35];

  for (let i = 0; i < motions.length; i += 1) {
    attempts += 1;
    const outputPath = path.join(workDir, i === 0 ? "tiktok_ready.mp4" : "tiktok_ready_pass2.mp4");
    try {
      await optimizeTikTokVideo({
        inputPath: opts.mp4Path,
        outputPath,
        srtPath: opts.srtPath,
        workDir,
        motion: motions[i],
        burnSubtitles: true,
      });
      const final = await analyzeTikTokReadiness({
        mp4Path: outputPath,
        srtPath: opts.srtPath,
        safeZoneCompliant: opts.safeZoneCompliant,
        voiceUsed: opts.voiceUsed,
        optimized: true,
      });
      if (final.status !== "NEEDS_REVIEW") {
        return { report: { ...final, outputPath }, outputPath, optimized: true, attempts };
      }
      if (!best || final.score > best.report.score) best = { report: final, outputPath };
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      const failed: TikTokReadinessReport = {
        ...source,
        outputPath: opts.mp4Path,
        status: "NEEDS_REVIEW",
        needsOptimization: true,
        warnings: [...source.warnings, `tiktok_optimization_failed: ${message}`],
        blockers: [...new Set([...source.blockers, "optimization_failed"])],
      };
      return { report: failed, outputPath: opts.mp4Path, optimized: false, attempts };
    }
  }

  if (best) return { report: { ...best.report, outputPath: best.outputPath }, outputPath: best.outputPath, optimized: true, attempts };
  return { report: source, outputPath: opts.mp4Path, optimized: false, attempts };
}