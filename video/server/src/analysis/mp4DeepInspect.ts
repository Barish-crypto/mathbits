/**
 * M15.3.2 deep MP4 inspection — timeline sampling, black/freeze/dup/silence.
 * Freeze / duplicate / placeholder detections are HEURISTIC (byte+luma), not optical flow.
 * No hardcoded success score (no automatic 90).
 */
import fs from "node:fs";
import path from "node:path";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { getFFmpegCommand, getFFprobeCommand } from "../utils/platform.js";
import { accumulateSilenceSec } from "../audio/audioScore.js";
import { parsePositiveDurationSec } from "../utils/finiteNumber.js";
import { finiteProbeDurationSec } from "./finiteDuration.js";
import {
  extractFrameSeries1Fps,
  sampleTimestamps1Fps,
  type FreezeSegment,
} from "./frameSeries.js";
import {
  envelope,
  meanConfidence,
  weightedScore,
  type BreakdownPart,
  type ScoreEnvelope,
} from "./calibration.js";

const execFileAsync = promisify(execFile);

export interface FrameFinding {
  timestamp: number;
  framePath: string;
  visualFinding: string;
  severity: "info" | "warning" | "critical";
  evidence: string[];
  meanLuma?: number;
  bytes: number;
}

export interface DeepMp4Report {
  path: string;
  exists: boolean;
  bytes: number;
  durationSec?: number;
  width?: number;
  height?: number;
  fps?: number;
  videoCodec?: string;
  audioCodec?: string;
  hasVideo: boolean;
  hasAudio: boolean;
  audioDurationSec?: number;
  avMismatchSec?: number;
  silenceRatio?: number;
  clipped?: boolean;
  blackRatio?: number;
  freezeEvents: number;
  duplicatePairs: number;
  /** QA frame 1 frame/giây: số frame đã kiểm tra + mốc giây frame lỗi. */
  sampledFrameCount: number;
  blackSeconds: number[];
  duplicateSeconds: number[];
  lowMotionSeconds: number[];
  freezeSegments: FreezeSegment[];
  longestFreezeSec: number;
  frozenRatio: number;
  savedFramePaths: string[];
  placeholderSuspects: number;
  frames: FrameFinding[];
  envelope: ScoreEnvelope;
  gateFailed: boolean;
  failReasons: string[];
}

export { finiteProbeDurationSec };

/** QA frame 1 frame/giây trên toàn bộ thời lượng (90s -> 90 mốc). */
export function sampleTimestamps(durationSec: number): number[] {
  return sampleTimestamps1Fps(durationSec);
}

async function probeFull(mp4Path: string): Promise<{
  durationSec?: number;
  width?: number;
  height?: number;
  fps?: number;
  videoCodec?: string;
  audioCodec?: string;
  hasVideo: boolean;
  hasAudio: boolean;
  audioDurationSec?: number;
  error?: string;
}> {
  try {
    const { stdout } = await execFileAsync(getFFprobeCommand(), [
      "-v",
      "error",
      "-show_entries",
      "stream=codec_type,codec_name,width,height,r_frame_rate,avg_frame_rate,duration",
      "-show_entries",
      "format=duration,size",
      "-of",
      "json",
      mp4Path,
    ]);
    const data = JSON.parse(stdout) as {
      format?: { duration?: string };
      streams?: Array<{
        codec_type?: string;
        codec_name?: string;
        width?: number;
        height?: number;
        r_frame_rate?: string;
        avg_frame_rate?: string;
        duration?: string;
      }>;
    };
    const v = data.streams?.find((s) => s.codec_type === "video");
    const a = data.streams?.find((s) => s.codec_type === "audio");
    const parseFps = (r?: string) => {
      if (!r || r === "0/0") return undefined;
      const [n, d] = r.split("/").map(Number);
      if (!d) {
        const raw = Number(r);
        return Number.isFinite(raw) && raw > 0 ? raw : undefined;
      }
      if (!Number.isFinite(n) || !Number.isFinite(d) || d === 0) return undefined;
      const fps = n / d;
      return Number.isFinite(fps) && fps > 0 ? fps : undefined;
    };
    const durationSec = parsePositiveDurationSec(data.format?.duration ?? v?.duration);
    const audioDurationSec = a?.duration != null ? parsePositiveDurationSec(a.duration) : 0;
    const width =
      typeof v?.width === "number" && Number.isFinite(v.width) && v.width > 0
        ? Math.floor(v.width)
        : undefined;
    const height =
      typeof v?.height === "number" && Number.isFinite(v.height) && v.height > 0
        ? Math.floor(v.height)
        : undefined;
    return {
      durationSec: durationSec > 0 ? durationSec : undefined,
      width,
      height,
      fps: parseFps(v?.avg_frame_rate || v?.r_frame_rate),
      videoCodec: v?.codec_name,
      audioCodec: a?.codec_name,
      hasVideo: !!v,
      hasAudio: !!a,
      audioDurationSec: audioDurationSec > 0 ? audioDurationSec : undefined,
    };
  } catch (e) {
    return {
      hasVideo: false,
      hasAudio: false,
      error: e instanceof Error ? e.message.slice(0, 120) : "ffprobe_err",
    };
  }
}

async function detectSilenceRatio(mediaPath: string, durationSec: number): Promise<{ ratio: number; clipped: boolean }> {
  if (!(durationSec > 0)) return { ratio: 1, clipped: false };
  try {
    const { stderr } = await execFileAsync(
      getFFmpegCommand(),
      ["-i", mediaPath, "-af", "silencedetect=noise=-35dB:d=0.35,astats=metadata=1:reset=1", "-f", "null", "-"],
      { timeout: 90_000 }
    );
    const text = String(stderr || "");
    const starts = [...text.matchAll(/silence_start:\s*([\d.]+)/g)].map((m) => parseFloat(m[1]));
    const ends = [...text.matchAll(/silence_end:\s*([\d.]+)/g)].map((m) => parseFloat(m[1]));
    const silenceSec = accumulateSilenceSec(starts, ends, durationSec);
    const peak = text.match(/Peak_level:\s*([-\d.]+)/i);
    const peakN = peak ? Number(peak[1]) : Number.NaN;
    const clipped = Number.isFinite(peakN) && peakN >= -0.2;
    const ratioRaw =
      Number.isFinite(silenceSec) && Number.isFinite(durationSec) && durationSec > 0
        ? silenceSec / durationSec
        : 1;
    const ratio = Number.isFinite(ratioRaw) ? Math.min(1, Math.max(0, ratioRaw)) : 1;
    return { ratio, clipped };
  } catch {
    return { ratio: 0, clipped: false };
  }
}

export async function deepInspectMp4(mp4Path: string, outDir: string): Promise<DeepMp4Report> {
  const failReasons: string[] = [];
  const warnings: string[] = [];
  const limitations: string[] = [
    "Luma/delta đo trên frame thu nhỏ 270x480 trích 1 frame/giây — không thay OCR/vision QA",
    "Freeze/dup đo pixel thật 1 frame/giây (delta + changedFraction); placeholder vẫn HEURISTIC",
    "Subtitle burn-in visibility not OCR'd in this inspector",
  ];

  const report: DeepMp4Report = {
    path: mp4Path,
    exists: fs.existsSync(mp4Path),
    bytes: 0,
    hasVideo: false,
    hasAudio: false,
    freezeEvents: 0,
    duplicatePairs: 0,
    sampledFrameCount: 0,
    blackSeconds: [],
    duplicateSeconds: [],
    lowMotionSeconds: [],
    freezeSegments: [],
    longestFreezeSec: 0,
    frozenRatio: 0,
    savedFramePaths: [],
    placeholderSuspects: 0,
    frames: [],
    envelope: envelope({
      score: null,
      status: "FAILED",
      confidence: 0,
      evidence: [],
      warnings: [],
      limitations,
      breakdown: [],
    }),
    gateFailed: true,
    failReasons,
  };

  if (!report.exists) {
    failReasons.push("missing_final_mp4");
    report.envelope = envelope({
      score: null,
      status: "FAILED",
      confidence: 1,
      evidence: [mp4Path, "FILE_NOT_FOUND"],
      warnings: [],
      limitations,
      breakdown: [],
      gateFailed: true,
    });
    return report;
  }

  report.bytes = fs.statSync(mp4Path).size;
  if (report.bytes < 50_000) failReasons.push("final_mp4_too_small");

  const probe = await probeFull(mp4Path);
  if (probe.error) failReasons.push(`ffprobe_failed:${probe.error}`);
  report.durationSec = probe.durationSec;
  report.width = probe.width;
  report.height = probe.height;
  report.fps = probe.fps;
  report.videoCodec = probe.videoCodec;
  report.audioCodec = probe.audioCodec;
  report.hasVideo = probe.hasVideo;
  report.hasAudio = probe.hasAudio;
  report.audioDurationSec = probe.audioDurationSec ?? probe.durationSec;

  if (!probe.hasVideo) failReasons.push("no_video_stream");
  if (!probe.hasAudio) failReasons.push("no_audio_stream");
  if (
    typeof probe.width === "number" &&
    Number.isFinite(probe.width) &&
    typeof probe.height === "number" &&
    Number.isFinite(probe.height) &&
    (probe.width < 720 || probe.height < 1280)
  ) {
    failReasons.push("resolution_below_720x1280");
  }
  if (typeof probe.fps === "number" && Number.isFinite(probe.fps) && probe.fps < 23) {
    failReasons.push("fps_below_23");
  }
  if (
    typeof probe.durationSec === "number" &&
    Number.isFinite(probe.durationSec) &&
    probe.durationSec < 5
  ) {
    failReasons.push("duration_too_short");
  }

  if (
    probe.hasAudio &&
    typeof probe.durationSec === "number" &&
    Number.isFinite(probe.durationSec) &&
    probe.durationSec > 0
  ) {
    const sil = await detectSilenceRatio(mp4Path, probe.durationSec);
    const ratio = Number.isFinite(sil.ratio) ? sil.ratio : 1;
    report.silenceRatio = ratio;
    report.clipped = sil.clipped;
    if (ratio > 0.45) {
      failReasons.push("excessive_silence");
      warnings.push(`silenceRatio=${ratio.toFixed(2)}`);
    } else if (ratio > 0.25) {
      warnings.push(`elevated_silence=${ratio.toFixed(2)}`);
    }
    if (sil.clipped) warnings.push("possible_audio_clipping");
  }

  if (
    typeof probe.durationSec === "number" &&
    Number.isFinite(probe.durationSec) &&
    typeof probe.audioDurationSec === "number" &&
    Number.isFinite(probe.audioDurationSec)
  ) {
    report.avMismatchSec = Math.abs(probe.durationSec - probe.audioDurationSec);
    if (Number.isFinite(report.avMismatchSec) && report.avMismatchSec > 0.75) {
      failReasons.push("av_duration_mismatch");
      warnings.push(`avMismatchSec=${report.avMismatchSec.toFixed(2)}`);
    }
  }

  // QA frame 1 frame/giây trên toàn bộ thời lượng, một lượt ffmpeg duy
  // nhất (Abigail 2026-12-18): freeze/duplicate/black theo từng giây,
  // mốc giây frame lỗi để nhảy đúng chỗ; chỉ giữ JPG frame lỗi + đại diện.
  fs.mkdirSync(outDir, { recursive: true });
  const durationForSampling =
    typeof probe.durationSec === "number" && Number.isFinite(probe.durationSec)
      ? probe.durationSec
      : 8;
  const stamps = sampleTimestamps(durationForSampling);
  const series = probe.hasVideo
    ? await extractFrameSeries1Fps({ mp4Path, durationSec: durationForSampling, outDir })
    : null;
  const frames: FrameFinding[] = [];
  if (series) {
    const a = series.analysis;
    report.sampledFrameCount = a.sampledFrameCount;
    report.blackSeconds = a.blackSeconds;
    report.duplicateSeconds = a.duplicateSeconds;
    report.lowMotionSeconds = a.lowMotionSeconds;
    report.freezeSegments = a.freezeSegments;
    report.longestFreezeSec = a.longestFreezeSec;
    report.frozenRatio = a.frozenRatio;
    report.freezeEvents = a.freezeEvents;
    report.duplicatePairs = a.duplicatePairs;
    report.blackRatio = a.blackRatio;
    report.savedFramePaths = series.savedFramePaths;
    const savedByTs = new Map<number, string>();
    for (const fp of series.savedFramePaths) {
      const m = path.basename(fp).match(/_t_([\d_]+)s\.jpg$/);
      if (m) savedByTs.set(Number(m[1].replace("_", ".")), fp);
    }
    for (const s of a.samples) {
      let visualFinding = "ok";
      let severity: FrameFinding["severity"] = "info";
      if (s.black) {
        visualFinding = "black_or_near_black";
        severity = "critical";
      } else if (s.duplicateOfPrev) {
        visualFinding = "duplicate_frame";
        severity = "warning";
      } else if (s.lowMotion) {
        visualFinding = "low_motion";
        severity = "warning";
      } else if (s.meanLuma < 25) {
        visualFinding = "HEURISTIC:placeholder_or_low_detail_suspect";
        severity = "warning";
        report.placeholderSuspects++;
      }
      frames.push({
        timestamp: s.timestampSec,
        framePath: savedByTs.get(s.timestampSec) ?? "",
        visualFinding,
        severity,
        evidence: [
          `ts=${s.timestampSec}`,
          `yavg=${s.meanLuma}`,
          s.deltaFromPrev !== null ? `delta=${s.deltaFromPrev}` : "delta=n/a",
        ],
        meanLuma: s.meanLuma,
        bytes: 0,
      });
    }
    if (a.blackSeconds.length > 0) {
      warnings.push(`blackSeconds=${a.blackSeconds.slice(0, 20).join(",")}`);
    }
    for (const seg of a.freezeSegments) {
      warnings.push(`freeze ${seg.startSec}s-${seg.endSec}s (${seg.durationSec}s)`);
    }
    if (a.duplicatePairs > 0 && a.freezeSegments.length === 0) {
      warnings.push(`duplicateSeconds=${a.duplicateSeconds.slice(0, 20).join(",")}`);
    }
    if (a.lowMotionSeconds.length >= Math.max(4, Math.floor(a.sampledFrameCount * 0.25))) {
      warnings.push(
        `lowMotionSeconds=${a.lowMotionSeconds.length}/${a.sampledFrameCount} (hình gần như đứng yên, chỉ chữ/thanh nhỏ đổi)`
      );
    }
  }
  report.frames = frames;

  if (frames.length < 4) {
    warnings.push(`low_sample_count=${frames.length}`);
  }

  const blackCount = report.blackSeconds.length;
  if (frames.length && (report.blackRatio ?? 0) >= 0.85) failReasons.push("mostly_black_frames");
  else if ((report.blackRatio ?? 0) >= 0.35) {
    failReasons.push("abnormal_black_segments");
    warnings.push(`blackRatio=${(report.blackRatio ?? 0).toFixed(2)}`);
  }

  // Mid-video black (not only edges)
  const mid = frames.filter((f) => {
    const d = finiteProbeDurationSec(probe.durationSec, 1);
    return f.timestamp > d * 0.2 && f.timestamp < d * 0.8;
  });
  if (mid.length && mid.filter((f) => f.visualFinding === "black_or_near_black").length / mid.length >= 0.5) {
    failReasons.push("black_segment_mid_video");
  }

  if (report.placeholderSuspects >= Math.max(2, Math.floor(frames.length * 0.4))) {
    warnings.push(`HEURISTIC:placeholderSuspects=${report.placeholderSuspects}`);
    if ((report.blackRatio ?? 0) >= 0.35) {
      failReasons.push("placeholder_stretch_suspect_HEURISTIC");
    }
  }


  // Breakdown scoring — no pretty defaults
  const parts: BreakdownPart[] = [];

  const streamScore = !probe.hasVideo
    ? null
    : Math.max(
        0,
        100 -
          (typeof probe.width === "number" && Number.isFinite(probe.width) && probe.width >= 1080
            ? 0
            : 15) -
          (typeof probe.fps === "number" && Number.isFinite(probe.fps) && probe.fps >= 29 ? 0 : 10) -
          (failReasons.includes("duration_too_short") ? 40 : 0)
      );
  parts.push({
    id: "streams",
    score: streamScore,
    weight: 20,
    reason: `codec=${probe.videoCodec}/${probe.audioCodec} ${probe.width}x${probe.height} @${
      typeof probe.fps === "number" && Number.isFinite(probe.fps) ? probe.fps.toFixed(1) : "?"
    }fps`,
    evidence: [`videoCodec=${probe.videoCodec}`, `audioCodec=${probe.audioCodec}`, `res=${probe.width}x${probe.height}`],
    confidence: probe.hasVideo ? 0.95 : 0,
  });

  const silenceRatio =
    typeof report.silenceRatio === "number" && Number.isFinite(report.silenceRatio)
      ? report.silenceRatio
      : 0;
  const blackRatio =
    typeof report.blackRatio === "number" && Number.isFinite(report.blackRatio)
      ? report.blackRatio
      : frames.length
        ? 0
        : 1;
  let audioScore: number | null = null;
  if (!probe.hasAudio) audioScore = null;
  else {
    audioScore = 100;
    if (silenceRatio > 0.45) audioScore = 20;
    else if (silenceRatio > 0.25) audioScore = 55;
    if (report.clipped) audioScore = Math.min(audioScore, 60);
  }
  parts.push({
    id: "audio",
    score: audioScore,
    weight: 15,
    reason: probe.hasAudio
      ? `silenceRatio=${silenceRatio.toFixed(2)} clipped=${!!report.clipped}`
      : "no audio stream",
    evidence: [`hasAudio=${probe.hasAudio}`, `silenceRatio=${report.silenceRatio ?? "n/a"}`],
    confidence: probe.hasAudio ? 0.8 : 1,
  });

  parts.push({
    id: "black_frames",
    score: frames.length ? Math.round(100 * (1 - blackRatio)) : null,
    weight: 20,
    reason: `blackRatio=${blackRatio.toFixed(2)} blackCount=${blackCount}/${frames.length}`,
    evidence: frames.filter((f) => f.severity === "critical").map((f) => `t=${f.timestamp}:${f.visualFinding}`),
    confidence: frames.length >= 4 ? 0.85 : 0.4,
  });

  parts.push({
    id: "freeze_dup",
    score: frames.length
      ? Math.max(
          0,
          100 -
            Math.round(report.frozenRatio * 120) -
            Math.max(0, report.longestFreezeSec - 2) * 8 -
            Math.min(24, report.duplicatePairs * 2)
        )
      : null,
    weight: 15,
    reason: `1fps freezeEvents=${report.freezeEvents} longestFreezeSec=${report.longestFreezeSec} frozenRatio=${report.frozenRatio} duplicatePairs=${report.duplicatePairs}`,
    evidence: [
      "kind=HEURISTIC",
      `freezeEvents=${report.freezeEvents}`,
      `duplicatePairs=${report.duplicatePairs}`,
    ],
    confidence: frames.length >= 4 ? 0.85 : 0.3,
  });

  parts.push({
    id: "placeholder",
    score: frames.length
      ? Math.max(0, 100 - report.placeholderSuspects * Math.round(100 / Math.max(1, frames.length)))
      : null,
    weight: 10,
    reason: `HEURISTIC placeholderSuspects=${report.placeholderSuspects}`,
    evidence: [
      "kind=HEURISTIC",
      ...frames.filter((f) => f.visualFinding.includes("placeholder")).map((f) => `t=${f.timestamp}`),
    ],
    confidence: 0.45,
  });

  parts.push({
    id: "av_match",
    score:
      report.avMismatchSec == null
        ? probe.hasAudio
          ? 80
          : null
        : Math.max(0, 100 - report.avMismatchSec * 40),
    weight: 10,
    reason: `avMismatchSec=${report.avMismatchSec ?? "n/a"}`,
    evidence: [`avMismatchSec=${report.avMismatchSec ?? "n/a"}`],
    confidence: report.avMismatchSec != null ? 0.75 : 0.4,
  });

  parts.push({
    id: "sample_coverage",
    score: frames.length >= Math.max(4, stamps.length - 1) ? 100 : frames.length >= 4 ? 75 : frames.length > 0 ? 40 : null,
    weight: 10,
    reason: `samples=${frames.length}/${stamps.length} (1 frame/giây)`,
    evidence: [`sampledFrameCount=${report.sampledFrameCount}`, ...report.savedFramePaths.slice(0, 12)],
    confidence: frames.length ? 0.9 : 0,
  });

  const criticalFails = failReasons.some((r) =>
    /missing_final|no_video|mostly_black|black_segment_mid|placeholder_stretch|ffprobe_failed|final_mp4_too_small/.test(
      r
    )
  );

  let status: ScoreEnvelope["status"] = "COMPLETED";
  let score = weightedScore(parts);

  if (!probe.hasVideo || failReasons.includes("missing_final_mp4")) {
    status = "FAILED";
    score = null;
  } else if (frames.length === 0) {
    status = "INSUFFICIENT_EVIDENCE";
    score = null;
    limitations.push("No frames extracted — cannot assign MP4 quality score");
  } else if (criticalFails) {
    status = "FAILED";
    // keep numeric score as diagnostic but mark gateFailed
  } else if (failReasons.length || warnings.length) {
    status = "PARTIAL";
  }

  if (frames.length > 0 && frames.length < 4 && status === "COMPLETED") {
    status = "PARTIAL";
    warnings.push("insufficient_timeline_coverage");
  }

  report.gateFailed =
    criticalFails ||
    !probe.hasVideo ||
    !probe.hasAudio ||
    (typeof report.blackRatio === "number" &&
      Number.isFinite(report.blackRatio) &&
      report.blackRatio >= 0.85);
  report.failReasons = failReasons;
  report.envelope = envelope({
    score: status === "INSUFFICIENT_EVIDENCE" ? null : score,
    status,
    confidence: meanConfidence(parts),
    evidence: [mp4Path, ...frames.slice(0, 8).map((f) => f.framePath), ...failReasons.map((r) => `fail:${r}`)],
    warnings,
    limitations,
    breakdown: parts,
    gateFailed: report.gateFailed,
  });

  return report;
}
