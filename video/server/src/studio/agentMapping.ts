/**
 * M26 — Map Autonomous Studio responsibility groups onto the existing 12 agents (NO 13th).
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
  continuity: "CharacterDesignerAgent",
  renderingVisual: "VisualGeneratorAgent",
  renderingVideo: "VideoGeneratorAgent",
  renderingVoice: "VoiceEditorAgent",
  learning: "ManagerAgent",
  qa: "QAInspectorAgent",
  recovery: "QAInspectorAgent",
  metadataOnly: "GrowthOptimizerAgent",
  publish: "PublisherAgent",
} as const;

/** Responsibility group → primary owning agent. */
export const GROUP_OWNER_AGENT: Record<ResponsibilityGroup, string> = {
  orchestrate: "ManagerAgent",
  research: "ResearchAgent",
  creative: "ScriptwriterAgent",
  continuity: "CharacterDesignerAgent",
  rendering: "VideoGeneratorAgent",
  learning: "ManagerAgent",
  qa_recovery: "QAInspectorAgent",
  metadata: "GrowthOptimizerAgent",
  publish: "PublisherAgent",
};

export function assertStudioNoThirteenthAgent(): void {
  const n = expectedAgentCount();
  if (n !== 12) {
    throw new Error(`Expected exactly 12 agents, found ${n}`);
  }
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
