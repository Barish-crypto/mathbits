/**
 * CONTENT_VISUAL_FORCE — durable mandate (user: ép content + visual vào HẾT agent).
 *
 * Lives outside `selfImproveRails.ts` so Singularity recursive rewrites cannot
 * strip the force contract. agentIntegration + singularityEngine + recursive
 * SYNTHETIC all import from here.
 *
 * Local / free — never invent science; never arm paid Grok.
 *
 * CREATE_BASELINE (user bar): mỗi CREATE phải ra video đầy đủ nội dung, chính xác
 * khoa học, minh họa/visualize/animation trực quan sinh động — không giống bot.
 */

/** Canonical CREATE suite — duplicated here so force module stays independent of rails rewrites. */
export const FORCE_SUITE_AGENT_ORDER = [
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

export type ForceSuiteAgentName = (typeof FORCE_SUITE_AGENT_ORDER)[number];

/** Marker scanned by Singularity evidence + suite audits. */
export const CONTENT_VISUAL_FORCE_MARKER = "CONTENT_VISUAL_FORCE";

/** CREATE product baseline — every job must clear this bar (not optional polish). */
export const CREATE_BASELINE_MARKER = "CREATE_BASELINE";

export const CREATE_BASELINE_BAR =
  "Mỗi CREATE = 1 video đầy đủ nội dung + chính xác khoa học + minh họa/visualize/animation sinh động, không giống bot";

/** Shared baseline rail prepended to every agent. */
export const CREATE_BASELINE_RAIL = `[rail:${CREATE_BASELINE_MARKER}] ${CREATE_BASELINE_BAR}`;

/** Per-agent sticky force rails (hook ≤2s + Viral Visual Atoms / concept_map + baseline). */
export const CONTENT_VISUAL_FORCE_RAILS: Record<ForceSuiteAgentName, string[]> = {
  ManagerAgent: [
    CREATE_BASELINE_RAIL,
    `[rail:${CONTENT_VISUAL_FORCE_MARKER}] Plan complete CREATE→MP4: 90s ~15 cảnh ngắn, hook ≤2s, vivid Scene-1 atoms; refuse unpaid Grok`,
  ],
  TrendHunterAgent: [
    CREATE_BASELINE_RAIL,
    `[rail:${CONTENT_VISUAL_FORCE_MARKER}] Rank myth/quiz/number with ≤2s conflict hook; reject tip-list / bot-generic angles`,
  ],
  ResearchAgent: [
    CREATE_BASELINE_RAIL,
    `[rail:${CONTENT_VISUAL_FORCE_MARKER}] Ground every on-screen claim with SI/units — accuracy → hoàn hảo; never invent numbers`,
  ],
  ScriptwriterAgent: [
    CREATE_BASELINE_RAIL,
    `[rail:${CONTENT_VISUAL_FORCE_MARKER}] Hook ≤2s + full story spine (mechanism→payoff); no generic tips; ≈ not ASCII '~'`,
  ],
  StoryboardAgent: [
    CREATE_BASELINE_RAIL,
    `[rail:${CONTENT_VISUAL_FORCE_MARKER}] S1 topic-semantic atoms (brain/orbit motifs — not abstract plasma); S2 mechanism; S3 payoff — VI labels`,
  ],
  VisualGeneratorAgent: [
    CREATE_BASELINE_RAIL,
    `[rail:${CONTENT_VISUAL_FORCE_MARKER}] Viral Visual Atoms with resolveVisualAtomsMotif (brain/orbit/generic); assemble/cascade/orbit; readable chips`,
  ],
  QAInspectorAgent: [
    CREATE_BASELINE_RAIL,
    `[rail:${CONTENT_VISUAL_FORCE_MARKER}] Fail incomplete MP4, weak hooks, dry slides, missing atoms/3-beat, scientific High issues`,
  ],
  VideoGeneratorAgent: [
    CREATE_BASELINE_RAIL,
    `[rail:${CONTENT_VISUAL_FORCE_MARKER}] Deliver complete 9:16 MP4: viral_motion + atoms + readable chips; duck BGM; no placeholder frames`,
  ],
  GrowthOptimizerAgent: [
    CREATE_BASELINE_RAIL,
    `[rail:${CONTENT_VISUAL_FORCE_MARKER}] Title = curated ≤2s hook reflecting real content; never invent views/$`,
  ],
};

export function contentVisualForceRails(agentClassName: string): string[] {
  const forced = CONTENT_VISUAL_FORCE_RAILS[agentClassName as ForceSuiteAgentName];
  return forced ? [...forced] : [];
}

/** Merge force rails into sticky list (force first, dedupe by exact string). */
export function mergeContentVisualForceRails(
  agentClassName: string,
  sticky: string[],
  limit = 12
): string[] {
  const forced = contentVisualForceRails(agentClassName);
  return [...new Set([...forced, ...sticky])].slice(0, limit);
}

/** True when every CREATE agent has a CONTENT_VISUAL_FORCE rail in the map (or durable map). */
export function suiteHasContentVisualForce(
  rails?: Record<string, string[]>
): boolean {
  if (!rails) {
    return FORCE_SUITE_AGENT_ORDER.every(
      (a) => (CONTENT_VISUAL_FORCE_RAILS[a] || []).length > 0
    );
  }
  return FORCE_SUITE_AGENT_ORDER.every((agent) =>
    (rails[agent] || []).some((r) => r.includes(CONTENT_VISUAL_FORCE_MARKER))
  );
}

/** Flat list used by Singularity SYNTHETIC promotion + evidence audits. */
export function allContentVisualForceRails(): string[] {
  return FORCE_SUITE_AGENT_ORDER.flatMap((a) => CONTENT_VISUAL_FORCE_RAILS[a]);
}
