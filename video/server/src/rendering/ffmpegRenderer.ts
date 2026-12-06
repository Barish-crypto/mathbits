import { execFile } from "node:child_process";
import { promisify } from "node:util";
import fs from "node:fs";
import path from "node:path";
import type { RenderJobConfig, RenderScene } from "./types.js";
import { getFFmpegCommand } from "../utils/platform.js";
import { logger } from "../utils/logger.js";
import { buildVoiceMusicMixFilter, burnInSubtitleStyle } from "./audioMix.js";

const execFileAsync = promisify(execFile);
const FFMPEG = getFFmpegCommand();

export class FFmpegRenderer {
  async render(config: RenderJobConfig, onProgress?: (pct: number) => void): Promise<string> {
    const { width, height, fps, scenes, audio, subtitles, outputPath } = config;

    const outDir = path.dirname(outputPath);
    if (!fs.existsSync(outDir)) fs.mkdirSync(outDir, { recursive: true });

    const tempDir = path.join(outDir, `.tmp_${Date.now()}`);
    fs.mkdirSync(tempDir, { recursive: true });

    try {
      const clipPaths: string[] = [];
      for (let i = 0; i < scenes.length; i++) {
        const scene = scenes[i];
        const clipPath = path.join(tempDir, `scene_${i}.mp4`);
        await this.renderScene(scene, clipPath, width, height, fps);
        clipPaths.push(clipPath);
        onProgress?.(Math.round(((i + 1) / scenes.length) * 60));
      }

      const concatList = path.join(tempDir, "concat.txt");
      // FFmpeg concat demuxer is reliable with forward slashes even on Windows
      fs.writeFileSync(
        concatList,
        clipPaths
          .map((p) => {
            const safe = p.replace(/\\/g, "/").replace(/'/g, "'\\''");
            return `file '${safe}'`;
          })
          .join("\n")
      );

      const concatPath = path.join(tempDir, "concat.mp4");
      await execFileAsync(FFMPEG, [
        "-y", "-f", "concat", "-safe", "0", "-i", concatList,
        "-c", "copy", concatPath,
      ]);

      const audioArgs: string[] = [];
      if (audio.voiceoverPath && fs.existsSync(audio.voiceoverPath)) {
        audioArgs.push("-i", audio.voiceoverPath);
      }
      if (audio.musicPath && fs.existsSync(audio.musicPath)) {
        audioArgs.push("-i", audio.musicPath);
      }

      const hasVoice = !!(audio.voiceoverPath && fs.existsSync(audio.voiceoverPath));
      const hasMusic = !!(audio.musicPath && fs.existsSync(audio.musicPath));
      const hasSubs = subtitles.length > 0;

      let srtPath: string | undefined;
      if (hasSubs) {
        srtPath = path.join(tempDir, "subs.srt");
        this.writeSrt(subtitles, srtPath);
      }

      const finalArgs = ["-y", "-i", concatPath, ...audioArgs];

      // Video path: optional burn-in captions
      if (hasSubs && srtPath) {
        const escaped = srtPath.replace(/\\/g, "/").replace(/:/g, "\\:").replace(/'/g, "\\'");
        const style = burnInSubtitleStyle().replace(/:/g, "\\:");
        finalArgs.push("-vf", `subtitles='${escaped}':force_style='${style}'`);
      }

      finalArgs.push("-map", "0:v");

      if (hasVoice && hasMusic) {
        const mix = buildVoiceMusicMixFilter({
          musicVolume: audio.musicVolume,
          duckUnderVoice: audio.duckUnderVoice !== false,
        });
        try {
          await this.mixAndEncode(finalArgs, mix, fps, width, height, outputPath);
        } catch (e) {
          // sidechaincompress may be unavailable on some builds — volume-only fallback
          logger.warn("Ducking mix failed; retrying volume-only bed", {
            error: e instanceof Error ? e.message : String(e),
          });
          const fallback = buildVoiceMusicMixFilter({
            musicVolume: audio.musicVolume ?? 0.12,
            duckUnderVoice: false,
          });
          await this.mixAndEncode(finalArgs, fallback, fps, width, height, outputPath);
        }
      } else if (hasVoice) {
        finalArgs.push("-map", "1:a");
        await this.encodeMapped(finalArgs, fps, width, height, outputPath);
      } else if (hasMusic) {
        finalArgs.push("-map", "1:a");
        await this.encodeMapped(finalArgs, fps, width, height, outputPath);
      } else {
        await this.encodeMapped(finalArgs, fps, width, height, outputPath);
      }

      onProgress?.(100);
      return outputPath;
    } finally {
      try {
        fs.rmSync(tempDir, { recursive: true, force: true });
      } catch (cleanupError) {
        logger.warn("Failed to cleanup temp directory", {
          tempDir,
          error: cleanupError instanceof Error ? cleanupError.message : String(cleanupError),
        });
      }
    }
  }

  private async mixAndEncode(
    baseArgs: string[],
    filterComplex: string,
    fps: number,
    width: number,
    height: number,
    outputPath: string
  ): Promise<void> {
    const args = [
      ...baseArgs,
      "-filter_complex",
      filterComplex,
      "-map",
      "[aout]",
      "-c:v",
      "libx264",
      "-preset",
      "fast",
      "-crf",
      "23",
      "-r",
      String(fps),
      "-s",
      `${width}x${height}`,
      "-c:a",
      "aac",
      "-b:a",
      "128k",
      "-shortest",
      "-movflags",
      "+faststart",
      outputPath,
    ];
    await execFileAsync(FFMPEG, args, { timeout: 300000 });
  }

  private async encodeMapped(
    baseArgs: string[],
    fps: number,
    width: number,
    height: number,
    outputPath: string
  ): Promise<void> {
    const args = [
      ...baseArgs,
      "-c:v",
      "libx264",
      "-preset",
      "fast",
      "-crf",
      "23",
      "-r",
      String(fps),
      "-s",
      `${width}x${height}`,
      "-c:a",
      "aac",
      "-b:a",
      "128k",
      "-shortest",
      "-movflags",
      "+faststart",
      outputPath,
    ];
    await execFileAsync(FFMPEG, args, { timeout: 300000 });
  }

  private async renderScene(scene: RenderScene, outPath: string, w: number, h: number, fps: number): Promise<void> {
    const duration = scene.durationSec;
    if (scene.type === "image" && fs.existsSync(scene.mediaPath)) {
      await execFileAsync(FFMPEG, [
        "-y", "-loop", "1", "-i", scene.mediaPath,
        "-t", String(duration),
        "-vf", `scale=${w}:${h}:force_original_aspect_ratio=decrease,pad=${w}:${h}:(ow-iw)/2:(oh-ih)/2,format=yuv420p`,
        "-r", String(fps),
        "-c:v", "libx264",
        "-preset", "ultrafast",
        "-pix_fmt", "yuv420p",
        outPath,
      ]);
    } else if (scene.type === "video" && fs.existsSync(scene.mediaPath)) {
      await execFileAsync(FFMPEG, [
        "-y", "-i", scene.mediaPath,
        "-t", String(duration),
        "-vf", `scale=${w}:${h}:force_original_aspect_ratio=decrease,pad=${w}:${h}:(ow-iw)/2:(oh-ih)/2`,
        "-r", String(fps),
        "-c:v", "libx264",
        "-preset", "ultrafast",
        "-pix_fmt", "yuv420p",
        "-an",
        outPath,
      ]);
    } else {
      // Avoid pure black — use a vivid fallback color plane if media missing
      await execFileAsync(FFMPEG, [
        "-y", "-f", "lavfi", "-i", `color=c=0x2a6fdb:s=${w}x${h}:r=${fps}:d=${duration}`,
        "-c:v", "libx264", "-preset", "ultrafast", "-pix_fmt", "yuv420p",
        outPath,
      ]);
    }
  }

  private writeSrt(subtitles: { text: string; startSec: number; endSec: number }[], outPath: string): void {
    const lines: string[] = [];
    subtitles.forEach((s, i) => {
      lines.push(String(i + 1));
      lines.push(`${this.formatTime(s.startSec)} --> ${this.formatTime(s.endSec)}`);
      lines.push(s.text);
      lines.push("");
    });
    fs.writeFileSync(outPath, lines.join("\n"));
  }

  private formatTime(sec: number): string {
    const h = Math.floor(sec / 3600);
    const m = Math.floor((sec % 3600) / 60);
    const s = Math.floor(sec % 60);
    const ms = Math.round((sec % 1) * 1000);
    return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")},${String(ms).padStart(3, "0")}`;
  }
}
