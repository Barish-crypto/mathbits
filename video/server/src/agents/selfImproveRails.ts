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
export const RECURSIVE_INTELLIGENCE_GENERATION = 19;

/** Per-agent sticky rails (fix hints promoted from lessons / synthesis). */
export const AGENT_SELF_IMPROVE_RAILS: Record<string, string[]> = {
  ManagerAgent: [
    "[rail:orchestration] Prefer topological CREATE plan; refuse unpaid Grok side-paths",
    "[rail:orchestration] Rank agent_suite reliability above revenue when recursion is armed",
    "[rail:gen] ManagerAgent recursive harden — keep tests green, no paid Grok, kill switch intact",
    "[rail:gen14] ManagerAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:gen16] ManagerAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:gen18] ManagerAgent recursive harden — tests green, no paid Grok, kill switch intact",
  ],
  TrendHunterAgent: [
    "[rail:trend] Prefer STEM viral formats myth/quiz/number with hook ≤2s",
    "[rail:trend] Reject non-educational clickbait that cannot cite a mechanism",
    "[rail:gen] TrendHunterAgent recursive harden — keep tests green, no paid Grok, kill switch intact",
    "[rail:gen14] TrendHunterAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:gen16] TrendHunterAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:gen18] TrendHunterAgent recursive harden — tests green, no paid Grok, kill switch intact",
  ],
  ResearchAgent: [
    "[rail:research] Every claim needs a quantitative or SI-backed mechanism",
    "[rail:research] Prefer primary STEM sources; flag speculation explicitly",
    "[rail:gen] ResearchAgent recursive harden — keep tests green, no paid Grok, kill switch intact",
    "[rail:gen14] ResearchAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:gen16] ResearchAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:gen18] ResearchAgent recursive harden — tests green, no paid Grok, kill switch intact",
  ],
  ScriptwriterAgent: [
    "[rail:duration] Keep spoken word budget ≥ durationTargetSec × SPOKEN_WORDS_PER_SEC end-to-end",
    "[rail:duration] Increase spoken word budget (~2.45 wps, durationIntegrity.SPOKEN_WORDS_PER_SEC; min 40 words) and keep durationTargetSec end-to-end",
    "[rail:duration] Increase spoken word budget (~3.0 wps) and keep durationTargetSec end-to-end",
    "[rail:content] Tighten hook/body via Content Intelligence + Research claims",
    "[rail:duration] Increase spoken word budget (×3.4 wps) and keep durationTargetSec end-to-end",
    "[rail:content] Hook ≤2s; no generic tip lists for curated viral STEM",
    "[rail:vi] Never use ASCII '~' before numbers — use ≈ or 'khoảng'",
    "[rail:gen] ScriptwriterAgent recursive harden — keep tests green, no paid Grok, kill switch intact",
    "[rail:gen14] ScriptwriterAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:gen16] ScriptwriterAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:gen18] ScriptwriterAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:gen19] ScriptwriterAgent recursive harden — tests green, no paid Grok, kill switch intact",
  ],
  StoryboardAgent: [
    "[rail:storyboard] Align scene beats to hook/body/CTA; keep on-screen labels Vietnamese",
    "[rail:storyboard] Budget scene durations so spoken track is not truncated",
    "[rail:gen] StoryboardAgent recursive harden — keep tests green, no paid Grok, kill switch intact",
    "[rail:gen15] StoryboardAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:gen17] StoryboardAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:gen19] StoryboardAgent recursive harden — tests green, no paid Grok, kill switch intact",
  ],
  VisualGeneratorAgent: [
    "[rail:visual] Prefer liveAssets/Pixabay; enrich English stock queries",
    "[rail:visual] Avoid black/placeholder frames when stock fails — retry query",
    "[rail:gen] VisualGeneratorAgent recursive harden — keep tests green, no paid Grok, kill switch intact",
    "[rail:gen15] VisualGeneratorAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:gen17] VisualGeneratorAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:gen19] VisualGeneratorAgent recursive harden — tests green, no paid Grok, kill switch intact",
  ],
  QAInspectorAgent: [
    "[rail:other] Review pipeline gates and agent inputs",
    "[rail:qa] Fail closed on duration mismatch and Vietnamese compound splits",
    "[rail:qa] Prefer free local layout_qa over paid vision unless explicitly armed",
    "[rail:gen] QAInspectorAgent recursive harden — keep tests green, no paid Grok, kill switch intact",
    "[rail:gen15] QAInspectorAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:gen17] QAInspectorAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:gen19] QAInspectorAgent recursive harden — tests green, no paid Grok, kill switch intact",
  ],
  VideoGeneratorAgent: [
    "[rail:subtitle] Never split Vietnamese compound words across subtitle cues",
    "[rail:audio] Re-TTS when spoken duration undershoots target beyond tolerance",
    "[rail:gen] VideoGeneratorAgent recursive harden — keep tests green, no paid Grok, kill switch intact",
    "[rail:gen15] VideoGeneratorAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:gen17] VideoGeneratorAgent recursive harden — tests green, no paid Grok, kill switch intact",
  ],
  GrowthOptimizerAgent: [
    "[rail:growth] Title/hashtags must match contentFormat; keep STEM honesty",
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
