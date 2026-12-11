import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, before, describe, it } from "node:test";
import { promisify } from "node:util";
import { getFFmpegCommand, getFFprobeCommand } from "../utils/platform.js";
import {
  TIKTOK_COVER_STILL_SEC,
  TIKTOK_UPLOAD_AUDIO_BITRATE,
  TIKTOK_UPLOAD_CRF,
  TIKTOK_UPLOAD_FPS,
  TIKTOK_UPLOAD_H,
  TIKTOK_UPLOAD_W,
  buildTikTokUploadVideo,
} from "./tiktokCoverUpload.js";

const execFileAsync = promisify(execFile);

const ffmpeg = getFFmpegCommand();
const ffprobe = getFFprobeCommand();
let ffmpegOk = false;
try {
  ffmpegOk = !path.isAbsolute(ffmpeg) || fs.existsSync(ffmpeg);
  if (ffmpegOk) await execFileAsync(ffmpeg, ["-version"], { windowsHide: true });
} catch {
  ffmpegOk = false;
}

async function probeOut(file: string): Promise<{ width: number; height: number; duration: number; fps: number }> {
  const { stdout } = await execFileAsync(
    ffprobe,
    [
      "-v",
      "error",
      "-select_streams",
      "v:0",
      "-show_entries",
      "stream=width,height,r_frame_rate",
      "-show_entries",
      "format=duration",
      "-of",
      "json",
      file,
    ],
    { windowsHide: true }
  );
  const j = JSON.parse(stdout) as {
    streams: Array<{ width: number; height: number; r_frame_rate?: string }>;
    format: { duration: string };
  };
  const rateParts = (j.streams[0]!.r_frame_rate ?? "0/1").split("/");
  const fps = Number(rateParts[0]) / Math.max(1, Number(rateParts[1] ?? 1));
  return {
    width: j.streams[0]!.width,
    height: j.streams[0]!.height,
    duration: Number(j.format.duration),
    fps,
  };
}

describe("buildTikTokUploadVideo", { skip: ffmpegOk ? false : "ffmpeg not found — install ffmpeg or set FFMPEG_PATH" }, () => {
  const EXPERIENCE_DUR_SEC = 0.5;
  let dir = "";
  let coverPng = "";
  let experienceMp4 = "";
  let outMp4 = "";

  before(async () => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), "m811-tt-cover-"));
    coverPng = path.join(dir, "cover.png");
    experienceMp4 = path.join(dir, "experience.mp4");
    outMp4 = path.join(dir, "tiktok_upload.mp4");

    await execFileAsync(
      ffmpeg,
      ["-y", "-v", "error", "-f", "lavfi", "-i", "color=c=0x224488:s=720x1280", "-frames:v", "1", coverPng],
      { windowsHide: true }
    );
    await execFileAsync(
      ffmpeg,
      [
        "-y",
        "-v",
        "error",
        "-f",
        "lavfi",
        "-i",
        `testsrc2=s=640x360:r=60:d=${EXPERIENCE_DUR_SEC}`,
        "-f",
        "lavfi",
        "-i",
        `sine=frequency=440:duration=${EXPERIENCE_DUR_SEC}`,
        "-shortest",
        "-pix_fmt",
        "yuv420p",
        "-c:a",
        "aac",
        experienceMp4,
      ],
      { windowsHide: true }
    );
  });

  after(() => {
    if (dir) fs.rmSync(dir, { recursive: true, force: true });
  });

  it("prepends 1s cover still and normalizes to 1080x1920 @ 60fps", async () => {
    await buildTikTokUploadVideo({
      coverPng,
      videoMp4: experienceMp4,
      outPath: outMp4,
      ffmpegPath: ffmpeg,
    });
    assert.ok(fs.existsSync(outMp4));
    const src = await probeOut(experienceMp4);
    const out = await probeOut(outMp4);
    assert.equal(out.width, TIKTOK_UPLOAD_W);
    assert.equal(out.height, TIKTOK_UPLOAD_H);
    assert.equal(out.fps, TIKTOK_UPLOAD_FPS);
    assert.equal(TIKTOK_UPLOAD_FPS, 60);
    const expected = src.duration + TIKTOK_COVER_STILL_SEC;
    assert.ok(
      Math.abs(out.duration - expected) < 0.25,
      `duration ${out.duration} expected ~${expected}`
    );
  });

  it("uses crisp visually-lossless CRF (<=18) and 192k audio bitrate for TikTok upload", () => {
    assert.ok(TIKTOK_UPLOAD_CRF <= 18, `expected TIKTOK_UPLOAD_CRF <= 18, got ${TIKTOK_UPLOAD_CRF}`);
    assert.equal(TIKTOK_UPLOAD_AUDIO_BITRATE, "192k");
  });
});