import { execFile } from "node:child_process";
import { promisify } from "node:util";
import fs from "node:fs";
import path from "node:path";
import { getFFmpegCommand } from "../../utils/platform.js";
import { logger } from "../../utils/logger.js";

const execFileAsync = promisify(execFile);

/** Bright palette — avoid near-black stills when AI image providers fail. */
const STILL_COLORS = ["0x2a6fdb", "0xe85d04", "0x2d6a4f", "0x9b2226", "0x0077b6", "0xd4a373"] as const;

function pickStillColor(seed?: string): string {
  if (!seed) return STILL_COLORS[Math.floor(Math.random() * STILL_COLORS.length)];
  let h = 0;
  for (let i = 0; i < seed.length; i++) h = (h + seed.charCodeAt(i) * (i + 1)) % STILL_COLORS.length;
  return STILL_COLORS[h];
}

/** Procedural vertical still via lavfi (always free/local). Never pure black. */
export async function ffmpegMakeStill(
  outPath: string,
  opts?: { color?: string; width?: number; height?: number; label?: string }
): Promise<string> {
  const w = opts?.width ?? 1080;
  const h = opts?.height ?? 1920;
  const color = opts?.color ?? pickStillColor(opts?.label);
  const label = (opts?.label || "AI Reel").replace(/[:\\']/g, " ");
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  const ffmpeg = getFFmpegCommand();
  // Soft highlight band + label — not a black frame
  const vf = [
    `drawbox=x=0:y=0:w=${w}:h=${Math.floor(h * 0.35)}:color=white@0.18:t=fill`,
    `drawtext=text='${label.slice(0, 40)}':fontcolor=white:fontsize=48:x=(w-text_w)/2:y=(h-text_h)/2`,
  ].join(",");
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
    // drawtext/drawbox may fail without fontconfig — plain bright color still (not black)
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
  logger.info("ffmpeg still created", { outPath, color });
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
