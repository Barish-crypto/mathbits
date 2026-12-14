/**
 * M8.11 — Build TikTok upload MP4 with cover.png as a 1s still prepended (default cover frame).
 */
import { execFile } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { promisify } from "node:util";
import { getFFmpegCommand, getFFprobeCommand } from "../utils/platform.js";

const execFileAsync = promisify(execFile);

export const TIKTOK_UPLOAD_W = 1080;
export const TIKTOK_UPLOAD_H = 1920;
export const TIKTOK_UPLOAD_FPS = 60;
export const TIKTOK_COVER_STILL_SEC = 1;
export const TIKTOK_UPLOAD_CRF = 18;
export const TIKTOK_UPLOAD_AUDIO_BITRATE = "192k";

const SCALE_PAD = `scale=${TIKTOK_UPLOAD_W}:${TIKTOK_UPLOAD_H}:force_original_aspect_ratio=decrease,pad=${TIKTOK_UPLOAD_W}:${TIKTOK_UPLOAD_H}:(ow-iw)/2:(oh-ih)/2,setsar=1`;

/** Documented concat re-encode graph (inputs 0=cover, 1=cover silence, 2=main video [, 3=main silence if needed]). */
export function buildTikTokCoverConcatFilterComplex(hasMainAudio: boolean): string {
  const vNorm = `${SCALE_PAD},fps=${TIKTOK_UPLOAD_FPS},format=yuv420p`;
  const aNorm = "aresample=48000,aformat=sample_fmts=fltp:channel_layouts=stereo";
  if (hasMainAudio) {
    return [
      `[0:v]${vNorm}[v0]`,
      `[2:v]${vNorm}[v1]`,
      `[v0][v1]concat=n=2:v=1:a=0[vout]`,
      `[1:a]${aNorm},asetpts=PTS-STARTPTS[a0]`,
      `[2:a]${aNorm},asetpts=PTS-STARTPTS[a1]`,
      `[a0][a1]concat=n=2:v=0:a=1[aout]`,
    ].join(";");
  }
  return [
    `[0:v]${vNorm}[v0]`,
    `[2:v]${vNorm}[v1]`,
    `[v0][v1]concat=n=2:v=1:a=0[vout]`,
    `[1:a]${aNorm},asetpts=PTS-STARTPTS[a0]`,
    `[3:a]${aNorm},asetpts=PTS-STARTPTS[a1]`,
    `[a0][a1]concat=n=2:v=0:a=1[aout]`,
  ].join(";");
}

async function probeHasAudio(videoMp4: string, ffprobePath: string): Promise<boolean> {
  const { stdout } = await execFileAsync(
    ffprobePath,
    ["-v", "error", "-select_streams", "a", "-show_entries", "stream=codec_type", "-of", "csv=p=0", videoMp4],
    { maxBuffer: 1024 * 1024, windowsHide: true }
  );
  return stdout.trim().length > 0;
}

async function probeDurationSec(videoMp4: string, ffprobePath: string): Promise<number> {
  const { stdout } = await execFileAsync(
    ffprobePath,
    ["-v", "error", "-show_entries", "format=duration", "-of", "default=noprint_wrappers=1:nokey=1", videoMp4],
    { maxBuffer: 1024 * 1024, windowsHide: true }
  );
  const n = Number(stdout.trim());
  if (!Number.isFinite(n) || n <= 0) {
    throw new Error(`Could not probe duration for ${videoMp4}`);
  }
  return n;
}

export async function buildTikTokUploadVideo(params: {
  coverPng: string;
  videoMp4: string;
  outPath: string;
  ffmpegPath?: string;
}): Promise<void> {
  const ffmpeg = params.ffmpegPath ?? getFFmpegCommand();
  if (!fs.existsSync(params.coverPng)) {
    throw new Error(`Cover PNG not found: ${params.coverPng}`);
  }
  if (!fs.existsSync(params.videoMp4)) {
    throw new Error(`Source video not found: ${params.videoMp4}`);
  }
  fs.mkdirSync(path.dirname(params.outPath), { recursive: true });

  const ffprobe = getFFprobeCommand();
  let hasMainAudio = false;
  try {
    hasMainAudio = await probeHasAudio(params.videoMp4, ffprobe);
  } catch {
    hasMainAudio = false;
  }
  let mainVideoDurSec = 0;
  if (!hasMainAudio) {
    mainVideoDurSec = await probeDurationSec(params.videoMp4, ffprobe);
  }

  const filterComplex = buildTikTokCoverConcatFilterComplex(hasMainAudio);
  const args: string[] = [
    "-y",
    "-hide_banner",
    "-v",
    "error",
    "-loop",
    "1",
    "-framerate",
    String(TIKTOK_UPLOAD_FPS),
    "-t",
    String(TIKTOK_COVER_STILL_SEC),
    "-i",
    params.coverPng,
    "-f",
    "lavfi",
    "-t",
    String(TIKTOK_COVER_STILL_SEC),
    "-i",
    "anullsrc=channel_layout=stereo:sample_rate=48000",
    "-i",
    params.videoMp4,
  ];
  if (!hasMainAudio) {
    args.push(
      "-f",
      "lavfi",
      "-t",
      String(mainVideoDurSec),
      "-i",
      "anullsrc=channel_layout=stereo:sample_rate=48000"
    );
  }
  args.push(
    "-filter_complex",
    filterComplex,
    "-map",
    "[vout]",
    "-map",
    "[aout]",
    "-c:v",
    "libx264",
    "-preset",
    "veryfast",
    "-crf",
    String(TIKTOK_UPLOAD_CRF),
    "-profile:v",
    "high",
    "-level:v",
    "4.2",
    "-pix_fmt",
    "yuv420p",
    "-r",
    String(TIKTOK_UPLOAD_FPS),
    "-c:a",
    "aac",
    "-profile:a",
    "aac_low",
    "-b:a",
    TIKTOK_UPLOAD_AUDIO_BITRATE,
    "-ar",
    "48000",
    "-ac",
    "2",
    "-movflags",
    "+faststart",
    params.outPath
  );

  await execFileAsync(ffmpeg, args, { maxBuffer: 32 * 1024 * 1024, windowsHide: true });
}