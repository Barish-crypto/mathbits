import fs from "node:fs";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { BaseAgent } from "./base.js";
import { getFFprobeCommand } from "../utils/platform.js";

const execFileAsync = promisify(execFile);
import { AgentContext, VideoClip } from "./types.js";
import { findCuratedStemSpec, type CuratedContentFormat } from "../m87/curatedStemRegistry.js";
import {
  isViralContentFormat,
  resolveViralDurationTargetSec,
} from "./manager.js";

/** file:// or absolute paths must exist + non-empty; mock:// / remote URLs skipped. */
function assertLocalClipPresent(urlOrPath: string): void {
  if (!urlOrPath || /^(mock|vp|https?):\/\//i.test(urlOrPath)) return;
  const rawPath = urlOrPath.replace(/^file:\/\//i, "");
  if (!fs.existsSync(rawPath)) {
    throw new Error(`composed_output_missing:${rawPath}`);
  }
  const st = fs.statSync(rawPath);
  if (st.size < 64) {
    throw new Error(`composed_output_empty:${rawPath}`);
  }
}

export type ViralSfxBeat = "whoosh" | "ding" | "impact" | "reveal";

/** TikTok STEM compose knobs for myth/quiz/number shorts. */
export interface ViralComposeProfile {
  contentFormat: CuratedContentFormat;
  audioMode: "voice_and_music";
  targetDurationSec: number;
  sceneCount: number;
  sfxBeats: [ViralSfxBeat, ViralSfxBeat, ViralSfxBeat];
  aspectRatio: "9:16";
  duckBgm: true;
  motionStyle: "viral_motion_badges";
}

export function resolveViralComposeProfile(params: {
  topic?: string;
  contentFormat?: CuratedContentFormat;
  durationTargetSec?: number;
  sceneCount?: number;
}): ViralComposeProfile | null {
  const curated = params.topic ? findCuratedStemSpec(params.topic) : undefined;
  const format = params.contentFormat ?? curated?.contentFormat;
  if (!isViralContentFormat(format)) return null;
  const durationTargetSec = resolveViralDurationTargetSec(
    typeof params.durationTargetSec === "number" && Number.isFinite(params.durationTargetSec)
      ? params.durationTargetSec
      : 90,
    format
  );
  // Format-specific beat arc so exporters/SFX profiles stay distinct across viral types.
  const sfxBeats: [ViralSfxBeat, ViralSfxBeat, ViralSfxBeat] =
    format === "quiz_reveal"
      ? ["whoosh", "reveal", "ding"]
      : format === "surprising_number"
        ? ["impact", "whoosh", "ding"]
        : ["whoosh", "impact", "ding"]; // myth_vs_fact: open soft → proof hit → payoff
  return {
    contentFormat: format!,
    audioMode: "voice_and_music",
    targetDurationSec: durationTargetSec,
    sceneCount: params.sceneCount ?? Math.max(3, Math.min(18, Math.round(durationTargetSec / 6))),
    sfxBeats,
    aspectRatio: "9:16",
    duckBgm: true,
    motionStyle: "viral_motion_badges",
  };
}

export interface VideoGeneratorInput {
  assets: { sceneNumber: number; url: string }[];
  /**
   * Pre-composed clips from FFmpeg / free live pipeline — prefer over mock://.
   */
  liveClips?: VideoClip[];
  /** Final composed MP4 when single-file render. */
  composedOutput?: { path: string; provider?: string; jobId?: string };
  topic?: string;
  contentFormat?: CuratedContentFormat;
  durationTargetSec?: number;
  /** Preferred audio path — viral formats force voice_and_music via compose profile. */
  audioMode?: "voice_only" | "music_only" | "voice_and_music" | string;
}

export interface VideoGeneratorOutput {
  clips: VideoClip[];
  providerHints?: string[];
  /** Present when topic/format is viral STEM — downstream exporters should honor these knobs. */
  composeProfile?: ViralComposeProfile;
  /** Biên nhận render khớp ffprobe thật; chỉ có khi có composedOutput local. */
  renderReceipt?: RenderReceipt;
  /** Lệch receipt so với kỳ vọng — session/QA đọc để hiện rõ, không nuốt. */
  gateFailReasons?: string[];
}

/**
 * RenderReceipt: số đo ffprobe thật của MP4 cuối + lệch so với kỳ vọng.
 * Không còn assert "file tồn tại" suông — duration/resolution/fps/audio
 * stream đều đo, lệch ghi rõ trong mismatches để job/QA hiện lên.
 */
export interface RenderReceipt {
  path: string;
  bytes: number;
  probed: boolean;
  durationSec?: number;
  width?: number;
  height?: number;
  fps?: number;
  videoCodec?: string;
  audioCodec?: string;
  hasAudioStream: boolean;
  expected: { durationTargetSec?: number; width: number; height: number; expectAudio: boolean };
  mismatches: string[];
  probeError?: string;
}

export async function probeRenderReceipt(
  mp4Path: string,
  expected: { durationTargetSec?: number; width?: number; height?: number; expectAudio?: boolean } = {}
): Promise<RenderReceipt> {
  const exp = {
    durationTargetSec: expected.durationTargetSec,
    width: expected.width ?? 1080,
    height: expected.height ?? 1920,
    expectAudio: expected.expectAudio ?? true,
  };
  const rawPath = mp4Path.replace(/^file:\/\//i, "");
  const receipt: RenderReceipt = {
    path: rawPath,
    bytes: fs.existsSync(rawPath) ? fs.statSync(rawPath).size : 0,
    probed: false,
    hasAudioStream: false,
    expected: exp,
    mismatches: [],
  };
  if (receipt.bytes < 64) {
    receipt.mismatches.push(`file_missing_or_empty:${receipt.bytes}B`);
    return receipt;
  }
  try {
    const { stdout } = await execFileAsync(
      getFFprobeCommand(),
      [
        "-v", "error",
        "-show_entries", "stream=codec_type,codec_name,width,height,avg_frame_rate,r_frame_rate",
        "-show_entries", "format=duration,size",
        "-of", "json",
        rawPath,
      ],
      { timeout: 30_000 }
    );
    const data = JSON.parse(stdout) as {
      format?: { duration?: string };
      streams?: Array<{
        codec_type?: string; codec_name?: string; width?: number; height?: number;
        avg_frame_rate?: string; r_frame_rate?: string;
      }>;
    };
    const v = data.streams?.find((s) => s.codec_type === "video");
    const a = data.streams?.find((s) => s.codec_type === "audio");
    const parseFps = (r?: string) => {
      if (!r) return undefined;
      const [n, d] = r.split("/").map(Number);
      const fps = d ? n / d : n;
      return Number.isFinite(fps) && fps > 0 ? Math.round(fps * 100) / 100 : undefined;
    };
    receipt.probed = true;
    receipt.durationSec = Number(data.format?.duration) || undefined;
    receipt.width = v?.width;
    receipt.height = v?.height;
    receipt.fps = parseFps(v?.avg_frame_rate || v?.r_frame_rate);
    receipt.videoCodec = v?.codec_name;
    receipt.audioCodec = a?.codec_name;
    receipt.hasAudioStream = Boolean(a);
    if (!v) receipt.mismatches.push("no_video_stream");
    if (v && (v.width !== exp.width || v.height !== exp.height)) {
      receipt.mismatches.push(`resolution:${v.width}x${v.height}!=${exp.width}x${exp.height}`);
    }
    if (exp.expectAudio && !a) receipt.mismatches.push("no_audio_stream");
    if (
      exp.durationTargetSec &&
      receipt.durationSec &&
      Math.abs(receipt.durationSec - exp.durationTargetSec) > Math.max(2, exp.durationTargetSec * 0.15)
    ) {
      receipt.mismatches.push(
        `duration:${receipt.durationSec.toFixed(1)}s!=~${exp.durationTargetSec}s`
      );
    }
  } catch (e) {
    receipt.probeError = e instanceof Error ? e.message.slice(0, 160) : String(e);
    receipt.mismatches.push(`ffprobe_failed:${receipt.probeError}`);
  }
  return receipt;
}

export class VideoGeneratorAgent extends BaseAgent<VideoGeneratorInput, VideoGeneratorOutput> {
  name = "VideoGeneratorAgent";
  version = "1.4.1";
  timeoutMs = 300000;
  maxRetries = 3;

  protected async executeInternal(
    input: VideoGeneratorInput,
    ctx: AgentContext
  ): Promise<VideoGeneratorOutput> {
    const composeProfile = resolveViralComposeProfile({
      topic: input.topic,
      contentFormat: input.contentFormat,
      durationTargetSec: input.durationTargetSec,
    });
    if (composeProfile) {
      ctx.logger("info", "VideoGeneratorAgent viral compose profile", {
        contentFormat: composeProfile.contentFormat,
        audioMode: composeProfile.audioMode,
        targetDurationSec: composeProfile.targetDurationSec,
        sfxBeats: composeProfile.sfxBeats,
      });
    }

    if (Array.isArray(input.liveClips) && input.liveClips.length > 0) {
      for (const clip of input.liveClips) {
        assertLocalClipPresent(clip.clipUrl);
      }
      ctx.logger("info", "VideoGeneratorAgent used liveClips", { count: input.liveClips.length });
      return {
        clips: input.liveClips,
        providerHints: input.liveClips.map((c) => c.provider || "live_pipeline"),
        composeProfile: composeProfile ?? undefined,
      };
    }

    if (input.composedOutput?.path) {
      assertLocalClipPresent(input.composedOutput.path);
      const clip: VideoClip = {
        sceneNumber: 1,
        clipUrl: input.composedOutput.path.startsWith("file://")
          ? input.composedOutput.path
          : `file://${input.composedOutput.path}`,
        provider: input.composedOutput.provider || "ffmpeg_local",
        jobId: input.composedOutput.jobId || "compose",
      };
      const renderReceipt = await probeRenderReceipt(input.composedOutput.path, {
        durationTargetSec: input.durationTargetSec,
        expectAudio: input.audioMode !== undefined,
      });
      ctx.logger(
        renderReceipt.mismatches.length ? "warn" : "info",
        "VideoGeneratorAgent render receipt (ffprobe)",
        {
          provider: clip.provider,
          durationSec: renderReceipt.durationSec,
          resolution: `${renderReceipt.width ?? "?"}x${renderReceipt.height ?? "?"}`,
          fps: renderReceipt.fps,
          hasAudioStream: renderReceipt.hasAudioStream,
          mismatches: renderReceipt.mismatches,
        }
      );
      return {
        clips: [clip],
        providerHints: [clip.provider],
        composeProfile: composeProfile ?? undefined,
        renderReceipt,
        gateFailReasons: renderReceipt.mismatches.length
          ? renderReceipt.mismatches.map((m) => `RENDER_RECEIPT_MISMATCH:${m}`)
          : undefined,
      };
    }

    const sceneCount = composeProfile?.sceneCount ?? Math.max(1, input.assets.length);
    const assets =
      composeProfile && input.assets.length !== sceneCount
        ? Array.from({ length: sceneCount }, (_, i) => {
            const existing = input.assets[i];
            return (
              existing || {
                sceneNumber: i + 1,
                url: `mock://scene-${i + 1}.png`,
              }
            );
          })
        : input.assets;

    const clips: VideoClip[] = (assets.length ? assets : [{ sceneNumber: 1, url: "mock://scene-1.png" }])
      .slice(0, sceneCount)
      .map((a) => ({
        sceneNumber: a.sceneNumber,
        clipUrl: `mock://clip-${a.sceneNumber}.mp4`,
        provider: composeProfile ? "mock_viral_compose" : "mock",
        jobId: `job-${a.sceneNumber}`,
      }));
    return {
      clips,
      providerHints: clips.map((c) => c.provider),
      composeProfile: composeProfile ?? undefined,
    };
  }
}
