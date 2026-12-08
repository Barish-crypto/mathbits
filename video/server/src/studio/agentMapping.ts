/**
 * M26 — Map Autonomous Studio responsibility groups onto the pipeline agent catalog (NO 13th).
 */
import { AGENT_CATALOG, expectedAgentCount } from "../agents/agentRegistry.js";
import type { ResponsibilityGroup } from "./types.js";

/** Stable mapping: studio concerns → existing agent class names. */
export const STUDIO_AGENT_MAP = {
  orchestrate: "ManagerAgent",
  requestUnderstanding: "ManagerAgent",
  productionPlanning: "ManagerAgent",
  agentRegistry: "ManagerAgent",
  agentDispatcher: "ManagerAgent",
  communicationBus: "ManagerAgent",
  agentMemoryContext: "ManagerAgent",
  resultValidation: "QAInspectorAgent",
  conflictResolution: "QAInspectorAgent",
  productionCompletion: "ManagerAgent",
  agentReliability: "ManagerAgent",
  research: "ResearchAgent",
  researchTrends: "TrendHunterAgent",
  creativeScript: "ScriptwriterAgent",
  creativeStoryboard: "StoryboardAgent",
  continuity: "StoryboardAgent",
  renderingVisual: "VisualGeneratorAgent",
  renderingVideo: "VideoGeneratorAgent",
  renderingVoice: "VideoGeneratorAgent",
  learning: "ManagerAgent",
  qa: "QAInspectorAgent",
  recovery: "QAInspectorAgent",
  metadataOnly: "GrowthOptimizerAgent",
  publish: "GrowthOptimizerAgent",
} as const;

/** Responsibility group → primary owning agent. */
export const GROUP_OWNER_AGENT: Record<ResponsibilityGroup, string> = {
  orchestrate: "ManagerAgent",
  research: "ResearchAgent",
  creative: "ScriptwriterAgent",
  continuity: "StoryboardAgent",
  rendering: "VideoGeneratorAgent",
  learning: "ManagerAgent",
  qa_recovery: "QAInspectorAgent",
  metadata: "GrowthOptimizerAgent",
  publish: "GrowthOptimizerAgent",
};

export function assertStudioNoThirteenthAgent(): void {
  if (
    AGENT_CATALOG.some((a) =>
      /autonomous.?studio|master.?orchestrator|studio.?orchestrator/i.test(a.className)
    )
  ) {
    throw new Error("Autonomous Studio must not register a 13th BaseAgent");
  }
  const names = new Set(AGENT_CATALOG.map((a) => a.className));
  for (const cls of Object.values(STUDIO_AGENT_MAP)) {
    if (!names.has(cls)) {
      throw new Error(`Studio mapping references missing agent ${cls}`);
    }
  }
}

export function studioAgentMappingRecord(): Record<string, string> {
  return { ...STUDIO_AGENT_MAP };
}
