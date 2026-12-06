/**
 * Final MP4 quality gate (M15.1) — file existence alone is never success.
 * Checks duration/streams + visual diversity / stock usage signals.
 */
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import fs from "node:fs";
import { getFFprobeCommand } from "../utils/platform.js";

const execFileAsync = promisify(execFile);

export interface FinalMp4GateInput {
  videoPath: string;
  visualScore?: number;
  visualPassed?: boolean;
  stockCount?: number;
  svgCount?: number;
  solidFallbackCount?: number;
  sceneCount?: number;
  failReasons?: string[];
  minDurationSec?: number;
  maxDurationSec?: number;
  /** User-requested duration (M15.4). When set, |actual − target| must be ≤ toleranceSec. */
  targetDurationSec?: number;
  durationToleranceSec?: number;
}

export interface FinalMp4GateResult {
  passed: boolean;
  failReasons: string[];
  durationSec?: number;
  width?: number;
  height?: number;
  hasAudio?: boolean;
}

export async function evaluateFinalMp4Gate(input: FinalMp4GateInput): Promise<FinalMp4GateResult> {
  const failReasons: string[] = [];
  const minDur = input.minDurationSec ?? 8;
  const maxDur = input.maxDurationSec ?? 90;

  if (!input.videoPath || !fs.existsSync(input.videoPath)) {
    return { passed: false, failReasons: ["missing_final_mp4"] };
  }
  const st = fs.statSync(input.videoPath);
  if (st.size < 50_000) failReasons.push("final_mp4_too_small");

  let durationSec: number | undefined;
  let width: number | undefined;
  let height: number | undefined;
  let hasAudio = false;

  try {
    const { stdout } = await execFileAsync(getFFprobeCommand(), [
      "-v",
      "error",
      "-show_entries",
      "stream=codec_type,width,height",
      "-show_entries",
      "format=duration,size",
      "-of",
      "json",
      input.videoPath,
    ]);
    const data = JSON.parse(stdout) as {
      format?: { duration?: string };
      streams?: Array<{ codec_type?: string; width?: number; height?: number }>;
    };
    durationSec = Number(data.format?.duration || 0);
    const v = data.streams?.find((s) => s.codec_type === "video");
    width = v?.width;
    height = v?.height;
    hasAudio = !!data.streams?.some((s) => s.codec_type === "audio");
    if (!v) failReasons.push("no_video_stream");
    if (!hasAudio) failReasons.push("no_audio_stream");
    if (!(durationSec >= minDur)) failReasons.push("duration_too_short");
    if (durationSec > maxDur) failReasons.push("duration_too_long");
    if (
      typeof input.targetDurationSec === "number" &&
      Number.isFinite(input.targetDurationSec) &&
      input.targetDurationSec > 0
    ) {
      const tol =
        typeof input.durationToleranceSec === "number" && Number.isFinite(input.durationToleranceSec)
          ? Math.max(0.25, input.durationToleranceSec)
          : 1;
      if (!Number.isFinite(durationSec) || Math.abs(durationSec - input.targetDurationSec) > tol) {
        failReasons.push(
          `duration_target_mismatch:actual=${durationSec}:target=${input.targetDurationSec}:tol=${tol}`
        );
      }
    }
    if (width && height && (width < 720 || height < 1280)) failReasons.push("resolution_below_720x1280");
  } catch (e) {
    failReasons.push(`ffprobe_failed:${e instanceof Error ? e.message.slice(0, 80) : "err"}`);
  }

  if (input.visualPassed === false) failReasons.push("visual_gate_failed");
  if ((input.solidFallbackCount || 0) > 0 && (input.stockCount || 0) === 0) {
    failReasons.push("solid_without_stock");
  }
  const scenes = Math.max(1, input.sceneCount || 1);
  const svgRatio = (input.svgCount || 0) / scenes;
  if (svgRatio >= 1) failReasons.push("final_all_svg_scenes");
  // VP-42: SVG/stripe majority without stock must not ship as production primary
  if (svgRatio > 0.5 && (input.stockCount || 0) === 0) {
    failReasons.push("final_svg_majority_without_stock");
  }
  if ((input.stockCount || 0) === 0 && svgRatio > 0) {
    failReasons.push("final_no_stock_photos");
  }
  for (const r of input.failReasons || []) {
    if (
      /all_scenes_svg|near_identical|low_complexity|stock_configured_but_unused|all_scenes_solid|placeholder_primary|majority_svg/.test(
        r
      )
    ) {
      failReasons.push(r);
    }
  }

  return {
    passed: failReasons.length === 0,
    failReasons: [...new Set(failReasons)],
    durationSec,
    width,
    height,
    hasAudio,
  };
}
