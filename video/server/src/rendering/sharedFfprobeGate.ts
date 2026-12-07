/**
 * Shared structural ffprobe gate for classic free-produce and Virtual Studio.
 * File existence alone is never success — require non-empty + video + (optional) H.264 + duration.
 */
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import fs from "node:fs";
import { getFFprobeCommand } from "../utils/platform.js";
import { parsePositiveDurationSec } from "../utils/finiteNumber.js";
import {
  DURATION_MATCH_TOLERANCE_SEC,
  durationWithinTolerance,
} from "../pipeline/durationIntegrity.js";

const execFileAsync = promisify(execFile);

export interface SharedFfprobeGateInput {
  videoPath: string;
  /** Default 2048 — empty/corrupt stubs fail. Classic free path may raise this. */
  minBytes?: number;
  minDurationSec?: number;
  maxDurationSec?: number;
  /** When set, |actual − target| must be ≤ toleranceSec. */
  targetDurationSec?: number;
  durationToleranceSec?: number;
  /** Classic free path typically true; silent VP demos may set false. */
  requireAudio?: boolean;
  /** Default true — libx264 / H.264 / avc1. */
  requireH264?: boolean;
  minWidth?: number;
  minHeight?: number;
}

export interface SharedFfprobeGateResult {
  passed: boolean;
  failReasons: string[];
  durationSec?: number;
  width?: number;
  height?: number;
  videoCodec?: string;
  hasAudio?: boolean;
  sizeBytes?: number;
}

const H264_RE = /^(h264|avc1|libx264)$/i;

export async function evaluateSharedFfprobeGate(
  input: SharedFfprobeGateInput
): Promise<SharedFfprobeGateResult> {
  const failReasons: string[] = [];
  const minBytesRaw = input.minBytes ?? 2048;
  const minBytes =
    typeof minBytesRaw === "number" && Number.isFinite(minBytesRaw) && minBytesRaw > 0
      ? minBytesRaw
      : 2048;
  const requireAudio = input.requireAudio === true;
  const requireH264 = input.requireH264 !== false;

  if (!input.videoPath || !fs.existsSync(input.videoPath)) {
    return { passed: false, failReasons: ["missing_final_mp4"] };
  }

  const st = fs.statSync(input.videoPath);
  const sizeBytes = st.size;
  if (sizeBytes < minBytes) failReasons.push("final_mp4_too_small");

  let durationSec: number | undefined;
  let width: number | undefined;
  let height: number | undefined;
  let videoCodec: string | undefined;
  let hasAudio = false;

  try {
    const { stdout } = await execFileAsync(getFFprobeCommand(), [
      "-v",
      "error",
      "-show_entries",
      "stream=codec_type,codec_name,width,height",
      "-show_entries",
      "format=duration,size",
      "-of",
      "json",
      input.videoPath,
    ]);
    const data = JSON.parse(stdout) as {
      format?: { duration?: string };
      streams?: Array<{
        codec_type?: string;
        codec_name?: string;
        width?: number;
        height?: number;
      }>;
    };
    durationSec = parsePositiveDurationSec(data.format?.duration);
    const v = data.streams?.find((s) => s.codec_type === "video");
    width =
      typeof v?.width === "number" && Number.isFinite(v.width) && v.width > 0
        ? Math.floor(v.width)
        : undefined;
    height =
      typeof v?.height === "number" && Number.isFinite(v.height) && v.height > 0
        ? Math.floor(v.height)
        : undefined;
    videoCodec = v?.codec_name;
    hasAudio = !!data.streams?.some((s) => s.codec_type === "audio");

    if (!v) failReasons.push("no_video_stream");
    if (requireH264 && v && !H264_RE.test(String(v.codec_name || ""))) {
      failReasons.push(`not_h264:${v.codec_name || "unknown"}`);
    }
    if (requireAudio && !hasAudio) failReasons.push("no_audio_stream");
    if (!(Number.isFinite(durationSec) && durationSec > 0)) {
      failReasons.push("ffprobe_duration_missing");
    } else {
      if (
        typeof input.minDurationSec === "number" &&
        Number.isFinite(input.minDurationSec) &&
        durationSec < input.minDurationSec
      ) {
        failReasons.push("duration_too_short");
      }
      if (
        typeof input.maxDurationSec === "number" &&
        Number.isFinite(input.maxDurationSec) &&
        durationSec > input.maxDurationSec
      ) {
        failReasons.push("duration_too_long");
      }
      if (
        typeof input.targetDurationSec === "number" &&
        Number.isFinite(input.targetDurationSec) &&
        input.targetDurationSec > 0
      ) {
        const tol =
          typeof input.durationToleranceSec === "number" &&
          Number.isFinite(input.durationToleranceSec)
            ? Math.max(0.25, input.durationToleranceSec)
            : DURATION_MATCH_TOLERANCE_SEC;
        if (!durationWithinTolerance(durationSec, input.targetDurationSec, tol)) {
          failReasons.push(
            `duration_target_mismatch:actual=${durationSec}:target=${input.targetDurationSec}:tol=${tol}`
          );
        }
      }
    }
    if (
      typeof input.minWidth === "number" &&
      Number.isFinite(input.minWidth) &&
      typeof input.minHeight === "number" &&
      Number.isFinite(input.minHeight) &&
      width != null &&
      height != null &&
      (width < input.minWidth || height < input.minHeight)
    ) {
      failReasons.push(`resolution_below_${input.minWidth}x${input.minHeight}`);
    }
  } catch (e) {
    failReasons.push(`ffprobe_failed:${e instanceof Error ? e.message.slice(0, 80) : "err"}`);
  }

  return {
    passed: failReasons.length === 0,
    failReasons: [...new Set(failReasons)],
    durationSec,
    width,
    height,
    videoCodec,
    hasAudio,
    sizeBytes,
  };
}

/** VP demo / studio defaults — silent H.264 OK; duration ±1s of plan when target set. */
export function virtualStudioFfprobeGateOpts(
  videoPath: string,
  targetDurationSec?: number
): SharedFfprobeGateInput {
  const target =
    typeof targetDurationSec === "number" && Number.isFinite(targetDurationSec) && targetDurationSec > 0
      ? targetDurationSec
      : undefined;
  return {
    videoPath,
    minBytes: 2048,
    minDurationSec: 0.5,
    maxDurationSec: target != null ? Math.max(120, target + 5) : 120,
    targetDurationSec: target,
    durationToleranceSec: 1,
    requireAudio: false,
    requireH264: true,
  };
}
