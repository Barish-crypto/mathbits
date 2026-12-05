import { BaseAgent } from "./base.js";
import { AgentContext, VideoClip } from "./types.js";

export interface VideoGeneratorInput {
  assets: { sceneNumber: number; url: string }[];
}

export interface VideoGeneratorOutput {
  clips: VideoClip[];
}

export class VideoGeneratorAgent extends BaseAgent<VideoGeneratorInput, VideoGeneratorOutput> {
  name = "VideoGeneratorAgent";
  version = "1.0.0";
  timeoutMs = 300000;
  maxRetries = 3;

  protected async executeInternal(input: VideoGeneratorInput, ctx: AgentContext): Promise<VideoGeneratorOutput> {
    const clips: VideoClip[] = input.assets.map((a) => ({
      sceneNumber: a.sceneNumber,
      clipUrl: `mock://clip-${a.sceneNumber}.mp4`,
      provider: "mock",
      jobId: `job-${a.sceneNumber}`,
    }));
    return { clips };
  }
}
