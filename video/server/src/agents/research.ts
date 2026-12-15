import { BaseAgent } from "./base.js";
import { AgentContext, ResearchClaim } from "./types.js";
import { extractJson, freeAgentChat } from "./freeLlmAssist.js";
import { nicheSpokenFacts } from "../content/nicheFacts.js";
import {
  PRODUCTION_PROMPT_VERSION,
  renderProductionPrompt,
} from "../prompts/productionPrompts.js";
import { gateResearchOutput } from "../prompts/promptQualityGates.js";
import { findCuratedStemSpec, type CuratedContentFormat } from "../m87/curatedStemRegistry.js";
import { adaptResearchClaims } from "../m811/trendResearchGate.js";

export interface ResearchInput {
  topic: string;
  language: string;
  /** Optional viral/content format — biases curated STEM claim seeding. */
  contentFormat?: CuratedContentFormat;
  /** M17.1 Prompt Intelligence research craft hint. */
  promptHints?: { researchHint?: string };
}

/**
 * Prefer curated STEM scene scripts/cards for viral formats so ResearchAgent
 * fallback claims match myth_vs_fact / quiz_reveal / surprising_number scientific beats
 * (not generic niche tips).
 */
export function buildCuratedViralResearchClaims(topic: string): ResearchClaim[] {
  const curated = findCuratedStemSpec(topic);
  if (!curated) return [];
  const format = curated.contentFormat ?? "explainer";
  if (format !== "myth_vs_fact" && format !== "quiz_reveal" && format !== "surprising_number") {
    return [];
  }
  const out: ResearchClaim[] = [];
  const seen = new Set<string>();
  const push = (text: string, confidence: number) => {
    const clean = String(text || "").replace(/\s+/g, " ").trim();
    if (clean.length < 12) return;
    const key = clean.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    out.push({
      claim: clean,
      // curated_stem là nhãn nội bộ, không phải citation → cấm verified (issue #4).
      verified: false,
      confidence,
      sources: [`curated_stem:${curated.id}`],
      sourceUrl: null,
      doi: null,
      support: "unsupported",
      verifiability: "unverifiable",
    });
  };
  if (curated.hookNarration) push(curated.hookNarration, 0.92);
  if (curated.keyFormula) push(curated.keyFormula.replace(/^KEY:\s*/i, "").trim(), 0.9);
  // Surprising-number boards: surface SI magnitude pills before long scene scripts.
  if (format === "surprising_number") {
    for (const [label, value] of curated.statPills.slice(0, 2)) {
      push(`${label}: ${value}`, 0.91);
    }
  }
  // Myth/quiz boards: lead with scene-1 tension cards before long scripts.
  if (format === "myth_vs_fact" || format === "quiz_reveal") {
    for (const card of curated.scenes[0]?.cards?.slice(0, 2) ?? []) {
      push(card, 0.91);
    }
  }
  for (const scene of curated.scenes.slice(0, 3)) {
    push(scene.script, 0.88);
    for (const card of scene.cards.slice(0, 2)) push(card, 0.84);
  }
  return refineResearchClaims(out, topic).slice(0, 4);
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
    // Gate issue #4: verified chỉ khi sourceUrl/DOI truy được; freellm/
    // curated_stem/local_niche_bank tự khai verified đều bị hạ.
    const gated = adaptResearchClaims([{
      text: clean, sources, sourceUrl: c.sourceUrl ?? null, doi: c.doi ?? null,
      support: c.support, claimedVerified: c.verified,
    }]).claims[0]!;
    out.push({
      claim: clean,
      verified: gated.verified,
      confidence: adjustedConf,
      sources,
      sourceUrl: gated.sourceUrl,
      doi: gated.doi,
      support: gated.support,
      verifiability: gated.verifiability,
    });
  }

  return out.sort((a, b) => {
    if (a.verified !== b.verified) return a.verified ? -1 : 1;
    return b.confidence - a.confidence;
  });
}

/** Prompt note so FreeLLM claims follow the curated viral beat (myth / quiz / number). */
export function buildViralResearchFormatHint(
  topic: string,
  contentFormat?: CuratedContentFormat
): string {
  const format = contentFormat ?? findCuratedStemSpec(topic)?.contentFormat;
  if (format === "surprising_number") {
    return `\nViral STEM format surprising_number: seed claims must open with the shocking magnitude (SI units), include the governing formula, and one everyday-scale payoff. Prefer quantitative claims over slogans.`;
  }
  if (format === "quiz_reveal") {
    return `\nViral STEM format quiz_reveal: seed claims must include the A-vs-B bet/question, the verified reveal with SI units or governing law, and one general-rule payoff. Prefer quantitative claims over slogans.`;
  }
  if (format === "myth_vs_fact") {
    return `\nViral STEM format myth_vs_fact: seed claims must include the misconception hook, the verified counter-fact with SI units/formula, and one everyday payoff. Prefer quantitative claims over slogans.`;
  }
  return "";
}

export class ResearchAgent extends BaseAgent<ResearchInput, ResearchOutput> {
  name = "ResearchAgent";
  version = "1.5.2";
  timeoutMs = 120000;
  maxRetries = 3;

  protected async executeInternal(input: ResearchInput, ctx: AgentContext): Promise<ResearchOutput> {
    const vi = (input.language || "").toLowerCase().startsWith("vi");
    const curatedViral = buildCuratedViralResearchClaims(input.topic);
    const formatHint =
      curatedViral.length > 0
        ? buildViralResearchFormatHint(input.topic, input.contentFormat)
        : "";
    const craft = input.promptHints?.researchHint
      ? `\nCraft guidance (sanitized): ${input.promptHints.researchHint.slice(0, 360)}`
      : "";
    const rendered = renderProductionPrompt(
      "research",
      { topic: input.topic },
      { language: input.language }
    );
    const prompt = `${rendered.text}${craft}${formatHint}`;

    const live = await freeAgentChat(prompt, { label: "ResearchAgent", requireJson: true });
    if (live) {
      const parsed = extractJson<{ summary?: string; claims?: ResearchClaim[] }>(live.content);
      if (parsed?.summary && Array.isArray(parsed.claims) && parsed.claims.length > 0) {
        const mergedRaw = [
          ...curatedViral,
          ...parsed.claims.map((c) => ({
            claim: String(c.claim || "").trim() || input.topic,
            verified: false, // LLM tự khai không tính; refine gate theo sourceUrl/DOI
            confidence:
              typeof c.confidence === "number" && Number.isFinite(c.confidence)
                ? Math.max(0, Math.min(1, c.confidence))
                : 0.7,
            sources: Array.isArray(c.sources) && c.sources.length ? c.sources : ["freellm"],
          })),
        ];
        const claims = refineResearchClaims(mergedRaw, input.topic).slice(0, 4);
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
            curatedSeeded: curatedViral.length,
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
    const curatedViral = buildCuratedViralResearchClaims(topic);
    if (curatedViral.length >= 2) {
      const summary = curatedViral.slice(0, 2).map((c) => c.claim).join(" ") || topic;
      return { claims: curatedViral.slice(0, 3), summary };
    }
    // Niche spoken facts — never writer meta-instructions (those leaked into voiceover).
    const facts = nicheSpokenFacts(topic, input.language);
    const rawClaims: ResearchClaim[] = facts.slice(0, 4).map((claim, i) => ({
      claim,
      verified: false, // local_niche_bank không phải citation (issue #4)
      confidence: 0.76 - i * 0.02,
      sources: ["local_niche_bank"],
    }));
    const claims = refineResearchClaims(rawClaims, topic).slice(0, 3);
    const summary = claims.slice(0, 2).map((c) => c.claim).join(" ") || topic;
    return { claims, summary };
  }
}
