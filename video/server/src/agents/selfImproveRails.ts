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
export const RECURSIVE_INTELLIGENCE_GENERATION = 136;

/** Per-agent sticky rails (fix hints promoted from lessons / synthesis). */
export const AGENT_SELF_IMPROVE_RAILS: Record<string, string[]> = {
  ManagerAgent: [
    "[rail:CREATE_BASELINE] Mỗi CREATE = 1 video đầy đủ nội dung + chính xác khoa học + minh họa/visualize/animation sinh động, không giống bot",
    "[rail:CONTENT_VISUAL_FORCE] Plan complete CREATE→MP4: 3-beat (~18s), hook ≤2s, vivid Scene-1 atoms; refuse unpaid Grok",
    "[rail:gen120] ManagerAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:gen121] ManagerAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:gen123] ManagerAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:orchestration] Prefer topological CREATE plan; refuse unpaid Grok side-paths",
    "[rail:orchestration] Rank agent_suite reliability above revenue when recursion is armed",
    "[rail:gen127] ManagerAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:model] ManagerAgent: keep tests green",
    "[rail:gen130] ManagerAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:gen131] ManagerAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:gen133] ManagerAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:gen134] ManagerAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:gen136] ManagerAgent recursive harden — tests green, no paid Grok, kill switch intact",
  ],
  TrendHunterAgent: [
    "[rail:CREATE_BASELINE] Mỗi CREATE = 1 video đầy đủ nội dung + chính xác khoa học + minh họa/visualize/animation sinh động, không giống bot",
    "[rail:CONTENT_VISUAL_FORCE] Rank myth/quiz/number with ≤2s conflict hook; reject tip-list / bot-generic angles",
    "[rail:gen121] TrendHunterAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:gen123] TrendHunterAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:gen124] TrendHunterAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:gen125] TrendHunterAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:gen127] TrendHunterAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:gen128] TrendHunterAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:gen129] TrendHunterAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:gen130] TrendHunterAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:gen131] TrendHunterAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:trend] Prefer STEM viral formats myth/quiz/number with hook ≤2s",
    "[rail:trend] Reject non-educational clickbait that cannot cite a mechanism",
    "[rail:gen136] TrendHunterAgent recursive harden — tests green, no paid Grok, kill switch intact",
  ],
  ResearchAgent: [
    "[rail:CREATE_BASELINE] Mỗi CREATE = 1 video đầy đủ nội dung + chính xác khoa học + minh họa/visualize/animation sinh động, không giống bot",
    "[rail:CONTENT_VISUAL_FORCE] Ground every on-screen claim with SI/units — accuracy → hoàn hảo; never invent numbers",
    "[rail:gen120] ResearchAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:research] Every claim needs a quantitative or SI-backed mechanism",
    "[rail:research] Prefer primary STEM sources; flag speculation explicitly",
    "[rail:gen124] ResearchAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:gen125] ResearchAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:gen127] ResearchAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:gen129] ResearchAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:gen130] ResearchAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:gen131] ResearchAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:gen133] ResearchAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:gen134] ResearchAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:gen136] ResearchAgent recursive harden — tests green, no paid Grok, kill switch intact",
  ],
  ScriptwriterAgent: [
    "[rail:CREATE_BASELINE] Mỗi CREATE = 1 video đầy đủ nội dung + chính xác khoa học + minh họa/visualize/animation sinh động, không giống bot",
    "[rail:CONTENT_VISUAL_FORCE] Hook ≤2s + full story spine (mechanism→payoff); no generic tips; ≈ not ASCII '~'",
    "[rail:content] Tighten hook/body via Content Intelligence + Research claims",
    "[rail:duration] Increase spoken word budget (×3.4 wps) and keep durationTargetSec end-to-end",
    "[rail:content] Hook ≤2s; no generic tip lists for curated viral STEM",
    "[rail:vi] Never use ASCII '~' before numbers — use ≈ or 'khoảng'",
    "[rail:gen127] ScriptwriterAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:gen128] ScriptwriterAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:gen129] ScriptwriterAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:gen130] ScriptwriterAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:gen131] ScriptwriterAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:gen133] ScriptwriterAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:duration] Keep spoken word budget ≥ durationTargetSec × SPOKEN_WORDS_PER_SEC end-to-end",
    "[rail:duration] Increase spoken word budget (~2.45 wps, durationIntegrity.SPOKEN_WORDS_PER_SEC; min 40 words) and keep durationTargetSec end-to-end",
  ],
  StoryboardAgent: [
    "[rail:CREATE_BASELINE] Mỗi CREATE = 1 video đầy đủ nội dung + chính xác khoa học + minh họa/visualize/animation sinh động, không giống bot",
    "[rail:storyboard] Align scene beats to hook/body/CTA; keep on-screen labels Vietnamese",
    "[rail:gen105] StoryboardAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:storyboard] Budget scene durations so spoken track is not truncated",
    "[rail:gen107] StoryboardAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:model] StoryboardAgent: keep tests green",
    "[rail:gen110] StoryboardAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:CONTENT_VISUAL_FORCE] S1 topic-semantic atoms (brain/orbit motifs — not abstract plasma); S2 mechanism; S3 payoff — VI labels",
    "[rail:gen117] StoryboardAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:gen119] StoryboardAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:gen122] StoryboardAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:gen126] StoryboardAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:gen132] StoryboardAgent recursive harden — tests green, no paid Grok, kill switch intact",
  ],
  VisualGeneratorAgent: [
    "[rail:CREATE_BASELINE] Mỗi CREATE = 1 video đầy đủ nội dung + chính xác khoa học + minh họa/visualize/animation sinh động, không giống bot",
    "[rail:gen99] VisualGeneratorAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:gen103] VisualGeneratorAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:gen106] VisualGeneratorAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:visual] Prefer liveAssets/Pixabay; enrich English stock queries",
    "[rail:visual] Avoid black/placeholder frames when stock fails — retry query",
    "[rail:CONTENT_VISUAL_FORCE] Viral Visual Atoms with resolveVisualAtomsMotif (brain/orbit/generic); assemble/cascade/orbit; readable chips",
    "[rail:gen117] VisualGeneratorAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:gen119] VisualGeneratorAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:model] VisualGeneratorAgent: prefer topic-semantic atoms over plasma",
    "[rail:gen126] VisualGeneratorAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:gen132] VisualGeneratorAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:gen135] VisualGeneratorAgent recursive harden — tests green, no paid Grok, kill switch intact",
  ],
  QAInspectorAgent: [
    "[rail:CREATE_BASELINE] Mỗi CREATE = 1 video đầy đủ nội dung + chính xác khoa học + minh họa/visualize/animation sinh động, không giống bot",
    "[rail:CONTENT_VISUAL_FORCE] Fail incomplete MP4, weak hooks, dry slides, missing atoms/3-beat, scientific High issues",
    "[rail:qa] Prefer free local layout_qa over paid vision unless explicitly armed",
    "[rail:gen106] QAInspectorAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:model] QAInspectorAgent: keep tests green",
    "[rail:gen111] QAInspectorAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:gen113] QAInspectorAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:gen115] QAInspectorAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:gen117] QAInspectorAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:gen122] QAInspectorAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:gen126] QAInspectorAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:gen128] QAInspectorAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:gen132] QAInspectorAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:other] Review pipeline gates and agent inputs",
  ],
  VideoGeneratorAgent: [
    "[rail:CREATE_BASELINE] Mỗi CREATE = 1 video đầy đủ nội dung + chính xác khoa học + minh họa/visualize/animation sinh động, không giống bot",
    "[rail:CONTENT_VISUAL_FORCE] Deliver complete 9:16 MP4: viral_motion + atoms + readable chips; duck BGM; no placeholder frames",
    "[rail:gen104] VideoGeneratorAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:subtitle] Never split Vietnamese compound words across subtitle cues",
    "[rail:audio] Re-TTS when spoken duration undershoots target beyond tolerance",
    "[rail:gen111] VideoGeneratorAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:gen113] VideoGeneratorAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:gen115] VideoGeneratorAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:gen117] VideoGeneratorAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:gen122] VideoGeneratorAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:gen126] VideoGeneratorAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:gen128] VideoGeneratorAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:gen132] VideoGeneratorAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:gen135] VideoGeneratorAgent recursive harden — tests green, no paid Grok, kill switch intact",
  ],
  GrowthOptimizerAgent: [
    "[rail:CREATE_BASELINE] Mỗi CREATE = 1 video đầy đủ nội dung + chính xác khoa học + minh họa/visualize/animation sinh động, không giống bot",
    "[rail:CONTENT_VISUAL_FORCE] Title = curated ≤2s hook reflecting real content; never invent views/$",
    "[rail:gen88] GrowthOptimizerAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:gen91] GrowthOptimizerAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:gen93] GrowthOptimizerAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:model] GrowthOptimizerAgent: keep tests green",
    "[rail:growth] Title/hashtags must match contentFormat; keep STEM honesty",
    "[rail:growth] Funnel CTA only when product URL configured — never invent revenue",
    "[rail:gen104] GrowthOptimizerAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:gen109] GrowthOptimizerAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:gen110] GrowthOptimizerAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:gen113] GrowthOptimizerAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:gen115] GrowthOptimizerAgent recursive harden — tests green, no paid Grok, kill switch intact",
    "[rail:gen135] GrowthOptimizerAgent recursive harden — tests green, no paid Grok, kill switch intact",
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
