import { BaseAgent } from "./base.js";
import { AgentContext, AgentResult } from "./types.js";

export interface ManagerInput {
  jobId: string;
  userId: string;
  topic: string;
  mode: string;
  language: string;
}

export interface ManagerOutput {
  workflowId: string;
  plan: string[];
}

export class ManagerAgent extends BaseAgent<ManagerInput, ManagerOutput> {
  name = "ManagerAgent";
  version = "1.0.0";
  timeoutMs = 30000;
  maxRetries = 2;

  protected async executeInternal(input: ManagerInput, ctx: AgentContext): Promise<ManagerOutput> {
    const plan = [
      "research",
      "script",
      "storyboard",
      "character_design",
      "visual_generation",
      "video_generation",
      "voice_generation",
      "editing",
      "qa",
      "metadata",
      "publishing",
      "analytics",
    ];
    return { workflowId: ctx.workflowId, plan };
  }
}
