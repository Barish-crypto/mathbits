/**
 * M28 — Distribution maps onto existing 12 agents (NO 13th).
 */
import { AGENT_CATALOG, expectedAgentCount } from "../agents/agentRegistry.js";

export const DISTRIBUTION_AGENT_MAP = {
  registry: "ManagerAgent",
  adaptation: "VideoGeneratorAgent",
  metadata: "GrowthOptimizerAgent",
  variants: "ManagerAgent",
  calendar: "ManagerAgent",
  approval: "ManagerAgent",
  publish: "PublisherAgent",
  analytics: "GrowthOptimizerAgent",
  qa: "QAInspectorAgent",
  creative: "ScriptwriterAgent",
  strategy: "TrendHunterAgent",
  cinematic: "VideoGeneratorAgent",
} as const;

export function assertDistributionNoThirteenthAgent(): void {
  const n = expectedAgentCount();
  if (n !== 12) {
    throw new Error(`Expected exactly 12 agents, found ${n}`);
  }
  if (
    AGENT_CATALOG.some((a) =>
      /distribution|multi.?platform|content.?adaptation|platform.?registry/i.test(a.className)
    )
  ) {
    throw new Error("Distribution must not register a 13th BaseAgent");
  }
  const names = new Set(AGENT_CATALOG.map((a) => a.className));
  for (const cls of Object.values(DISTRIBUTION_AGENT_MAP)) {
    if (!names.has(cls)) {
      throw new Error(`Distribution mapping references missing agent ${cls}`);
    }
  }
}

export function distributionAgentMappingRecord(): Record<string, string> {
  return { ...DISTRIBUTION_AGENT_MAP };
}
