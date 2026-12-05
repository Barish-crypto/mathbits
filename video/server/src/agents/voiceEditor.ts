import { BaseAgent } from "./base.js";
import { AgentContext, VoiceAsset } from "./types.js";

export interface VoiceEditorInput {
  script: string;
  language: string;
}

export interface VoiceEditorOutput {
  voice: VoiceAsset;
}

export class VoiceEditorAgent extends BaseAgent<VoiceEditorInput, VoiceEditorOutput> {
  name = "VoiceEditorAgent";
  version = "1.0.0";
  timeoutMs = 120000;
  maxRetries = 3;

  protected async executeInternal(input: VoiceEditorInput, ctx: AgentContext): Promise<VoiceEditorOutput> {
    const voice: VoiceAsset = {
      audioUrl: "mock://voice.mp3",
      subtitleUrl: "mock://subtitles.srt",
      durationSec: 30,
    };
    return { voice };
  }
}
