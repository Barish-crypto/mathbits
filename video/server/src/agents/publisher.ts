import { BaseAgent } from "./base.js";
import { AgentContext, PublishResult } from "./types.js";

export interface PublisherInput {
  videoJobId: string;
  platform: string;
  metadata: { title: string; description: string; hashtags: string[] };
  videoUrl: string;
}

export interface PublisherOutput {
  result: PublishResult;
}

export class PublisherAgent extends BaseAgent<PublisherInput, PublisherOutput> {
  name = "PublisherAgent";
  version = "1.0.0";
  timeoutMs = 120000;
  maxRetries = 3;

  protected async executeInternal(input: PublisherInput, ctx: AgentContext): Promise<PublisherOutput> {
    // Mock implementation - real would call platform APIs
    const result: PublishResult = {
      platform: input.platform,
      success: true,
      platformPostId: `mock-${input.platform}-${Date.now()}`,
      url: `https://${input.platform}.com/mock`,
    };
    return { result };
  }
}
