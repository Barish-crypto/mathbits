import fs from "node:fs";
import { BaseAgent } from "./base.js";
import { AgentContext, VideoClip } from "./types.js";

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

export interface VideoGeneratorInput {
  assets: { sceneNumber: number; url: string }[];
  /**
   * Pre-composed clips from FFmpeg / free live pipeline — prefer over mock://.
   */
  liveClips?: VideoClip[];
  /** Final composed MP4 when single-file render. */
  composedOutput?: { path: string; provider?: string; jobId?: string };
}

export interface VideoGeneratorOutput {
  clips: VideoClip[];
  providerHints?: string[];
}

export class VideoGeneratorAgent extends BaseAgent<VideoGeneratorInput, VideoGeneratorOutput> {
  name = "VideoGeneratorAgent";
  version = "1.3.0";
  timeoutMs = 300000;
  maxRetries = 3;

  protected async executeInternal(
    input: VideoGeneratorInput,
    ctx: AgentContext
  ): Promise<VideoGeneratorOutput> {
    if (Array.isArray(input.liveClips) && input.liveClips.length > 0) {
      for (const clip of input.liveClips) {
        assertLocalClipPresent(clip.clipUrl);
      }
      ctx.logger("info", "VideoGeneratorAgent used liveClips", { count: input.liveClips.length });
      return {
        clips: input.liveClips,
        providerHints: input.liveClips.map((c) => c.provider || "live_pipeline"),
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
      return { clips: [clip], providerHints: [clip.provider] };
    }

    const clips: VideoClip[] = input.assets.map((a) => ({
      sceneNumber: a.sceneNumber,
      clipUrl: `mock://clip-${a.sceneNumber}.mp4`,
      provider: "mock",
      jobId: `job-${a.sceneNumber}`,
    }));
    return { clips, providerHints: clips.map(() => "mock") };
  }
}
