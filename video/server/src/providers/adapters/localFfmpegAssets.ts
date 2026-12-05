import { execFile } from "node:child_process";
import { promisify } from "node:util";
import fs from "node:fs";
import path from "node:path";
import { getFFmpegCommand } from "../../utils/platform.js";
import { logger } from "../../utils/logger.js";

const execFileAsync = promisify(execFile);

/** Procedural vertical still via lavfi (always free/local). */
export async function ffmpegMakeStill(
  outPath: string,
  opts?: { color?: string; width?: number; height?: number; label?: string }
): Promise<string> {
  const w = opts?.width ?? 1080;
  const h = opts?.height ?? 1920;
  const color = opts?.color ?? "0x1a1a2e";
  const label = (opts?.label || "AI Reel").replace(/[:\\]/g, " ");
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  const ffmpeg = getFFmpegCommand();
  const vf = `drawtext=text='${label.slice(0, 40)}':fontcolor=white:fontsize=48:x=(w-text_w)/2:y=(h-text_h)/2`;
  try {
    await execFileAsync(ffmpeg, [
      "-y",
      "-f",
      "lavfi",
      "-i",
      `color=c=${color}:s=${w}x${h}:d=1`,
      "-vf",
      vf,
      "-frames:v",
      "1",
      outPath,
    ]);
  } catch {
    // drawtext may fail without fontconfig — plain color still
    await execFileAsync(ffmpeg, [
      "-y",
      "-f",
      "lavfi",
      "-i",
      `color=c=${color}:s=${w}x${h}:d=1`,
      "-frames:v",
      "1",
      outPath,
    ]);
  }
  logger.info("ffmpeg still created", { outPath });
  return outPath;
}

/** Soft background tone (free local music substitute). */
export async function ffmpegMakeTone(
  outPath: string,
  durationSec: number,
  freq = 220
): Promise<string> {
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  const ffmpeg = getFFmpegCommand();
  await execFileAsync(ffmpeg, [
    "-y",
    "-f",
    "lavfi",
    "-i",
    `sine=frequency=${freq}:sample_rate=44100:duration=${durationSec}`,
    "-af",
    "volume=0.08",
    outPath,
  ]);
  return outPath;
}

export async function ffmpegHealth(): Promise<{ ok: boolean; error?: string }> {
  try {
    await execFileAsync(getFFmpegCommand(), ["-version"]);
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e) };
  }
}
