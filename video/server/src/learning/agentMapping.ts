/**
 * M25 — Map adaptive learning concerns onto the pipeline agent catalog (NO 13th).
 */
import { AGENT_CATALOG, expectedAgentCount } from "../agents/agentRegistry.js";

/** Stable mapping: learning concerns → existing agent class names. */
export const LEARNING_AGENT_MAP = {
  orchestrate: "ManagerAgent",
  productionKnowledge: "ManagerAgent",
  creativeLearning: "ScriptwriterAgent",
  productionLearning: "VideoGeneratorAgent",
  audienceLearning: "ResearchAgent",
  feedbackInterpretation: "QAInspectorAgent",
  learningEvaluation: "QAInspectorAgent",
  adaptiveOptimization: "ManagerAgent",
  learningMemory: "ManagerAgent",
  learningGovernance: "ManagerAgent",
  promptVersioning: "ManagerAgent",
  experiments: "TrendHunterAgent",
  strategyHook: "TrendHunterAgent",
  creativeHook: "StoryboardAgent",
  continuityHook: "StoryboardAgent",
  cinematicHook: "VideoGeneratorAgent",
  growthMetadataOnly: "GrowthOptimizerAgent",
  publish: "GrowthOptimizerAgent",
  visualEvidence: "VisualGeneratorAgent",
  voiceEvidence: "VideoGeneratorAgent",
} as const;

export function assertLearningNoThirteenthAgent(): void {
  if (
    AGENT_CATALOG.some((a) =>
      /adaptive.?learning|learning.?core|autonomous.?intel/i.test(a.className)
    )
  ) {
    throw new Error("Adaptive learning must not register a 13th BaseAgent");
  }
  const names = new Set(AGENT_CATALOG.map((a) => a.className));
  for (const cls of Object.values(LEARNING_AGENT_MAP)) {
    if (!names.has(cls)) {
      throw new Error(`Learning mapping references missing agent ${cls}`);
    }
  }
}

export function learningAgentMappingRecord(): Record<string, string> {
  return { ...LEARNING_AGENT_MAP };
}
