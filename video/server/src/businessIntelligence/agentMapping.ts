/**
 * M29 — Business Intelligence maps onto existing 12 agents (NO 13th).
 */
import { AGENT_CATALOG, expectedAgentCount } from "../agents/agentRegistry.js";

export const BI_AGENT_MAP = {
  dataLayer: "ManagerAgent",
  videoPerformance: "GrowthOptimizerAgent",
  contentStrategy: "TrendHunterAgent",
  campaign: "ManagerAgent",
  series: "ManagerAgent",
  productionEfficiency: "QAInspectorAgent",
  revenue: "GrowthOptimizerAgent",
  creativeExperiment: "ScriptwriterAgent",
  advisor: "ManagerAgent",
  m25Feedback: "GrowthOptimizerAgent",
  studioWorkspace: "ManagerAgent",
  distributionReuse: "PublisherAgent",
} as const;

export function assertBiNoThirteenthAgent(): void {
  const n = expectedAgentCount();
  if (n !== 12) {
    throw new Error(`Expected exactly 12 agents, found ${n}`);
  }
  if (
    AGENT_CATALOG.some((a) =>
      /business.?intelligence|revenue.?optim|bi.?advisor|monetization.?agent/i.test(a.className)
    )
  ) {
    throw new Error("Business Intelligence must not register a 13th BaseAgent");
  }
  const names = new Set(AGENT_CATALOG.map((a) => a.className));
  for (const cls of Object.values(BI_AGENT_MAP)) {
    if (!names.has(cls)) {
      throw new Error(`BI mapping references missing agent ${cls}`);
    }
  }
}

export function biAgentMappingRecord(): Record<string, string> {
  return { ...BI_AGENT_MAP };
}
