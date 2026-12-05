import { BaseAgent } from "./base.js";
import { AgentContext, Metadata } from "./types.js";

export interface GrowthOptimizerInput {
  topic: string;
  script: string;
  platform: string;
}

export interface GrowthOptimizerOutput {
  metadata: Metadata;
}

export class GrowthOptimizerAgent extends BaseAgent<GrowthOptimizerInput, GrowthOptimizerOutput> {
  name = "GrowthOptimizerAgent";
  version = "1.0.0";
  timeoutMs = 60000;
  maxRetries = 2;

  protected async executeInternal(input: GrowthOptimizerInput, ctx: AgentContext): Promise<GrowthOptimizerOutput> {
    const metadata: Metadata = {
      title: `${input.topic} - Must Watch!`,
      description: `Learn about ${input.topic}. ${input.script.substring(0, 100)}`,
      hashtags: [`#${input.topic.replace(/\s+/g, "")}`, "#shorts", "#viral"],
      thumbnailConcept: `Thumbnail for ${input.topic}`,
    };
    return { metadata };
  }
}
