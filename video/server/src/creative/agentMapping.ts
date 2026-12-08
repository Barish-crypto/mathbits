/**
 * M21 — Map creative director concerns onto the pipeline agent catalog (NO 13th).
 */
import { AGENT_CATALOG, expectedAgentCount } from "../agents/agentRegistry.js";

/** Stable mapping: creative concerns → existing agent class names. */
export const CREATIVE_DIRECTOR_AGENT_MAP = {
  orchestrate: "ManagerAgent",
  brief: "TrendHunterAgent",
  researchBrief: "ResearchAgent",
  concept: "ManagerAgent",
  narrative: "ScriptwriterAgent",
  emotionalPacing: "ScriptwriterAgent",
  visualStory: "StoryboardAgent",
  styleBible: "StoryboardAgent",
  cinematography: "StoryboardAgent",
  audioDirection: "VideoGeneratorAgent",
  executeVisual: "VisualGeneratorAgent",
  executeCompose: "VideoGeneratorAgent",
  creativeFeedback: "QAInspectorAgent",
  reviewApprove: "ManagerAgent",
  metadataOnly: "GrowthOptimizerAgent",
  publish: "GrowthOptimizerAgent",
  adaptivePlan: "ManagerAgent",
} as const;

export function assertCreativeNoThirteenthAgent(): void {
  if (AGENT_CATALOG.some((a) => /creative.?director|cinematography_director/i.test(a.className))) {
    throw new Error("Creative Director must not register a 13th BaseAgent");
  }
  const names = new Set(AGENT_CATALOG.map((a) => a.className));
  for (const cls of Object.values(CREATIVE_DIRECTOR_AGENT_MAP)) {
    if (!names.has(cls)) {
      throw new Error(`Creative mapping references missing agent ${cls}`);
    }
  }
}

export function creativeAgentMappingRecord(): Record<string, string> {
  return { ...CREATIVE_DIRECTOR_AGENT_MAP };
}
