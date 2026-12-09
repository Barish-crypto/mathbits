import fs from "node:fs";
import path from "node:path";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { getFFmpegCommand } from "../../utils/platform.js";
import type { DomainSceneFrame } from "../types.js";
import { domainFrameToLavfi } from "./domainLavfi.js";

const execFileAsync = promisify(execFile);

function resolveFont(): string | null {
  if (process.env.FFMPEG_DRAWTEXT_FONT && fs.existsSync(process.env.FFMPEG_DRAWTEXT_FONT)) {
    return process.env.FFMPEG_DRAWTEXT_FONT;
  }
  const candidates = [
    "C:/Windows/Fonts/arial.ttf",
    "C:/Windows/Fonts/segoeui.ttf",
    "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf",
  ];
  return candidates.find((p) => fs.existsSync(p)) || null;
}

async function renderDomainFramePng(
  outPng: string,
  frame: DomainSceneFrame,
  w: number,
  h: number
): Promise<void> {
  const font = resolveFont();
  const vf = domainFrameToLavfi(frame, w, h, font);
  await execFileAsync(
    getFFmpegCommand(),
    [
      "-y",
      "-f",
      "lavfi",
      "-i",
      `color=c=0x020617:s=${w}x${h}:d=0.04`,
      "-vf",
      vf,
      "-frames:v",
      "1",
      outPng,
    ],
    { maxBuffer: 16 * 1024 * 1024 }
  );
  if (!fs.existsSync(outPng) || fs.statSync(outPng).size < 1000) {
    throw new Error(`domain frame png missing: ${outPng}`);
  }
}

/**
 * State-driven domain clip: sample frames across timeline → PNG seq → H.264 silent MP4.
 * Parallel to renderAlgorithmClipMp4; does not modify algorithmViz.
 */
export async function renderDomainClipMp4(
  outMp4Path: string,
  frames: DomainSceneFrame[],
  opts?: {
    width?: number;
    height?: number;
    durationSec?: number;
    motionFps?: number;
    outFps?: number;
  }
): Promise<{ mp4Path: string; frameCount: number; posterPng: string }> {
  if (!frames.length) throw new Error("renderDomainClipMp4: empty frames");
  const w = opts?.width ?? 1080;
  const h = opts?.height ?? 1920;
  const durationSec = Math.max(1, opts?.durationSec ?? 55);
  const motionFps = opts?.motionFps ?? 12;
  const outFps = opts?.outFps ?? 30;

  const workDir = path.dirname(outMp4Path);
  fs.mkdirSync(workDir, { recursive: true });
  const seqDir = path.join(
    workDir,
    `_dom_seq_${path.basename(outMp4Path, path.extname(outMp4Path)).replace(/[^a-zA-Z0-9_-]/g, "_")}`
  );
  fs.mkdirSync(seqDir, { recursive: true });

  const sampleCount = Math.max(1, Math.round(durationSec * motionFps));
  for (let i = 0; i < sampleCount; i++) {
    const t01 = sampleCount === 1 ? 0 : i / (sampleCount - 1);
    const idx = Math.min(frames.length - 1, Math.floor(t01 * (frames.length - 1)));
    const frame = frames[idx]!;
    const png = path.join(seqDir, `f_${String(i).padStart(5, "0")}.png`);
    await renderDomainFramePng(png, frame, w, h);
  }
  const posterPng = outMp4Path.replace(/\.mp4$/i, "_poster.png");
  fs.copyFileSync(path.join(seqDir, "f_00000.png"), posterPng);

  // Constrained VBR (no CRF+bitrate) — matches M4.1 encodeProfiles honesty for Create/lab.
  await execFileAsync(
    getFFmpegCommand(),
    [
      "-y",
      "-framerate",
      String(motionFps),
      "-i",
      "f_%05d.png",
      "-vf",
      `fps=${outFps},format=yuv420p`,
      "-t",
      durationSec.toFixed(3),
      "-c:v",
      "libx264",
      "-preset",
      "medium",
      "-b:v",
      "2.5M",
      "-maxrate",
      "8M",
      "-bufsize",
      "16M",
      "-pix_fmt",
      "yuv420p",
      "-an",
      "-movflags",
      "+faststart",
      path.resolve(outMp4Path),
    ],
    { cwd: seqDir, maxBuffer: 32 * 1024 * 1024 }
  );
  if (!fs.existsSync(outMp4Path) || fs.statSync(outMp4Path).size < 8_000) {
    throw new Error(`domain clip missing/too small: ${outMp4Path}`);
  }
  try {
    fs.rmSync(seqDir, { recursive: true, force: true });
  } catch {
    /* keep on failure */
  }
  return { mp4Path: outMp4Path, frameCount: sampleCount, posterPng };
}
