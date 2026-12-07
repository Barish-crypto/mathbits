import { BaseAgent } from "./base.js";
import { AgentContext, ResearchClaim } from "./types.js";
import { extractJson, freeAgentChat } from "./freeLlmAssist.js";
import { nicheSpokenFacts } from "../content/nicheFacts.js";
import {
  PRODUCTION_PROMPT_VERSION,
  renderProductionPrompt,
} from "../prompts/productionPrompts.js";
import { gateResearchOutput } from "../prompts/promptQualityGates.js";

export interface ResearchInput {
  topic: string;
  language: string;
  /** M17.1 Prompt Intelligence research craft hint. */
  promptHints?: { researchHint?: string };
}

export interface ResearchOutput {
  claims: ResearchClaim[];
  summary: string;
  promptVersion?: string;
  gateFailReasons?: string[];
}

export class ResearchAgent extends BaseAgent<ResearchInput, ResearchOutput> {
  name = "ResearchAgent";
  version = "1.3.0";
  timeoutMs = 120000;
  maxRetries = 3;

  protected async executeInternal(input: ResearchInput, ctx: AgentContext): Promise<ResearchOutput> {
    const vi = (input.language || "").toLowerCase().startsWith("vi");
    const craft = input.promptHints?.researchHint
      ? `\nCraft guidance (sanitized): ${input.promptHints.researchHint.slice(0, 360)}`
      : "";
    const rendered = renderProductionPrompt(
      "research",
      { topic: input.topic },
      { language: input.language }
    );
    const prompt = `${rendered.text}${craft}`;

    const live = await freeAgentChat(prompt, { label: "ResearchAgent", requireJson: true });
    if (live) {
      const parsed = extractJson<{ summary?: string; claims?: ResearchClaim[] }>(live.content);
      if (parsed?.summary && Array.isArray(parsed.claims) && parsed.claims.length > 0) {
        const claims = parsed.claims.map((c) => ({
          claim: String(c.claim || "").trim() || input.topic,
          verified: c.verified !== false,
          confidence:
            typeof c.confidence === "number" && Number.isFinite(c.confidence)
              ? Math.max(0, Math.min(1, c.confidence))
              : 0.7,
          sources: Array.isArray(c.sources) && c.sources.length ? c.sources : ["freellm"],
        }));
        const gates = gateResearchOutput({ summary: parsed.summary.trim(), claims });
        if (gates.failReasons.some((r) => /no_fake_stats|no_invented_citation/.test(r))) {
          ctx.logger("warn", "ResearchAgent FreeLLM failed hard gates — fallback", {
            failReasons: gates.failReasons,
            promptVersion: rendered.version,
          });
        } else {
          ctx.logger("info", "ResearchAgent used free LLM", {
            provider: live.provider,
            promptVersion: rendered.version,
            gateFailReasons: gates.failReasons,
          });
          return {
            summary: parsed.summary.trim(),
            claims,
            promptVersion: rendered.version,
            gateFailReasons: gates.failReasons,
          };
        }
      }
    }

    return { ...this.fallback(input, vi), promptVersion: PRODUCTION_PROMPT_VERSION };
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
