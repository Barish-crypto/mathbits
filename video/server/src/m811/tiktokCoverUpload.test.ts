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

async function probeOut(file: string): Promise<{
  width: number;
  height: number;
  duration: number;
  fps: number;
  vCodec: string;
  vProfile: string;
  pixFmt: string;
  aCodec: string;
  aProfile: string;
  sampleRate: string;
  channels: number;
}> {
  const { stdout } = await execFileAsync(
    ffprobe,
    [
      "-v",
      "error",
      "-show_entries",
      "stream=codec_type,codec_name,profile,pix_fmt,width,height,r_frame_rate,sample_rate,channels",
      "-show_entries",
      "format=duration",
      "-of",
      "json",
      file,
    ],
    { windowsHide: true }
  );
  const j = JSON.parse(stdout) as {
    streams: Array<{
      codec_type: string;
      codec_name: string;
      profile: string;
      pix_fmt?: string;
      width?: number;
      height?: number;
      r_frame_rate?: string;
      sample_rate?: string;
      channels?: number;
    }>;
    format: { duration: string };
  };
  const v = j.streams.find((st) => st.codec_type === "video")!;
  const a = j.streams.find((st) => st.codec_type === "audio")!;
  const rateParts = (v.r_frame_rate ?? "0/1").split("/");
  const fps = Number(rateParts[0]) / Math.max(1, Number(rateParts[1] ?? 1));
  return {
    width: v.width!,
    height: v.height!,
    duration: Number(j.format.duration),
    fps,
    vCodec: v.codec_name,
    vProfile: v.profile,
    pixFmt: v.pix_fmt ?? "",
    aCodec: a.codec_name,
    aProfile: a.profile,
    sampleRate: a.sample_rate ?? "",
    channels: a.channels ?? 0,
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
    // Windows default player + TikTok compatibility of tiktok_upload.mp4.
    assert.equal(out.vCodec, "h264");
    assert.equal(out.vProfile, "High");
    assert.equal(out.pixFmt, "yuv420p");
    assert.equal(out.aCodec, "aac");
    assert.equal(out.aProfile, "LC");
    assert.equal(out.sampleRate, "48000");
    assert.equal(out.channels, 2);
    const head = fs.readFileSync(outMp4);
    assert.ok(head.indexOf("moov") > -1 && head.indexOf("moov") < head.indexOf("mdat"), "faststart: moov must precede mdat");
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