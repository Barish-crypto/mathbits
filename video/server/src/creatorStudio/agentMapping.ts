/**
 * M27 — Creator Studio maps onto existing 12 agents (NO 13th).
 * Aggregation / UI coordination only — reuse ManagerAgent ownership from M26.
 */
import { AGENT_CATALOG, expectedAgentCount } from "../agents/agentRegistry.js";

export const CREATOR_STUDIO_AGENT_MAP = {
  dashboard: "ManagerAgent",
  projectWorkspace: "ManagerAgent",
  campaignManager: "ManagerAgent",
  seriesManager: "ManagerAgent",
  storyboard: "StoryboardAgent",
  characterWorldLibrary: "CharacterDesignerAgent",
  videoReview: "QAInspectorAgent",
  productionControl: "ManagerAgent",
  research: "ResearchAgent",
  creative: "ScriptwriterAgent",
  continuity: "CharacterDesignerAgent",
  rendering: "VideoGeneratorAgent",
  learning: "ManagerAgent",
  qa: "QAInspectorAgent",
  recovery: "QAInspectorAgent",
  metadataOnly: "GrowthOptimizerAgent",
  publish: "PublisherAgent",
  distribution: "PublisherAgent",
} as const;

export function assertCreatorStudioNoThirteenthAgent(): void {
  const n = expectedAgentCount();
  if (n !== 12) {
    throw new Error(`Expected exactly 12 agents, found ${n}`);
  }
  if (
    AGENT_CATALOG.some((a) =>
      /creator.?studio|studio.?control.?center|production.?control.?center/i.test(a.className)
    )
  ) {
    throw new Error("Creator Studio must not register a 13th BaseAgent");
  }
  const names = new Set(AGENT_CATALOG.map((a) => a.className));
  for (const cls of Object.values(CREATOR_STUDIO_AGENT_MAP)) {
    if (!names.has(cls)) {
      throw new Error(`Creator Studio mapping references missing agent ${cls}`);
    }
  }
}

export function creatorStudioAgentMappingRecord(): Record<string, string> {
  return { ...CREATOR_STUDIO_AGENT_MAP };
}
