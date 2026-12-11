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

const STOP_WORDS = new Set([
  "the", "and", "for", "with", "that", "this", "from", "into", "about", "how", "why",
  "của", "và", "cho", "với", "trong", "những", "các", "một", "khi", "được", "là", "về",
]);

function tokenizeSignificant(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]+/gu, " ")
    .split(/\s+/)
    .filter((w) => w.length >= 2 && !STOP_WORDS.has(w));
}

/** Score lexical grounding of a claim against topic tokens (0..1). */
export function scoreClaimRelevance(claim: string, topic: string): number {
  const topicTokens = tokenizeSignificant(topic);
  if (topicTokens.length === 0) return 0.7;
  const claimSet = new Set(tokenizeSignificant(claim));
  let hits = 0;
  for (const tok of topicTokens) {
    if (claimSet.has(tok)) hits++;
  }
  return hits / topicTokens.length;
}

/** Deduplicate claims, calibrate confidence with lexical grounding, and sort highest-confidence first. */
export function refineResearchClaims(rawClaims: ResearchClaim[], topic: string): ResearchClaim[] {
  const seen = new Set<string>();
  const out: ResearchClaim[] = [];

  for (const c of rawClaims) {
    const clean = String(c.claim || "").replace(/\s+/g, " ").trim();
    if (clean.length < 4) continue;
    const key = clean.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);

    const baseConf =
      typeof c.confidence === "number" && Number.isFinite(c.confidence)
        ? Math.max(0.1, Math.min(1, c.confidence))
        : 0.7;
    const relevance = scoreClaimRelevance(clean, topic);
    // Modestly reward topic-grounded claims and penalize completely unrelated claims
    const adjustedConf = Number(
      Math.max(0.15, Math.min(0.98, baseConf * (0.85 + 0.2 * relevance))).toFixed(3)
    );
    const sources = Array.isArray(c.sources) && c.sources.length ? [...new Set(c.sources.map(String))] : ["local_niche_bank"];
    out.push({
      claim: clean,
      verified: c.verified !== false && adjustedConf >= 0.5,
      confidence: adjustedConf,
      sources,
    });
  }

  return out.sort((a, b) => {
    if (a.verified !== b.verified) return a.verified ? -1 : 1;
    return b.confidence - a.confidence;
  });
}

export class ResearchAgent extends BaseAgent<ResearchInput, ResearchOutput> {
  name = "ResearchAgent";
  version = "1.4.0";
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
        const claims = refineResearchClaims(
          parsed.claims.map((c) => ({
            claim: String(c.claim || "").trim() || input.topic,
            verified: c.verified !== false,
            confidence:
              typeof c.confidence === "number" && Number.isFinite(c.confidence)
                ? Math.max(0, Math.min(1, c.confidence))
                : 0.7,
            sources: Array.isArray(c.sources) && c.sources.length ? c.sources : ["freellm"],
          })),
          input.topic
        );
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

  private fallback(input: ResearchInput, _vi: boolean): ResearchOutput {
    const topic = input.topic.trim();
    // Niche spoken facts — never writer meta-instructions (those leaked into voiceover).
    const facts = nicheSpokenFacts(topic, input.language);
    const rawClaims: ResearchClaim[] = facts.slice(0, 4).map((claim, i) => ({
      claim,
      verified: true,
      confidence: 0.76 - i * 0.02,
      sources: ["local_niche_bank"],
    }));
    const claims = refineResearchClaims(rawClaims, topic).slice(0, 3);
    const summary = claims.slice(0, 2).map((c) => c.claim).join(" ") || topic;
    return { claims, summary };
  }
}
