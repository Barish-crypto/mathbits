import { BaseAgent } from "./base.js";
import { AgentContext, ResearchClaim } from "./types.js";

export interface ResearchInput {
  topic: string;
  language: string;
}

export interface ResearchOutput {
  claims: ResearchClaim[];
  summary: string;
}

export class ResearchAgent extends BaseAgent<ResearchInput, ResearchOutput> {
  name = "ResearchAgent";
  version = "1.0.0";
  timeoutMs = 120000;
  maxRetries = 3;

  protected async executeInternal(input: ResearchInput, ctx: AgentContext): Promise<ResearchOutput> {
    const claims: ResearchClaim[] = [
      {
        claim: `Topic: ${input.topic}`,
        verified: true,
        confidence: 0.9,
        sources: ["mock-source"],
      },
    ];
    return { claims, summary: `Research summary for ${input.topic}` };
  }
}
