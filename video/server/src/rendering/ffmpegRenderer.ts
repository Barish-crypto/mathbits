import fs from "node:fs";
import path from "node:path";
import type { RenderAudio, RenderJobConfig, RenderScene, RenderSubtitle } from "./types.js";
import type { KenBurnsMotion, SafeZoneSpec } from "../visual/types.js";
import { getFFmpegCommand } from "../utils/platform.js";
import { logger } from "../utils/logger.js";
import { assertResourcesForRender } from "../utils/resourcePreflight.js";
import { trackedExecFile } from "../utils/trackedExec.js";
import { formatSrtTimestamp } from "../utils/srtTime.js";
import { buildVoiceMusicMixFilter, burnInSubtitleStyle } from "./audioMix.js";
import {
  XFADE_DURATION_SEC,
  compensateSceneDurationsForXfade,
} from "../pipeline/sceneTiming.js";
const resolveAdaptiveConcurrency = () => ({ maxRenderJobs: 1, ffmpegThreads: 2, sceneConcurrency: 1, renderConcurrency: 1 });
const finalVideoEncodeArgs = (_a?: unknown, _b?: unknown) => ({
  args: ["-c:v", "libx264", "-preset", "veryfast", "-crf", "23", "-pix_fmt", "yuv420p"],
  codec: "libx264",
  claim: "cpu_libx264",
});

/** M16: all FFmpeg calls go through trackedExec so cancel/SIGTERM can kill children. */
const execFileAsync = trackedExecFile;
const FFMPEG = getFFmpegCommand();

function escapeDrawText(s: string): string {
  return s
    .replace(/\\/g, "")
    .replace(/:/g, " ")
    .replace(/'/g, "")
    .replace(/%/g, "")
    .replace(/\n/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 42);
}

/** Pure helper — export for NaN frame/fps regression tests. */
export function kenBurnsZoompan(
  motion: KenBurnsMotion | undefined,
  durationSec: number,
  fps: number,
  w: number,
  h: number
): string {
  const dur = typeof durationSec === "number" && Number.isFinite(durationSec) && durationSec > 0 ? durationSec : 2;
  const rate = typeof fps === "number" && Number.isFinite(fps) && fps > 0 ? fps : 30;
  const width = typeof w === "number" && Number.isFinite(w) && w > 0 ? Math.floor(w) : 1080;
  const height = typeof h === "number" && Number.isFinite(h) && h > 0 ? Math.floor(h) : 1920;
  const frames = Math.max(1, Math.round(dur * rate));
  const m = motion && motion !== "static" ? motion : "zoom_in";
  // Start slightly zoomed so pan/zoom has headroom
  if (m === "zoom_out") {
    return `zoompan=z='if(eq(on,1),1.45,max(1.0,zoom-0.0018))':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=${frames}:s=${width}x${height}:fps=${rate}`;
  }
  if (m === "pan_left") {
    return `zoompan=z='1.25':x='if(eq(on,1),iw*0.2,max(0,x-1.2))':y='ih/2-(ih/zoom/2)':d=${frames}:s=${width}x${height}:fps=${rate}`;
  }
  if (m === "pan_right") {
    return `zoompan=z='1.25':x='if(eq(on,1),0,min(iw*0.2,x+1.2))':y='ih/2-(ih/zoom/2)':d=${frames}:s=${width}x${height}:fps=${rate}`;
  }
  if (m === "pan_up") {
    return `zoompan=z='1.2':x='iw/2-(iw/zoom/2)':y='if(eq(on,1),ih*0.15,max(0,y-0.9))':d=${frames}:s=${width}x${height}:fps=${rate}`;
  }
  // zoom_in default
  return `zoompan=z='min(zoom+0.0015,1.4)':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=${frames}:s=${width}x${height}:fps=${rate}`;
}

function safeZoneFilters(w: number, h: number, safe: SafeZoneSpec): string[] {
  const width = typeof w === "number" && Number.isFinite(w) && w > 0 ? Math.floor(w) : 1080;
  const height = typeof h === "number" && Number.isFinite(h) && h > 0 ? Math.floor(h) : 1920;
  const topPct =
    typeof safe.topPct === "number" && Number.isFinite(safe.topPct) ? safe.topPct : 0.12;
  const bottomPct =
    typeof safe.bottomPct === "number" && Number.isFinite(safe.bottomPct) ? safe.bottomPct : 0.2;
  const topH = Math.floor(height * topPct);
  const botH = Math.floor(height * bottomPct);
  // drawbox only — no drawtext (Windows Fontconfig often missing; SVG/burn-in carry type)
  return [
    `drawbox=x=0:y=0:w=${width}:h=${topH}:color=black@0.18:t=fill`,
    `drawbox=x=0:y=${height - botH}:w=${width}:h=${botH}:color=black@0.22:t=fill`,
  ];
}

/** Optional drawtext — may fail without fonts; never required for a successful render. */
function overlayDrawTextFilter(
  scene: RenderScene,
  h: number,
  safe: SafeZoneSpec
): string | null {
  if (!scene.overlayStyle || scene.overlayStyle === "none" || !scene.overlayText) return null;
  const text = escapeDrawText(scene.overlayText);
  if (!text) return null;
  const y =
    scene.overlayStyle === "title"
      ? Math.floor(h * (safe.topPct + 0.08))
      : Math.floor(h * (1 - safe.bottomPct - 0.12));
  return `drawtext=text='${text}':fontcolor=white:fontsize=48:borderw=3:bordercolor=black@0.55:x=(w-text_w)/2:y=${y}`;
}

export interface FinishVideoOptions {
  /** Pre-assembled silent video (legacy concat or directed xfade assembly). */
  videoPath: string;
  audio: RenderAudio;
  subtitles: RenderSubtitle[];
  outputPath: string;
  width: number;
  height: number;
  fps: number;
  /** Receives subs.srt; caller owns cleanup. */
  tempDir: string;
  /** Mix timeline when audio.timelineSec is unset. */
  fallbackTimelineSec: number;
  /** Force this exact output length (audio padded with apad) instead of -shortest. */
  exactDurationSec?: number;
}

export interface FinishVideoResult {
  outputPath: string;
  /** Final video encoder actually used (after any NVENC → libx264 fallback). */
  videoCodec: string;
}

function xfadeName(t: string | undefined): string {
  // M15.1: always fade — dissolve/slideleft caused 1-frame black seams on Windows.
  void t;
  return "fade";
}

export class FFmpegRenderer {
  async render(config: RenderJobConfig, onProgress?: (pct: number) => void): Promise<string> {
    const { width, height, fps, audio, subtitles, outputPath } = config;
    // Compensate xfade overlap so final concat ≈ planned timeline (fixes ±1s gate flake).
    const compensatedDurs = compensateSceneDurationsForXfade(
      config.scenes.map((s) => s.durationSec),
      config.scenes.map((s) => s.transition)
    );
    const scenes: RenderScene[] = config.scenes.map((s, i) => ({
      ...s,
      durationSec: compensatedDurs[i] ?? s.durationSec,
    }));

    const outDir = path.dirname(outputPath);
    // M16: fail-closed disk / optional RSS gate (no-op when RESOURCE_PREFLIGHT=0)
    assertResourcesForRender(outDir || process.cwd());
    if (!fs.existsSync(outDir)) fs.mkdirSync(outDir, { recursive: true });

    const tempDir = path.join(outDir, `.tmp_${Date.now()}`);
    fs.mkdirSync(tempDir, { recursive: true });

    try {
      // M17: parallel scene encodes within adaptive sceneConcurrency (order preserved).
      const sceneConc = resolveAdaptiveConcurrency().sceneConcurrency;
      const clipPaths: string[] = new Array(scenes.length);
      let completedScenes = 0;
      const denom = scenes.length > 0 ? scenes.length : 1;
      for (let start = 0; start < scenes.length; start += sceneConc) {
        const end = Math.min(scenes.length, start + sceneConc);
        const batch: Promise<void>[] = [];
        for (let i = start; i < end; i++) {
          const idx = i;
          const scene = scenes[idx];
          const clipPath = path.join(tempDir, `scene_${idx}.mp4`);
          clipPaths[idx] = clipPath;
          batch.push(
            this.renderScene(scene, clipPath, width, height, fps).then(() => {
              completedScenes += 1;
              const pct = Math.round((completedScenes / denom) * 55);
              onProgress?.(Number.isFinite(pct) ? pct : 0);
            })
          );
        }
        await Promise.all(batch);
      }

      const concatPath = path.join(tempDir, "concat.mp4");
      await this.concatWithTransitions(scenes, clipPaths, concatPath, fps);
      onProgress?.(70);

      const fallbackTimelineSec = scenes.reduce((a, s) => {
        const d =
          typeof s.durationSec === "number" && Number.isFinite(s.durationSec) && s.durationSec > 0
            ? s.durationSec
            : 0;
        return a + d;
      }, 0);
      await this.finishAssembledVideo({
        videoPath: concatPath,
        audio,
        subtitles,
        outputPath,
        width,
        height,
        fps,
        tempDir,
        fallbackTimelineSec,
      });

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

  /**
   * Final step shared by legacy and directed renders: burn subtitles, mix voice/music,
   * final encode (NVENC when planned, libx264 fallback). `tempDir` receives subs.srt.
   */
  async finishAssembledVideo(opts: FinishVideoOptions): Promise<FinishVideoResult> {
    const { audio, subtitles, outputPath, width, height, fps, tempDir } = opts;
    const concatPath = opts.videoPath;
    const exact =
      typeof opts.exactDurationSec === "number" && Number.isFinite(opts.exactDurationSec) && opts.exactDurationSec > 0
        ? opts.exactDurationSec
        : undefined;
    {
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

      if (hasSubs && srtPath) {
        const escaped = srtPath.replace(/\\/g, "/").replace(/:/g, "\\:").replace(/'/g, "\\'");
        const style = burnInSubtitleStyle().replace(/:/g, "\\:");
        finalArgs.push("-vf", `subtitles='${escaped}':force_style='${style}'`);
      }

      finalArgs.push("-map", "0:v");

      const timelineSec =
        typeof audio.timelineSec === "number" &&
        Number.isFinite(audio.timelineSec) &&
        audio.timelineSec > 0
          ? audio.timelineSec
          : opts.fallbackTimelineSec;

      let videoCodec: string;
      if (hasVoice && hasMusic) {
        const mix = buildVoiceMusicMixFilter({
          musicVolume: audio.musicVolume,
          duckUnderVoice: audio.duckUnderVoice !== false,
          voiceDurationSec: audio.voiceDurationSec,
          timelineSec,
          advanced: audio.advancedMix !== false,
        });
        try {
          videoCodec = await this.mixAndEncode(finalArgs, mix, fps, width, height, outputPath, exact);
        } catch (e) {
          logger.warn("Advanced/ducking mix failed; retrying volume-only bed", {
            error: e instanceof Error ? e.message : String(e),
          });
          const fallback = buildVoiceMusicMixFilter({
            musicVolume: audio.musicVolume ?? 0.07,
            duckUnderVoice: false,
            voiceDurationSec: audio.voiceDurationSec,
            timelineSec,
            advanced: false,
          });
          videoCodec = await this.mixAndEncode(finalArgs, fallback, fps, width, height, outputPath, exact);
        }
      } else if (hasVoice || hasMusic) {
        finalArgs.push("-map", "1:a");
        if (exact !== undefined) finalArgs.push("-af", `apad=whole_dur=${exact.toFixed(3)}`);
        videoCodec = await this.encodeMapped(finalArgs, fps, width, height, outputPath, exact ?? timelineSec);
      } else {
        videoCodec = await this.encodeMapped(finalArgs, fps, width, height, outputPath, exact);
      }
      return { outputPath, videoCodec };
    }
  }

  /** Concatenate clips with optional xfade transitions (synced to scene boundaries). */
  private async concatWithTransitions(
    scenes: RenderScene[],
    clipPaths: string[],
    outPath: string,
    fps: number
  ): Promise<void> {
    if (clipPaths.length === 1) {
      fs.copyFileSync(clipPaths[0], outPath);
      return;
    }

    const hasXfade = scenes.some((s, i) => i > 0 && s.transition && s.transition !== "none");
    if (!hasXfade) {
      const concatList = path.join(path.dirname(outPath), "concat.txt");
      fs.writeFileSync(
        concatList,
        clipPaths
          .map((p) => {
            const safe = p.replace(/\\/g, "/").replace(/'/g, "'\\''");
            return `file '${safe}'`;
          })
          .join("\n")
      );
      await execFileAsync(FFMPEG, ["-y", "-f", "concat", "-safe", "0", "-i", concatList, "-c", "copy", outPath]);
      return;
    }

    // Build xfade chain — short fade reduces seam risk on Windows encoders
    const td = XFADE_DURATION_SEC;
    const inputs: string[] = [];
    for (const p of clipPaths) {
      inputs.push("-i", p);
    }

    const sceneDur = (s: RenderScene | undefined): number => {
      const d = s?.durationSec;
      return typeof d === "number" && Number.isFinite(d) && d > 0 ? d : 3;
    };
    let filter = "";
    let lastLabel = "[0:v]";
    let offset = Math.max(0, sceneDur(scenes[0]) - td);
    for (let i = 1; i < clipPaths.length; i++) {
      const trans = xfadeName(scenes[i]?.transition);
      const outLabel = i === clipPaths.length - 1 ? "[vout]" : `[v${i}]`;
      filter += `${lastLabel}[${i}:v]xfade=transition=${trans}:duration=${td.toFixed(3)}:offset=${offset.toFixed(3)}${outLabel};`;
      lastLabel = outLabel;
      offset += Math.max(0.2, sceneDur(scenes[i]) - td);
    }
    if (filter.endsWith(";")) filter = filter.slice(0, -1);

    try {
      await execFileAsync(
        FFMPEG,
        [
          "-y",
          ...inputs,
          "-filter_complex",
          filter,
          "-map",
          "[vout]",
          "-c:v",
          "libx264",
          "-preset",
          "fast",
          "-pix_fmt",
          "yuv420p",
          "-r",
          String(fps),
          outPath,
        ],
        { timeout: 300000 }
      );
    } catch (e) {
      logger.warn("xfade concat failed; falling back to demuxer concat", {
        error: e instanceof Error ? e.message : String(e),
      });
      const concatList = path.join(path.dirname(outPath), "concat_fb.txt");
      fs.writeFileSync(
        concatList,
        clipPaths
          .map((p) => `file '${p.replace(/\\/g, "/").replace(/'/g, "'\\''")}'`)
          .join("\n")
      );
      await execFileAsync(FFMPEG, [
        "-y",
        "-f",
        "concat",
        "-safe",
        "0",
        "-i",
        concatList,
        "-c",
        "copy",
        outPath,
      ]);
    }
  }

  private async mixAndEncode(
    baseArgs: string[],
    filterComplex: string,
    fps: number,
    width: number,
    height: number,
    outputPath: string,
    exactDurationSec?: number
  ): Promise<string> {
    const plan = resolveAdaptiveConcurrency();
    const video = finalVideoEncodeArgs(plan, { fps, width, height });
    if (video.claim === "host-nvenc-experimental") {
      logger.info("Final encode using experimental host NVENC", { codec: video.codec });
    }
    // Directed renders pad the mix to the exact timeline instead of letting -shortest cut the video.
    const exact = exactDurationSec !== undefined ? exactDurationSec.toFixed(3) : undefined;
    const fc = exact ? `${filterComplex};[aout]apad=whole_dur=${exact}[aoutx]` : filterComplex;
    const aLabel = exact ? "[aoutx]" : "[aout]";
    const lengthArgs = exact ? ["-t", exact] : ["-shortest"];
    const args = [
      ...baseArgs,
      "-filter_complex",
      fc,
      "-map",
      aLabel,
      ...video.args,
      "-c:a",
      "aac",
      "-b:a",
      "128k",
      ...lengthArgs,
      "-movflags",
      "+faststart",
      outputPath,
    ];
    try {
      await execFileAsync(FFMPEG, args, { timeout: 300000 });
      return video.codec;
    } catch (e) {
      if (video.codec !== "h264_nvenc") throw e;
      logger.warn("NVENC final encode failed — falling back to libx264", {
        error: e instanceof Error ? e.message : String(e),
      });
      const fb = finalVideoEncodeArgs({ preferNvenc: false }, { fps, width, height });
      await execFileAsync(
        FFMPEG,
        [
          ...baseArgs,
          "-filter_complex",
          fc,
          "-map",
          aLabel,
          ...fb.args,
          "-c:a",
          "aac",
          "-b:a",
          "128k",
          ...lengthArgs,
          "-movflags",
          "+faststart",
          outputPath,
        ],
        { timeout: 300000 }
      );
      return fb.codec;
    }
  }

  private async encodeMapped(
    baseArgs: string[],
    fps: number,
    width: number,
    height: number,
    outputPath: string,
    timelineSec?: number
  ): Promise<string> {
    const plan = resolveAdaptiveConcurrency();
    const video = finalVideoEncodeArgs(plan, { fps, width, height });
    const tArgs =
      typeof timelineSec === "number" && Number.isFinite(timelineSec) && timelineSec > 0
        ? ["-t", timelineSec.toFixed(3)]
        : ["-shortest"];
    const args = [
      ...baseArgs,
      ...video.args,
      "-c:a",
      "aac",
      "-b:a",
      "128k",
      ...tArgs,
      "-movflags",
      "+faststart",
      outputPath,
    ];
    try {
      await execFileAsync(FFMPEG, args, { timeout: 300000 });
      return video.codec;
    } catch (e) {
      if (video.codec !== "h264_nvenc") throw e;
      logger.warn("NVENC mapped encode failed — falling back to libx264", {
        error: e instanceof Error ? e.message : String(e),
      });
      const fb = finalVideoEncodeArgs({ preferNvenc: false }, { fps, width, height });
      await execFileAsync(
        FFMPEG,
        [
          ...baseArgs,
          ...fb.args,
          "-c:a",
          "aac",
          "-b:a",
          "128k",
          ...tArgs,
          "-movflags",
          "+faststart",
          outputPath,
        ],
        { timeout: 300000 }
      );
      return fb.codec;
    }
  }

  private async renderScene(
    scene: RenderScene,
    outPath: string,
    w: number,
    h: number,
    fps: number
  ): Promise<void> {
    const duration = scene.durationSec;
    const safe: SafeZoneSpec = scene.safeZone || {
      topPct: 0.12,
      bottomPct: 0.22,
      sidePct: 0.06,
    };
    const zones = safeZoneFilters(w, h, safe);
    const drawText = overlayDrawTextFilter(scene, h, safe);

    const runImage = async (vf: string) => {
      await execFileAsync(FFMPEG, [
        "-y",
        "-loop",
        "1",
        "-i",
        scene.mediaPath,
        "-t",
        String(duration),
        "-vf",
        vf,
        "-r",
        String(fps),
        "-c:v",
        "libx264",
        "-preset",
        "ultrafast",
        "-pix_fmt",
        "yuv420p",
        outPath,
      ]);
    };

    if (scene.type === "image" && fs.existsSync(scene.mediaPath)) {
      const zp = kenBurnsZoompan(scene.kenBurns, duration, fps, w, h);
      const baseKb = `scale=${w * 2}:${h * 2}:force_original_aspect_ratio=increase,crop=${w * 2}:${h * 2},${zp}`;
      const withZones = `${baseKb},${zones.join(",")},format=yuv420p`;
      const withText = drawText
        ? `${baseKb},${zones.join(",")},${drawText},format=yuv420p`
        : withZones;

      try {
        await runImage(withText);
        return;
      } catch (e) {
        logger.warn("Ken Burns+overlay failed; retry Ken Burns without drawtext", {
          error: e instanceof Error ? e.message.slice(0, 180) : String(e),
        });
      }
      try {
        await runImage(withZones);
        return;
      } catch (e) {
        logger.warn("Ken Burns failed; static scale fallback", {
          error: e instanceof Error ? e.message.slice(0, 180) : String(e),
        });
      }
      try {
        await runImage(
          `scale=${w}:${h}:force_original_aspect_ratio=decrease,pad=${w}:${h}:(ow-iw)/2:(oh-ih)/2,${zones.join(",")},format=yuv420p`
        );
        return;
      } catch (e) {
        logger.warn("Static scale failed; plain scale", {
          error: e instanceof Error ? e.message.slice(0, 180) : String(e),
        });
      }
      try {
        await runImage(
          `scale=${w}:${h}:force_original_aspect_ratio=decrease,pad=${w}:${h}:(ow-iw)/2:(oh-ih)/2,format=yuv420p`
        );
        return;
      } catch {
        // fall through to color plane
      }
    } else if (scene.type === "video" && fs.existsSync(scene.mediaPath)) {
      await execFileAsync(FFMPEG, [
        "-y",
        "-i",
        scene.mediaPath,
        "-t",
        String(duration),
        "-vf",
        `scale=${w}:${h}:force_original_aspect_ratio=decrease,pad=${w}:${h}:(ow-iw)/2:(oh-ih)/2,${zones.join(",")}`,
        "-r",
        String(fps),
        "-c:v",
        "libx264",
        "-preset",
        "ultrafast",
        "-pix_fmt",
        "yuv420p",
        "-an",
        outPath,
      ]);
      return;
    }

    // Last resort multi-band plane — still not a bare solid full scene (no drawtext)
    const bandVf = [
      `drawbox=x=0:y=0:w=${w}:h=${Math.floor(h * 0.3)}:color=white@0.2:t=fill`,
      `drawbox=x=0:y=${Math.floor(h * 0.7)}:w=${w}:h=${Math.floor(h * 0.3)}:color=black@0.15:t=fill`,
      ...zones,
    ].join(",");
    await execFileAsync(FFMPEG, [
      "-y",
      "-f",
      "lavfi",
      "-i",
      `color=c=0x2a6fdb:s=${w}x${h}:r=${fps}:d=${duration}`,
      "-vf",
      bandVf,
      "-c:v",
      "libx264",
      "-preset",
      "ultrafast",
      "-pix_fmt",
      "yuv420p",
      outPath,
    ]);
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
    return formatSrtTimestamp(sec);
  }
}
