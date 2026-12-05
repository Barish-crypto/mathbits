import { BaseAgent } from "./base.js";
import { AgentContext, VisualAsset } from "./types.js";

export interface VisualGeneratorInput {
  scenes: { sceneNumber: number; visualPrompt: string }[];
}

export interface VisualGeneratorOutput {
  assets: VisualAsset[];
}

export class VisualGeneratorAgent extends BaseAgent<VisualGeneratorInput, VisualGeneratorOutput> {
  name = "VisualGeneratorAgent";
  version = "1.0.0";
  timeoutMs = 120000;
  maxRetries = 3;

  protected async executeInternal(input: VisualGeneratorInput, ctx: AgentContext): Promise<VisualGeneratorOutput> {
    const assets: VisualAsset[] = input.scenes.map((s) => ({
      sceneNumber: s.sceneNumber,
      url: `mock://scene-${s.sceneNumber}.png`,
      prompt: s.visualPrompt,
    }));
    return { assets };
  }
}
