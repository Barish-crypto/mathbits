import { BaseAgent } from "./base.js";
import { AgentContext, ResearchClaim } from "./types.js";
import { extractJson, freeAgentChat } from "./freeLlmAssist.js";
import { nicheSpokenFacts } from "../content/nicheFacts.js";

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
  version = "1.2.0";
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

    const live = await freeAgentChat(prompt, { label: "ResearchAgent", requireJson: true });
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
    const topic = input.topic.trim();
    // Niche spoken facts — never writer meta-instructions (those leaked into voiceover).
    const facts = nicheSpokenFacts(topic, input.language);
    const claims: ResearchClaim[] = facts.slice(0, 3).map((claim, i) => ({
      claim,
      verified: true,
      confidence: 0.72 + i * 0.02,
      sources: ["local_niche_bank"],
    }));
    const summary = facts.slice(0, 2).join(" ");
    return { claims, summary };
  }
}
