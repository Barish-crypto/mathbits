import { BaseAgent } from "./base.js";
import { AgentContext, ResearchClaim } from "./types.js";
import { extractJson, freeAgentChat } from "./freeLlmAssist.js";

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
  version = "1.1.0";
  timeoutMs = 120000;
  maxRetries = 3;

  protected async executeInternal(input: ResearchInput, ctx: AgentContext): Promise<ResearchOutput> {
    const vi = (input.language || "").toLowerCase().startsWith("vi");
    const prompt = vi
      ? `Nghiên cứu ngắn cho video TikTok faceless về: "${input.topic}".
Trả về JSON thuần (không markdown):
{"summary":"3-5 câu tiếng Việt, cụ thể, dùng được để viết voiceover","claims":[{"claim":"...","verified":true,"confidence":0.0,"sources":["knowledge"]}]}
Yêu cầu: 2-4 claims thực tế/hữu ích, tránh sáo rỗng, confidence 0.6-0.9.`
      : `Short research brief for a faceless TikTok about: "${input.topic}".
Return pure JSON (no markdown):
{"summary":"3-5 concrete sentences usable for a voiceover","claims":[{"claim":"...","verified":true,"confidence":0.0,"sources":["knowledge"]}]}
Need 2-4 useful claims, no fluff, confidence 0.6-0.9.`;

    const live = await freeAgentChat(prompt, { label: "ResearchAgent" });
    if (live) {
      const parsed = extractJson<{ summary?: string; claims?: ResearchClaim[] }>(live.content);
      if (parsed?.summary && Array.isArray(parsed.claims) && parsed.claims.length > 0) {
        ctx.logger("info", "ResearchAgent used free LLM", { provider: live.provider });
        return {
          summary: parsed.summary.trim(),
          claims: parsed.claims.map((c) => ({
            claim: String(c.claim || "").trim() || input.topic,
            verified: c.verified !== false,
            confidence: typeof c.confidence === "number" ? c.confidence : 0.7,
            sources: Array.isArray(c.sources) && c.sources.length ? c.sources : ["freellm"],
          })),
        };
      }
    }

    return this.fallback(input, vi);
  }

  private fallback(input: ResearchInput, vi: boolean): ResearchOutput {
    const claims: ResearchClaim[] = [
      {
        claim: vi
          ? `${input.topic}: bắt đầu với 1 thói quen nhỏ, đo kết quả sau 7 ngày.`
          : `${input.topic}: start with one tiny habit and measure after 7 days.`,
        verified: true,
        confidence: 0.75,
        sources: ["local_heuristic"],
      },
      {
        claim: vi
          ? `Người xem giữ attention nếu tip cụ thể + số liệu ngắn (thời gian, bước, ví dụ).`
          : `Viewers stay if tips are concrete with short numbers (time, steps, example).`,
        verified: true,
        confidence: 0.8,
        sources: ["local_heuristic"],
      },
    ];
    const summary = vi
      ? `Chủ đề ${input.topic}: đưa 2–3 mẹo cụ thể, mỗi mẹo 1 hành động rõ, kết bằng lời kêu gọi lưu/follow. Tránh lý thuyết dài.`
      : `Topic ${input.topic}: give 2–3 concrete tips, each one clear action, end with save/follow CTA. Avoid long theory.`;
    return { claims, summary };
  }
}
