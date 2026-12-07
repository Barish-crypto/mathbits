import { execFile } from "node:child_process";
import { promisify } from "node:util";
import fs from "node:fs";
import { parseFraction } from "../utils/parseFraction.js";
import { getFFmpegCommand, getFFprobeCommand } from "../utils/platform.js";
import { parsePositiveDurationSec } from "../utils/finiteNumber.js";

const execFileAsync = promisify(execFile);

export interface VideoInspectionReport {
  passed: boolean;
  resolution: { width: number; height: number };
  fps: number;
  durationSec: number;
  hasVideo: boolean;
  hasAudio: boolean;
  audioClipping: boolean;
  blackFrames: number;
  errors: string[];
}

export class VideoInspector {
  async inspect(videoPath: string): Promise<VideoInspectionReport> {
    const report: VideoInspectionReport = {
      passed: false,
      resolution: { width: 0, height: 0 },
      fps: 0,
      durationSec: 0,
      hasVideo: false,
      hasAudio: false,
      audioClipping: false,
      blackFrames: 0,
      errors: [],
    };

    if (!fs.existsSync(videoPath)) {
      report.errors.push("File not found");
      return report;
    }

    try {
      const { stdout } = await execFileAsync(getFFprobeCommand(), [
        "-v", "error",
        "-show_entries", "stream=codec_type,codec_name,width,height,r_frame_rate",
        "-show_entries", "format=duration",
        "-of", "json",
        videoPath,
      ]);

      const data = JSON.parse(stdout);
      const vStream = data.streams?.find((s: any) => s.codec_type === "video");
      const aStream = data.streams?.find((s: any) => s.codec_type === "audio");

      if (vStream) {
        report.hasVideo = true;
        const w =
          typeof vStream.width === "number" && Number.isFinite(vStream.width)
            ? vStream.width
            : 0;
        const h =
          typeof vStream.height === "number" && Number.isFinite(vStream.height)
            ? vStream.height
            : 0;
        report.resolution = { width: w, height: h };
        const fpsRaw = vStream.r_frame_rate ? parseFraction(vStream.r_frame_rate) : 0;
        report.fps = Number.isFinite(fpsRaw) ? fpsRaw : 0;
      } else report.errors.push("No video stream");

      if (aStream) report.hasAudio = true;
      else report.errors.push("No audio stream");

      report.durationSec = parsePositiveDurationSec(data.format?.duration);

      const { stderr: stderrDetect } = await execFileAsync(getFFmpegCommand(), [
        "-i", videoPath,
        "-vf", "blackdetect=d=0.5:pix_th=0.1,volumedetect",
        "-af", "volumedetect",
        "-f", "null", "-",
      ]);

      if (stderrDetect.includes("black_start")) report.blackFrames++;
      if (stderrDetect.includes("max_volume: 0.0 dB")) report.audioClipping = true;

      report.passed = report.errors.length === 0 && report.blackFrames === 0 && !report.audioClipping;
    } catch (e) {
      report.errors.push(e instanceof Error ? e.message : String(e));
    }

    return report;
  }
}
