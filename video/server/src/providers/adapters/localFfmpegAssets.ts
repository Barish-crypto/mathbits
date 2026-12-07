import { execFile } from "node:child_process";
import { promisify } from "node:util";
import fs from "node:fs";
import path from "node:path";
import { getFFmpegCommand } from "../../utils/platform.js";
import { logger } from "../../utils/logger.js";

const execFileAsync = promisify(execFile);

/** Bright palette — never near-black when AI image providers fail. */
const STILL_COLORS = ["0x2a6fdb", "0xe85d04", "0x2d6a4f", "0x9b2226", "0x0077b6", "0xd4a373", "0x6a4c93", "0x38b000"] as const;

function pickStillColor(seed?: string): string {
  if (!seed) return STILL_COLORS[Math.floor(Math.random() * STILL_COLORS.length)];
  let h = 0;
  for (let i = 0; i < seed.length; i++) h = (h + seed.charCodeAt(i) * (i + 1)) % STILL_COLORS.length;
  return STILL_COLORS[h];
}

function escapeDrawText(s: string): string {
  return s
    .replace(/\\/g, "")
    .replace(/:/g, " ")
    .replace(/'/g, "")
    .replace(/%/g, "")
    .replace(/\n/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 48);
}

/** True if PNG looks too dark/empty (tiny or missing). */
export function isSuspiciousStill(filePath: string): boolean {
  try {
    if (!fs.existsSync(filePath)) return true;
    const st = fs.statSync(filePath);
    // Near-empty / failed encode
    if (st.size < 800) return true;
    return false;
  } catch {
    return true;
  }
}

/**
 * Procedural vertical still via lavfi (always free/local).
 * Soft highlight bands + optional label — never pure black.
 */
export async function ffmpegMakeStill(
  outPath: string,
  opts?: { color?: string; width?: number; height?: number; label?: string }
): Promise<string> {
  const wRaw = opts?.width ?? 1080;
  const hRaw = opts?.height ?? 1920;
  const w =
    typeof wRaw === "number" && Number.isFinite(wRaw) && wRaw > 0 ? Math.floor(wRaw) : 1080;
  const h =
    typeof hRaw === "number" && Number.isFinite(hRaw) && hRaw > 0 ? Math.floor(hRaw) : 1920;
  const color = opts?.color ?? pickStillColor(opts?.label);
  const label = escapeDrawText(opts?.label || "AI Reel");
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  const ffmpeg = getFFmpegCommand();

  const band1 = Math.floor(h * 0.28);
  const band2 = Math.floor(h * 0.55);
  const vf = [
    `drawbox=x=0:y=0:w=${w}:h=${band1}:color=white@0.22:t=fill`,
    `drawbox=x=0:y=${band2}:w=${w}:h=${h - band2}:color=black@0.12:t=fill`,
    `drawbox=x=${Math.floor(w * 0.08)}:y=${Math.floor(h * 0.38)}:w=${Math.floor(w * 0.84)}:h=${Math.floor(h * 0.12)}:color=white@0.12:t=fill`,
    `drawtext=text='${label}':fontcolor=white:fontsize=42:x=(w-text_w)/2:y=(h-text_h)/2`,
  ].join(",");

  const tryWrite = async (useVf: boolean) => {
    const args = [
      "-y",
      "-f",
      "lavfi",
      "-i",
      `color=c=${color}:s=${w}x${h}:d=1`,
      ...(useVf ? ["-vf", vf] : []),
      "-frames:v",
      "1",
      outPath,
    ];
    await execFileAsync(ffmpeg, args);
  };

  try {
    await tryWrite(true);
  } catch {
    // drawtext may fail without fonts — plain bright color still (not black)
    await tryWrite(false);
  }

  if (isSuspiciousStill(outPath)) {
    // Force a known bright color rewrite
    const fallbackColor = "0x2a6fdb";
    await execFileAsync(ffmpeg, [
      "-y",
      "-f",
      "lavfi",
      "-i",
      `color=c=${fallbackColor}:s=${w}x${h}:d=1`,
      "-frames:v",
      "1",
      outPath,
    ]);
  }

  logger.info("ffmpeg still created", { outPath, color, label: label.slice(0, 24) });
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
