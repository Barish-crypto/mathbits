import fs from "node:fs";
import { BaseAgent } from "./base.js";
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
      ctx.logger("info", "VideoGeneratorAgent used composedOutput", {
        provider: clip.provider,
      });
      return {
        clips: [clip],
        providerHints: [clip.provider],
        composeProfile: composeProfile ?? undefined,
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
