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
export const RECURSIVE_INTELLIGENCE_GENERATION = 218;

/** Per-agent sticky rails (fix hints promoted from lessons / synthesis). */
export const AGENT_SELF_IMPROVE_RAILS: Record<string, string[]> = {
  ManagerAgent: [
    "[rail:CREATE_BASELINE] Mỗi CREATE = 1 video đầy đủ nội dung + chính xác khoa học + minh họa/visualize/animation sinh động, không giống bot",
    "[rail:CONTENT_VISUAL_FORCE] Plan complete CREATE→MP4: 3-beat (~18s), hook ≤2s, vivid Scene-1 atoms; refuse unpaid Grok",
    "[rail:gen203] ManagerAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:gen204] ManagerAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:gen206] ManagerAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:orchestration] Prefer topological CREATE plan; refuse unpaid Grok side-paths",
    "[rail:orchestration] Rank agent_suite reliability above revenue when recursion is armed",
    "[rail:gen210] ManagerAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:gen211] ManagerAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:gen212] ManagerAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:gen214] ManagerAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:gen215] ManagerAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:gen216] ManagerAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:gen218] ManagerAgent recursive harden — tests green, no paid Grok, kill switch intact",
  ],
  TrendHunterAgent: [
    "[rail:CREATE_BASELINE] Mỗi CREATE = 1 video đầy đủ nội dung + chính xác khoa học + minh họa/visualize/animation sinh động, không giống bot",
    "[rail:CONTENT_VISUAL_FORCE] Rank myth/quiz/number with ≤2s conflict hook; reject tip-list / bot-generic angles",
    "[rail:gen203] TrendHunterAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:gen204] TrendHunterAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:gen206] TrendHunterAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:gen207] TrendHunterAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:gen208] TrendHunterAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:gen210] TrendHunterAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:gen211] TrendHunterAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:gen212] TrendHunterAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:gen214] TrendHunterAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:trend] Prefer STEM viral formats myth/quiz/number with hook ≤2s",
    "[rail:trend] Reject non-educational clickbait that cannot cite a mechanism",
    "[rail:gen218] TrendHunterAgent recursive harden — tests green, no paid Grok, kill switch intact",
  ],
  ResearchAgent: [
    "[rail:CREATE_BASELINE] Mỗi CREATE = 1 video đầy đủ nội dung + chính xác khoa học + minh họa/visualize/animation sinh động, không giống bot",
    "[rail:CONTENT_VISUAL_FORCE] Ground every on-screen claim with SI/units — accuracy → hoàn hảo; never invent numbers",
    "[rail:gen203] ResearchAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:research] Every claim needs a quantitative or SI-backed mechanism",
    "[rail:gen206] ResearchAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:gen207] ResearchAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:research] Prefer primary STEM sources; flag speculation explicitly",
    "[rail:gen210] ResearchAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:gen211] ResearchAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:gen212] ResearchAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:gen214] ResearchAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:gen215] ResearchAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:gen216] ResearchAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:gen218] ResearchAgent recursive harden — tests green, no paid Grok, kill switch intact",
  ],
  ScriptwriterAgent: [
    "[rail:CREATE_BASELINE] Mỗi CREATE = 1 video đầy đủ nội dung + chính xác khoa học + minh họa/visualize/animation sinh động, không giống bot",
    "[rail:CONTENT_VISUAL_FORCE] Hook ≤2s + full story spine (mechanism→payoff); no generic tips; ≈ not ASCII '~'",
    "[rail:content] Hook ≤2s; no generic tip lists for curated viral STEM",
    "[rail:vi] Never use ASCII '~' before numbers — use ≈ or 'khoảng'",
    "[rail:gen206] ScriptwriterAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:gen207] ScriptwriterAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:gen208] ScriptwriterAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:model] ScriptwriterAgent: keep tests green",
    "[rail:duration] Increase spoken word budget (~2.45 wps, durationIntegrity.SPOKEN_WORDS_PER_SEC; min 40 words) and keep durationTargetSec end-to-end",
    "[rail:duration] Increase spoken word budget (~3.0 wps) and keep durationTargetSec end-to-end",
    "[rail:duration] Keep spoken word budget ≥ durationTargetSec × SPOKEN_WORDS_PER_SEC end-to-end",
    "[rail:gen215] ScriptwriterAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:content] Tighten hook/body via Content Intelligence + Research claims",
    "[rail:gen218] ScriptwriterAgent recursive harden — tests green, no paid Grok, kill switch intact",
  ],
  StoryboardAgent: [
    "[rail:CREATE_BASELINE] Mỗi CREATE = 1 video đầy đủ nội dung + chính xác khoa học + minh họa/visualize/animation sinh động, không giống bot",
    "[rail:CONTENT_VISUAL_FORCE] S1 topic-semantic atoms (brain/orbit motifs — not abstract plasma); S2 mechanism; S3 payoff — VI labels",
    "[rail:gen174] StoryboardAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:gen178] StoryboardAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:storyboard] Align scene beats to hook/body/CTA; keep on-screen labels Vietnamese",
    "[rail:gen187] StoryboardAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:storyboard] Budget scene durations so spoken track is not truncated",
    "[rail:model] VisualGeneratorAgent: Prefer liveAssets/Pixabay; enrich English stock queries",
    "[rail:gen197] StoryboardAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:gen201] StoryboardAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:gen205] StoryboardAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:gen209] StoryboardAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:gen213] StoryboardAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:gen217] StoryboardAgent recursive harden — tests green, no paid Grok, kill switch intact",
  ],
  VisualGeneratorAgent: [
    "[rail:CREATE_BASELINE] Mỗi CREATE = 1 video đầy đủ nội dung + chính xác khoa học + minh họa/visualize/animation sinh động, không giống bot",
    "[rail:CONTENT_VISUAL_FORCE] Viral Visual Atoms with resolveVisualAtomsMotif (brain/orbit/generic); assemble/cascade/orbit; readable chips",
    "[rail:gen162] VisualGeneratorAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:gen169] VisualGeneratorAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:gen174] VisualGeneratorAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:gen178] VisualGeneratorAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:gen180] VisualGeneratorAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:gen191] VisualGeneratorAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:gen197] VisualGeneratorAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:gen201] VisualGeneratorAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:gen205] VisualGeneratorAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:model] VisualGeneratorAgent: keep tests green",
    "[rail:visual] Prefer liveAssets/Pixabay; enrich English stock queries",
    "[rail:visual] Avoid black/placeholder frames when stock fails — retry query",
  ],
  QAInspectorAgent: [
    "[rail:CREATE_BASELINE] Mỗi CREATE = 1 video đầy đủ nội dung + chính xác khoa học + minh họa/visualize/animation sinh động, không giống bot",
    "[rail:CONTENT_VISUAL_FORCE] Fail incomplete MP4, weak hooks, dry slides, missing atoms/3-beat, scientific High issues",
    "[rail:qa] Fail closed on duration mismatch and Vietnamese compound splits",
    "[rail:qa] Prefer free local layout_qa over paid vision unless explicitly armed",
    "[rail:gen183] QAInspectorAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:gen185] QAInspectorAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:gen187] QAInspectorAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:gen191] QAInspectorAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:gen197] QAInspectorAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:gen201] QAInspectorAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:gen205] QAInspectorAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:gen209] QAInspectorAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:gen213] QAInspectorAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:gen217] QAInspectorAgent recursive harden — tests green, no paid Grok, kill switch intact",
  ],
  VideoGeneratorAgent: [
    "[rail:CREATE_BASELINE] Mỗi CREATE = 1 video đầy đủ nội dung + chính xác khoa học + minh họa/visualize/animation sinh động, không giống bot",
    "[rail:CONTENT_VISUAL_FORCE] Deliver complete 9:16 MP4: viral_motion + atoms + readable chips; duck BGM; no placeholder frames",
    "[rail:model] VideoGeneratorAgent: keep tests green",
    "[rail:gen169] VideoGeneratorAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:gen174] VideoGeneratorAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:gen183] VideoGeneratorAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:gen185] VideoGeneratorAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:gen191] VideoGeneratorAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:gen197] VideoGeneratorAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:subtitle] Never split Vietnamese compound words across subtitle cues",
    "[rail:audio] Re-TTS when spoken duration undershoots target beyond tolerance",
    "[rail:gen209] VideoGeneratorAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:gen213] VideoGeneratorAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:gen217] VideoGeneratorAgent recursive harden — tests green, no paid Grok, kill switch intact",
  ],
  GrowthOptimizerAgent: [
    "[rail:CREATE_BASELINE] Mỗi CREATE = 1 video đầy đủ nội dung + chính xác khoa học + minh họa/visualize/animation sinh động, không giống bot",
    "[rail:CONTENT_VISUAL_FORCE] Title = curated ≤2s hook reflecting real content; never invent views/$",
    "[rail:gen115] GrowthOptimizerAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:gen135] GrowthOptimizerAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:gen144] GrowthOptimizerAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:gen145] GrowthOptimizerAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:gen146] GrowthOptimizerAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:gen147] GrowthOptimizerAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:model] GrowthOptimizerAgent: keep tests green",
    "[rail:growth] Title/hashtags must match contentFormat; keep STEM honesty",
    "[rail:growth] Funnel CTA only when product URL configured — never invent revenue",
    "[rail:gen174] GrowthOptimizerAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:gen185] GrowthOptimizerAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:gen193] GrowthOptimizerAgent recursive harden — tests green, no paid Grok, kill switch intact",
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
