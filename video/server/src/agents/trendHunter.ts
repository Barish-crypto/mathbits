import { BaseAgent } from "./base.js";
import { AgentContext, TrendItem } from "./types.js";
import { extractJson, freeAgentChat } from "./freeLlmAssist.js";

export interface TrendHunterInput {
  topic: string;
  language: string;
}

export interface TrendHunterOutput {
  trends: TrendItem[];
}

export class TrendHunterAgent extends BaseAgent<TrendHunterInput, TrendHunterOutput> {
  name = "TrendHunterAgent";
  version = "1.1.0";
  timeoutMs = 60000;
  maxRetries = 3;

  protected async executeInternal(input: TrendHunterInput, ctx: AgentContext): Promise<TrendHunterOutput> {
    const vi = (input.language || "").toLowerCase().startsWith("vi");
    const prompt = vi
      ? `Đề xuất 3 góc content TikTok faceless liên quan: "${input.topic}".
JSON thuần: {"trends":[{"topic":"góc ngắn","source":"freellm","confidence":0.0,"metadata":{"hookStyle":"curiosity|list|myth","whyNow":"..."}}]}
confidence 0.6-0.9. topic phải cụ thể, có số hoặc khung list nếu hợp.`
      : `Suggest 3 faceless TikTok content angles for: "${input.topic}".
Pure JSON: {"trends":[{"topic":"short angle","source":"freellm","confidence":0.0,"metadata":{"hookStyle":"curiosity|list|myth","whyNow":"..."}}]}
confidence 0.6-0.9. Make angles specific (numbers/lists when useful).`;

    const live = await freeAgentChat(prompt, { label: "TrendHunterAgent" });
    if (live) {
      const parsed = extractJson<{ trends?: TrendItem[] }>(live.content);
      if (Array.isArray(parsed?.trends) && parsed!.trends!.length > 0) {
        ctx.logger("info", "TrendHunterAgent used free LLM", { provider: live.provider });
        return {
          trends: parsed!.trends!.slice(0, 5).map((t) => ({
            topic: String(t.topic || input.topic).trim(),
            source: t.source || "freellmapi",
            confidence: typeof t.confidence === "number" ? t.confidence : 0.7,
            metadata: { language: input.language, ...(t.metadata || {}) },
          })),
        };
      }
    }

    return {
      trends: [
        {
          topic: vi ? `3 mẹo nhanh về ${input.topic}` : `3 quick tips on ${input.topic}`,
          source: "local_angle_bank",
          confidence: 0.75,
          metadata: { language: input.language, hookStyle: "list" },
        },
        {
          topic: vi
            ? `Sai lầm phổ biến khi làm ${input.topic}`
            : `Common mistakes with ${input.topic}`,
          source: "local_angle_bank",
          confidence: 0.7,
          metadata: { language: input.language, hookStyle: "myth" },
        },
        {
          topic: input.topic,
          source: "seed_topic",
          confidence: 0.65,
          metadata: { language: input.language, hookStyle: "curiosity" },
        },
      ],
    };
  }
}
