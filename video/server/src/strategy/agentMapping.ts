/**
 * M22 — Map content/trend strategy concerns onto the pipeline agent catalog (NO 13th).
 */
import { AGENT_CATALOG, expectedAgentCount } from "../agents/agentRegistry.js";

/** Stable mapping: strategy concerns → existing agent class names. */
export const CONTENT_STRATEGY_AGENT_MAP = {
  orchestrate: "ManagerAgent",
  trendDiscovery: "TrendHunterAgent",
  audienceIntel: "ResearchAgent",
  competitorIntel: "ResearchAgent",
  trendScoring: "TrendHunterAgent",
  opportunity: "ManagerAgent",
  strategyPlan: "ManagerAgent",
  ideaGeneration: "ScriptwriterAgent",
  memory: "ManagerAgent",
  feedback: "QAInspectorAgent",
  growthMetadataOnly: "GrowthOptimizerAgent",
  publish: "GrowthOptimizerAgent",
  creativeBriefHandoff: "TrendHunterAgent",
  researchDepth: "ResearchAgent",
  visualIntent: "StoryboardAgent",
  brandTone: "StoryboardAgent",
  executeVisual: "VisualGeneratorAgent",
  executeCompose: "VideoGeneratorAgent",
  voice: "VideoGeneratorAgent",
} as const;

export function assertStrategyNoThirteenthAgent(): void {
  if (
    AGENT_CATALOG.some((a) =>
      /content.?intelligence.?core|trend.?strateg|strategy.?director/i.test(a.className)
    )
  ) {
    throw new Error("Content strategy must not register a 13th BaseAgent");
  }
  const names = new Set(AGENT_CATALOG.map((a) => a.className));
  for (const cls of Object.values(CONTENT_STRATEGY_AGENT_MAP)) {
    if (!names.has(cls)) {
      throw new Error(`Strategy mapping references missing agent ${cls}`);
    }
  }
}

export function strategyAgentMappingRecord(): Record<string, string> {
  return { ...CONTENT_STRATEGY_AGENT_MAP };
}
