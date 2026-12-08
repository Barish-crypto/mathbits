/**
 * M23 — Map continuity concerns onto the pipeline agent catalog (NO 13th).
 */
import { AGENT_CATALOG, expectedAgentCount } from "../agents/agentRegistry.js";

/** Stable mapping: continuity concerns → existing agent class names. */
export const CONTINUITY_AGENT_MAP = {
  orchestrate: "ManagerAgent",
  characterIdentity: "StoryboardAgent",
  characterAppearance: "StoryboardAgent",
  characterBible: "StoryboardAgent",
  worldIdentity: "StoryboardAgent",
  locationContinuity: "StoryboardAgent",
  propAndAsset: "VisualGeneratorAgent",
  relationshipGraph: "ScriptwriterAgent",
  worldState: "ManagerAgent",
  referencePipeline: "VisualGeneratorAgent",
  validation: "QAInspectorAgent",
  correction: "QAInspectorAgent",
  vpSceneBind: "VideoGeneratorAgent",
  voiceLock: "VideoGeneratorAgent",
  growthMetadataOnly: "GrowthOptimizerAgent",
  publish: "GrowthOptimizerAgent",
  researchUpstream: "ResearchAgent",
  trendUpstream: "TrendHunterAgent",
} as const;

export function assertContinuityNoThirteenthAgent(): void {
  if (
    AGENT_CATALOG.some((a) =>
      /continuity.?core|continuity.?director|character.?bible.?agent/i.test(a.className)
    )
  ) {
    throw new Error("Continuity must not register a 13th BaseAgent");
  }
  const names = new Set(AGENT_CATALOG.map((a) => a.className));
  for (const cls of Object.values(CONTINUITY_AGENT_MAP)) {
    if (!names.has(cls)) {
      throw new Error(`Continuity mapping references missing agent ${cls}`);
    }
  }
}

export function continuityAgentMappingRecord(): Record<string, string> {
  return { ...CONTINUITY_AGENT_MAP };
}
