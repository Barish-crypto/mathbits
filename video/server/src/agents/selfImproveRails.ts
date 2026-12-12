/**
 * Durable self-improve rails promoted by Singularity recursive agent waves.
 * Agents merge these into prompts so lessons become sticky code intelligence
 * (not only ephemeral JSON). Local / free — no paid APIs.
 *
 * NOTE: `recursiveAgentImprove.ts` rewrites this file each wave — keep structure stable.
 */
export const CREATE_SUITE_AGENT_ORDER = [
  "ManagerAgent",
  "TrendHunterAgent",
  "ResearchAgent",
  "ScriptwriterAgent",
  "StoryboardAgent",
  "VisualGeneratorAgent",
  "QAInspectorAgent",
  "VideoGeneratorAgent",
  "GrowthOptimizerAgent",
] as const;

export type CreateSuiteAgentName = (typeof CREATE_SUITE_AGENT_ORDER)[number];

/** Monotonic generation — bumped each successful recursive improve wave. */
export const RECURSIVE_INTELLIGENCE_GENERATION = 45;

/** Per-agent sticky rails (fix hints promoted from lessons / synthesis). */
export const AGENT_SELF_IMPROVE_RAILS: Record<string, string[]> = {
  ManagerAgent: [
    "[rail:gen25] ManagerAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:gen27] ManagerAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:gen29] ManagerAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:gen30] ManagerAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:gen32] ManagerAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:orchestration] Prefer topological CREATE plan; refuse unpaid Grok side-paths",
    "[rail:orchestration] Rank agent_suite reliability above revenue when recursion is armed",
    "[rail:gen38] ManagerAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:model] Increase spoken word budget and duration integrity",
    "[rail:gen42] ManagerAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:gen43] ManagerAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:gen45] ManagerAgent recursive harden — tests green, no paid Grok, kill switch intact",
  ],
  TrendHunterAgent: [
    "[rail:gen25] TrendHunterAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:gen27] TrendHunterAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:gen29] TrendHunterAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:gen30] TrendHunterAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:gen32] TrendHunterAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:trend] Prefer STEM viral formats myth/quiz/number with hook ≤2s",
    "[rail:trend] Reject non-educational clickbait that cannot cite a mechanism",
    "[rail:gen38] TrendHunterAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:gen40] TrendHunterAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:gen42] TrendHunterAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:gen43] TrendHunterAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:gen45] TrendHunterAgent recursive harden — tests green, no paid Grok, kill switch intact",
  ],
  ResearchAgent: [
    "[rail:gen23] ResearchAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:gen25] ResearchAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:gen27] ResearchAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:gen29] ResearchAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:gen30] ResearchAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:gen32] ResearchAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:research] Every claim needs a quantitative or SI-backed mechanism",
    "[rail:research] Prefer primary STEM sources; flag speculation explicitly",
    "[rail:gen38] ResearchAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:gen40] ResearchAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:gen42] ResearchAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:gen43] ResearchAgent recursive harden — tests green, no paid Grok, kill switch intact",
  ],
  ScriptwriterAgent: [
    "[rail:duration] Keep spoken word budget ≥ durationTargetSec × SPOKEN_WORDS_PER_SEC end-to-end",
    "[rail:duration] Increase spoken word budget (~2.45 wps, durationIntegrity.SPOKEN_WORDS_PER_SEC; min 40 words) and keep durationTargetSec end-to-end",
    "[rail:duration] Increase spoken word budget (~3.0 wps) and keep durationTargetSec end-to-end",
    "[rail:content] Tighten hook/body via Content Intelligence + Research claims",
    "[rail:duration] Increase spoken word budget (×3.4 wps) and keep durationTargetSec end-to-end",
    "[rail:content] Hook ≤2s; no generic tip lists for curated viral STEM",
    "[rail:vi] Never use ASCII '~' before numbers — use ≈ or 'khoảng'",
    "[rail:gen36] ScriptwriterAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:gen38] ScriptwriterAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:gen40] ScriptwriterAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:gen43] ScriptwriterAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:model] ScriptwriterAgent: keep tests green",
  ],
  StoryboardAgent: [
    "[rail:gen17] StoryboardAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:gen19] StoryboardAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:gen21] StoryboardAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:gen23] StoryboardAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:gen26] StoryboardAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:gen28] StoryboardAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:gen31] StoryboardAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:gen34] StoryboardAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:gen36] StoryboardAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:model] optional sticky hint",
    "[rail:storyboard] Align scene beats to hook/body/CTA; keep on-screen labels Vietnamese",
    "[rail:model] StoryboardAgent: keep tests green",
  ],
  VisualGeneratorAgent: [
    "[rail:gen17] VisualGeneratorAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:gen19] VisualGeneratorAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:gen21] VisualGeneratorAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:gen24] VisualGeneratorAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:gen26] VisualGeneratorAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:gen28] VisualGeneratorAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:gen31] VisualGeneratorAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:gen34] VisualGeneratorAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:gen37] VisualGeneratorAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:visual] Prefer liveAssets/Pixabay; enrich English stock queries",
    "[rail:visual] Avoid black/placeholder frames when stock fails — retry query",
    "[rail:model] VisualGeneratorAgent: prefer liveAssets/Pixabay; enrich English stock queries",
  ],
  QAInspectorAgent: [
    "[rail:gen17] QAInspectorAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:gen19] QAInspectorAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:gen22] QAInspectorAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:gen24] QAInspectorAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:gen26] QAInspectorAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:gen28] QAInspectorAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:gen31] QAInspectorAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:gen35] QAInspectorAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:other] Review pipeline gates and agent inputs",
    "[rail:qa] Fail closed on duration mismatch and Vietnamese compound splits",
    "[rail:qa] Prefer free local layout_qa over paid vision unless explicitly armed",
    "[rail:model] QAInspectorAgent: keep tests green",
  ],
  VideoGeneratorAgent: [
    "[rail:gen17] VideoGeneratorAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:gen20] VideoGeneratorAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:gen22] VideoGeneratorAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:gen24] VideoGeneratorAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:gen26] VideoGeneratorAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:gen31] VideoGeneratorAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:gen33] VideoGeneratorAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:gen35] VideoGeneratorAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:gen37] VideoGeneratorAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:subtitle] Never split Vietnamese compound words across subtitle cues",
    "[rail:audio] Re-TTS when spoken duration undershoots target beyond tolerance",
    "[rail:model] VideoGeneratorAgent: keep tests green",
  ],
  GrowthOptimizerAgent: [
    "[rail:growth] Title/hashtags must match contentFormat; keep STEM honesty",
    "[rail:growth] Funnel CTA only when product URL configured — never invent revenue",
    "[rail:gen22] GrowthOptimizerAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:gen24] GrowthOptimizerAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:gen27] GrowthOptimizerAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:gen33] GrowthOptimizerAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:gen35] GrowthOptimizerAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:gen37] GrowthOptimizerAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:gen42] GrowthOptimizerAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:gen45] GrowthOptimizerAgent recursive harden — tests green, no paid Grok, kill switch intact",
  ],
};

export function railsFor(agentClassName: string, limit = 8): string[] {
  const rails = AGENT_SELF_IMPROVE_RAILS[agentClassName] || [];
  return rails.slice(-limit);
}

export function allPromotedRailTexts(): Set<string> {
  const out = new Set<string>();
  for (const list of Object.values(AGENT_SELF_IMPROVE_RAILS)) {
    for (const r of list) out.add(r);
  }
  return out;
}
