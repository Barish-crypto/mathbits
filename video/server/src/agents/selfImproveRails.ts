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
export const RECURSIVE_INTELLIGENCE_GENERATION = 173;

/** Per-agent sticky rails (fix hints promoted from lessons / synthesis). */
export const AGENT_SELF_IMPROVE_RAILS: Record<string, string[]> = {
  ManagerAgent: [
    "[rail:CREATE_BASELINE] Mỗi CREATE = 1 video đầy đủ nội dung + chính xác khoa học + minh họa/visualize/animation sinh động, không giống bot",
    "[rail:CONTENT_VISUAL_FORCE] Plan complete CREATE→MP4: 3-beat (~18s), hook ≤2s, vivid Scene-1 atoms; refuse unpaid Grok",
    "[rail:orchestration] Rank agent_suite reliability above revenue when recursion is armed",
    "[rail:gen161] ManagerAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:gen163] ManagerAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:gen164] ManagerAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:gen165] ManagerAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:gen166] ManagerAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:gen167] ManagerAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:gen168] ManagerAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:gen170] ManagerAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:gen171] ManagerAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:gen172] ManagerAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:gen173] ManagerAgent recursive harden — tests green, no paid Grok, kill switch intact",
  ],
  TrendHunterAgent: [
    "[rail:CREATE_BASELINE] Mỗi CREATE = 1 video đầy đủ nội dung + chính xác khoa học + minh họa/visualize/animation sinh động, không giống bot",
    "[rail:CONTENT_VISUAL_FORCE] Rank myth/quiz/number with ≤2s conflict hook; reject tip-list / bot-generic angles",
    "[rail:gen160] TrendHunterAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:gen161] TrendHunterAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:gen163] TrendHunterAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:gen164] TrendHunterAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:gen165] TrendHunterAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:trend] Prefer STEM viral formats myth/quiz/number with hook ≤2s",
    "[rail:trend] Reject non-educational clickbait that cannot cite a mechanism",
    "[rail:gen168] TrendHunterAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:gen170] TrendHunterAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:gen171] TrendHunterAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:gen172] TrendHunterAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:gen173] TrendHunterAgent recursive harden — tests green, no paid Grok, kill switch intact",
  ],
  ResearchAgent: [
    "[rail:CREATE_BASELINE] Mỗi CREATE = 1 video đầy đủ nội dung + chính xác khoa học + minh họa/visualize/animation sinh động, không giống bot",
    "[rail:CONTENT_VISUAL_FORCE] Ground every on-screen claim with SI/units — accuracy → hoàn hảo; never invent numbers",
    "[rail:gen161] ResearchAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:model] ResearchAgent: keep tests green",
    "[rail:gen163] ResearchAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:gen164] ResearchAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:gen165] ResearchAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:gen166] ResearchAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:gen167] ResearchAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:gen168] ResearchAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:gen170] ResearchAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:research] Every claim needs a quantitative or SI-backed mechanism",
    "[rail:gen172] ResearchAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:gen173] ResearchAgent recursive harden — tests green, no paid Grok, kill switch intact",
  ],
  ScriptwriterAgent: [
    "[rail:CREATE_BASELINE] Mỗi CREATE = 1 video đầy đủ nội dung + chính xác khoa học + minh họa/visualize/animation sinh động, không giống bot",
    "[rail:CONTENT_VISUAL_FORCE] Hook ≤2s + full story spine (mechanism→payoff); no generic tips; ≈ not ASCII '~'",
    "[rail:gen161] ScriptwriterAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:gen162] ScriptwriterAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:gen163] ScriptwriterAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:duration] Keep spoken word budget ≥ durationTargetSec × SPOKEN_WORDS_PER_SEC end-to-end",
    "[rail:duration] Increase spoken word budget (~2.45 wps, durationIntegrity.SPOKEN_WORDS_PER_SEC; min 40 words) and keep durationTargetSec end-to-end",
    "[rail:duration] Increase spoken word budget (~3.0 wps) and keep durationTargetSec end-to-end",
    "[rail:gen168] ScriptwriterAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:model] ScriptwriterAgent: keep tests green",
    "[rail:content] Tighten hook/body via Content Intelligence + Research claims",
    "[rail:duration] Increase spoken word budget (×3.4 wps) and keep durationTargetSec end-to-end",
    "[rail:content] Hook ≤2s; no generic tip lists for curated viral STEM",
    "[rail:vi] Never use ASCII '~' before numbers — use ≈ or 'khoảng'",
  ],
  StoryboardAgent: [
    "[rail:CREATE_BASELINE] Mỗi CREATE = 1 video đầy đủ nội dung + chính xác khoa học + minh họa/visualize/animation sinh động, không giống bot",
    "[rail:CONTENT_VISUAL_FORCE] S1 topic-semantic atoms (brain/orbit motifs — not abstract plasma); S2 mechanism; S3 payoff — VI labels",
    "[rail:gen139] StoryboardAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:storyboard] Align scene beats to hook/body/CTA; keep on-screen labels Vietnamese",
    "[rail:gen144] StoryboardAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:storyboard] Budget scene durations so spoken track is not truncated",
    "[rail:gen146] StoryboardAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:gen148] StoryboardAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:gen149] StoryboardAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:model] StoryboardAgent: keep tests green",
    "[rail:gen157] StoryboardAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:gen160] StoryboardAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:gen162] StoryboardAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:gen169] StoryboardAgent recursive harden — tests green, no paid Grok, kill switch intact",
  ],
  VisualGeneratorAgent: [
    "[rail:CREATE_BASELINE] Mỗi CREATE = 1 video đầy đủ nội dung + chính xác khoa học + minh họa/visualize/animation sinh động, không giống bot",
    "[rail:CONTENT_VISUAL_FORCE] Viral Visual Atoms with resolveVisualAtomsMotif (brain/orbit/generic); assemble/cascade/orbit; readable chips",
    "[rail:gen132] VisualGeneratorAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:gen135] VisualGeneratorAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:gen139] VisualGeneratorAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:gen144] VisualGeneratorAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:gen145] VisualGeneratorAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:gen146] VisualGeneratorAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:model] VisualGeneratorAgent: keep tests green",
    "[rail:visual] Prefer liveAssets/Pixabay; enrich English stock queries",
    "[rail:visual] Avoid black/placeholder frames when stock fails — retry query",
    "[rail:gen154] VisualGeneratorAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:gen162] VisualGeneratorAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:gen169] VisualGeneratorAgent recursive harden — tests green, no paid Grok, kill switch intact",
  ],
  QAInspectorAgent: [
    "[rail:CREATE_BASELINE] Mỗi CREATE = 1 video đầy đủ nội dung + chính xác khoa học + minh họa/visualize/animation sinh động, không giống bot",
    "[rail:CONTENT_VISUAL_FORCE] Fail incomplete MP4, weak hooks, dry slides, missing atoms/3-beat, scientific High issues",
    "[rail:qa] Fail closed on duration mismatch and Vietnamese compound splits",
    "[rail:qa] Prefer free local layout_qa over paid vision unless explicitly armed",
    "[rail:gen145] QAInspectorAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:gen146] QAInspectorAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:gen148] QAInspectorAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:gen149] QAInspectorAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:gen150] QAInspectorAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:model] QAInspectorAgent: keep tests green",
    "[rail:gen154] QAInspectorAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:gen157] QAInspectorAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:gen162] QAInspectorAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:gen169] QAInspectorAgent recursive harden — tests green, no paid Grok, kill switch intact",
  ],
  VideoGeneratorAgent: [
    "[rail:CREATE_BASELINE] Mỗi CREATE = 1 video đầy đủ nội dung + chính xác khoa học + minh họa/visualize/animation sinh động, không giống bot",
    "[rail:CONTENT_VISUAL_FORCE] Deliver complete 9:16 MP4: viral_motion + atoms + readable chips; duck BGM; no placeholder frames",
    "[rail:gen132] VideoGeneratorAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:gen135] VideoGeneratorAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:gen139] VideoGeneratorAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:gen144] VideoGeneratorAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:subtitle] Never split Vietnamese compound words across subtitle cues",
    "[rail:audio] Re-TTS when spoken duration undershoots target beyond tolerance",
    "[rail:gen147] VideoGeneratorAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:gen148] VideoGeneratorAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:gen152] VideoGeneratorAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:gen154] VideoGeneratorAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:model] VideoGeneratorAgent: keep tests green",
    "[rail:gen169] VideoGeneratorAgent recursive harden — tests green, no paid Grok, kill switch intact",
  ],
  GrowthOptimizerAgent: [
    "[rail:CREATE_BASELINE] Mỗi CREATE = 1 video đầy đủ nội dung + chính xác khoa học + minh họa/visualize/animation sinh động, không giống bot",
    "[rail:CONTENT_VISUAL_FORCE] Title = curated ≤2s hook reflecting real content; never invent views/$",
    "[rail:gen109] GrowthOptimizerAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:gen110] GrowthOptimizerAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:gen113] GrowthOptimizerAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:gen115] GrowthOptimizerAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:gen135] GrowthOptimizerAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:gen144] GrowthOptimizerAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:gen145] GrowthOptimizerAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:gen146] GrowthOptimizerAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:gen147] GrowthOptimizerAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:model] GrowthOptimizerAgent: keep tests green",
    "[rail:growth] Title/hashtags must match contentFormat; keep STEM honesty",
    "[rail:growth] Funnel CTA only when product URL configured — never invent revenue",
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
