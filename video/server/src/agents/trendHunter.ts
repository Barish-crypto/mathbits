import { BaseAgent } from "./base.js";
import { AgentContext, TrendItem } from "./types.js";

export interface TrendHunterInput {
  topic: string;
  language: string;
}

export interface TrendHunterOutput {
  trends: TrendItem[];
}

export class TrendHunterAgent extends BaseAgent<TrendHunterInput, TrendHunterOutput> {
  name = "TrendHunterAgent";
  version = "1.0.0";
  timeoutMs = 60000;
  maxRetries = 3;

  protected async executeInternal(input: TrendHunterInput, ctx: AgentContext): Promise<TrendHunterOutput> {
    // Mock implementation - real would call trend APIs
    const trends: TrendItem[] = [
      {
        topic: input.topic,
        source: "mock",
        confidence: 0.8,
        metadata: { language: input.language },
      },
    ];
    return { trends };
  }
}
