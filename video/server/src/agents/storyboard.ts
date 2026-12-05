import { BaseAgent } from "./base.js";
import { AgentContext, Storyboard, SceneSpec } from "./types.js";

export interface StoryboardInput {
  script: string;
  durationTarget: number;
}

export interface StoryboardOutput {
  storyboard: Storyboard;
}

export class StoryboardAgent extends BaseAgent<StoryboardInput, StoryboardOutput> {
  name = "StoryboardAgent";
  version = "1.0.0";
  timeoutMs = 60000;
  maxRetries = 2;

  protected async executeInternal(input: StoryboardInput, ctx: AgentContext): Promise<StoryboardOutput> {
    const sceneCount = Math.max(3, Math.ceil(input.durationTarget / 5));
    const scenes: SceneSpec[] = [];
    for (let i = 1; i <= sceneCount; i++) {
      scenes.push({
        sceneNumber: i,
        description: `Scene ${i}`,
        shotType: "medium",
        durationSec: 5,
        visualPrompt: `Visual for scene ${i}`,
        audioCue: `Audio for scene ${i}`,
      });
    }
    const storyboard: Storyboard = {
      scenes,
      totalDurationSec: sceneCount * 5,
    };
    return { storyboard };
  }
}
