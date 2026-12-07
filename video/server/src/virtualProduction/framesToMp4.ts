/**
 * Module H — FFmpeg frames (PPM sequence) → MP4 + optional ffprobe.
 */
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import fs from "node:fs";
import path from "node:path";
import { getFFmpegCommand, getFFprobeCommand } from "../utils/platform.js";
import { logger } from "../utils/logger.js";
import { parsePositiveDurationSec } from "../utils/finiteNumber.js";

const execFileAsync = promisify(execFile);

/** Encode fps — NaN/≤0 → 24 (never pass "NaN" to ffmpeg -framerate). */
export function clampVpEncodeFps(fps: unknown): number {
  return typeof fps === "number" && Number.isFinite(fps) && fps > 0 ? fps : 24;
}

/** Bed volume for VP mux — NaN/Infinity → 0.12, clamped to [0.02, 1]. */
export function clampVpMusicVolume(vol: unknown, fallback = 0.12): number {
  const fb = typeof fallback === "number" && Number.isFinite(fallback) ? fallback : 0.12;
  const n = typeof vol === "number" && Number.isFinite(vol) ? vol : fb;
  const safe = Number.isFinite(n) ? n : 0.12;
  return Math.min(1, Math.max(0.02, safe));
}

export async function encodeFramesToMp4(opts: {
  framesDir: string;
  outputPath: string;
  fps: number;
  /** pattern relative to framesDir */
  pattern?: string;
  /**
   * M24: optional video encode args after `-i` (e.g. libx264 CRF from cinematic preset).
   * When omitted, keeps legacy libx264 +faststart defaults.
   */
  videoEncodeArgs?: string[];
}): Promise<string> {
  const ffmpeg = getFFmpegCommand();
  const outDir = path.dirname(opts.outputPath);
  if (!fs.existsSync(outDir)) fs.mkdirSync(outDir, { recursive: true });

  const pattern = opts.pattern || "frame_%06d.ppm";
  const input = path.join(opts.framesDir, pattern);
  const fps = clampVpEncodeFps(opts.fps);

  const encodeTail =
    opts.videoEncodeArgs && opts.videoEncodeArgs.length > 0
      ? opts.videoEncodeArgs
      : ["-c:v", "libx264", "-pix_fmt", "yuv420p", "-movflags", "+faststart"];

  const args = ["-y", "-framerate", String(fps), "-i", input, ...encodeTail, opts.outputPath];

  logger.info("VP frames→MP4", { ffmpeg, outputPath: opts.outputPath, fps });
  await execFileAsync(ffmpeg, args, { windowsHide: true, maxBuffer: 8 * 1024 * 1024 });
  if (!fs.existsSync(opts.outputPath)) {
    throw new Error(`MP4 missing after encode: ${opts.outputPath}`);
  }
  return opts.outputPath;
}

/** Mux optional voice (+ quiet music) onto a silent VP MP4. */
export async function muxAudioOntoVideo(opts: {
  videoPath: string;
  outputPath: string;
  voicePath?: string;
  musicPath?: string;
  musicVolume?: number;
}): Promise<string> {
  const ffmpeg = getFFmpegCommand();
  const outDir = path.dirname(opts.outputPath);
  if (!fs.existsSync(outDir)) fs.mkdirSync(outDir, { recursive: true });

  if (!opts.voicePath && !opts.musicPath) {
    if (opts.videoPath !== opts.outputPath) {
      fs.copyFileSync(opts.videoPath, opts.outputPath);
    }
    return opts.outputPath;
  }

  const args: string[] = ["-y", "-i", opts.videoPath];
  const filterParts: string[] = [];
  let audioMap = "0:a?";
  if (opts.voicePath && fs.existsSync(opts.voicePath)) {
    args.push("-i", opts.voicePath);
    if (opts.musicPath && fs.existsSync(opts.musicPath)) {
      const vol = clampVpMusicVolume(opts.musicVolume ?? 0.12);
      args.push("-i", opts.musicPath);
      filterParts.push(
        `[1:a]volume=1[voice];[2:a]volume=${vol}[music];[voice][music]amix=inputs=2:duration=first:dropout_transition=2[aout]`
      );
      audioMap = "[aout]";
    } else {
      audioMap = "1:a";
    }
  } else if (opts.musicPath && fs.existsSync(opts.musicPath)) {
    args.push("-i", opts.musicPath);
    audioMap = "1:a";
  }

  args.push("-map", "0:v");
  if (filterParts.length) {
    args.push("-filter_complex", filterParts.join(";"), "-map", audioMap);
  } else {
    args.push("-map", audioMap);
  }
  args.push(
    "-c:v",
    "copy",
    "-c:a",
    "aac",
    "-shortest",
    "-movflags",
    "+faststart",
    opts.outputPath
  );

  try {
    await execFileAsync(ffmpeg, args, { windowsHide: true, maxBuffer: 8 * 1024 * 1024 });
  } catch (e) {
    logger.warn("VP audio mux failed — copying silent video", {
      error: e instanceof Error ? e.message : String(e),
    });
    fs.copyFileSync(opts.videoPath, opts.outputPath);
  }
  return opts.outputPath;
}

export async function ffprobeDurationSec(filePath: string): Promise<number | undefined> {
  try {
    const ffprobe = getFFprobeCommand();
    const { stdout } = await execFileAsync(
      ffprobe,
      ["-v", "error", "-show_entries", "format=duration", "-of", "json", filePath],
      { windowsHide: true, maxBuffer: 2 * 1024 * 1024 }
    );
    const j = JSON.parse(stdout) as { format?: { duration?: string } };
    const d = parsePositiveDurationSec(j.format?.duration);
    return d > 0 ? d : undefined;
  } catch {
    return undefined;
  }
}
