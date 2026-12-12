/**
 * CONTENT_VISUAL_FORCE — durable mandate (user: ép content + visual vào HẾT agent).
 *
 * Lives outside `selfImproveRails.ts` so Singularity recursive rewrites cannot
 * strip the force contract. agentIntegration + singularityEngine + recursive
 * SYNTHETIC all import from here.
 *
 * Local / free — never invent science; never arm paid Grok.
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

/** Per-agent sticky force rails (hook ≤2s + Viral Visual Atoms / concept_map). */
export const CONTENT_VISUAL_FORCE_RAILS: Record<ForceSuiteAgentName, string[]> = {
  ManagerAgent: [
    `[rail:${CONTENT_VISUAL_FORCE_MARKER}] Plan 3-beat viral (~18s): hook ≤2s + Viral Visual Atoms Scene-1; refuse unpaid Grok`,
  ],
  TrendHunterAgent: [
    `[rail:${CONTENT_VISUAL_FORCE_MARKER}] Rank myth/quiz/number angles with ≤2s conflict hook; reject tip-list clickbait`,
  ],
  ResearchAgent: [
    `[rail:${CONTENT_VISUAL_FORCE_MARKER}] Ground hook claims with SI/units — never invent numbers for shock value`,
  ],
  ScriptwriterAgent: [
    `[rail:${CONTENT_VISUAL_FORCE_MARKER}] Hook ≤2s (6–10 words); clear concept cards; no generic tips; ≈ not ASCII '~'`,
  ],
  StoryboardAgent: [
    `[rail:${CONTENT_VISUAL_FORCE_MARKER}] S1 concept_map + Visual Atoms energy; S2 mechanism; S3 payoff — VI labels`,
  ],
  VisualGeneratorAgent: [
    `[rail:${CONTENT_VISUAL_FORCE_MARKER}] Prefer Viral Visual Atoms assemble/cascade/orbit on concept_map Scene-1; high contrast chips`,
  ],
  QAInspectorAgent: [
    `[rail:${CONTENT_VISUAL_FORCE_MARKER}] Fail weak hooks (>2s / tip-list) and missing viral 3-beat / atoms when format is myth|quiz|number`,
  ],
  VideoGeneratorAgent: [
    `[rail:${CONTENT_VISUAL_FORCE_MARKER}] Compose viral_motion + Visual Atoms for concept_map Scene-1; duck BGM; keep 9:16 punch`,
  ],
  GrowthOptimizerAgent: [
    `[rail:${CONTENT_VISUAL_FORCE_MARKER}] Title = curated ≤2s hook; hashtags match contentFormat; never invent views/$`,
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
