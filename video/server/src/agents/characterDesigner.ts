import { BaseAgent } from "./base.js";
import { AgentContext, CharacterProfile } from "./types.js";

export interface CharacterDesignerInput {
  userId: string;
  mode: string;
  topic: string;
}

export interface CharacterDesignerOutput {
  characters: CharacterProfile[];
}

export class CharacterDesignerAgent extends BaseAgent<CharacterDesignerInput, CharacterDesignerOutput> {
  name = "CharacterDesignerAgent";
  version = "1.0.0";
  timeoutMs = 60000;
  maxRetries = 2;

  protected async executeInternal(input: CharacterDesignerInput, ctx: AgentContext): Promise<CharacterDesignerOutput> {
    const characters: CharacterProfile[] = [
      {
        name: "Default Presenter",
        description: `A consistent presenter for ${input.topic}`,
        visualReferenceUrl: "mock://character.png",
        voiceId: "default-voice",
        outfit: "casual",
      },
    ];
    return { characters };
  }
}
