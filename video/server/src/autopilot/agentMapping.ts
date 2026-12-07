/**
 * M30 — Creative Autopilot maps onto existing 12 agents (NO 13th).
 */
import { AGENT_CATALOG, expectedAgentCount } from "../agents/agentRegistry.js";

export const AUTOPILOT_AGENT_MAP = {
  permissionGovernor: "ManagerAgent",
  creativeDirector: "ScriptwriterAgent",
  productionPlanner: "ManagerAgent",
  continuousLoop: "ManagerAgent",
  qualityGovernor: "QAInspectorAgent",
  diversityGovernor: "TrendHunterAgent",
  promptIntelligence: "ScriptwriterAgent",
  m18Recovery: "QAInspectorAgent",
  m28DistributionGovernance: "PublisherAgent",
  m29Feedback: "GrowthOptimizerAgent",
  learningBridge: "ManagerAgent",
  studioReuse: "ManagerAgent",
} as const;

export function assertAutopilotNoThirteenthAgent(): void {
  const n = expectedAgentCount();
  if (n !== 12) {
    throw new Error(`Expected exactly 12 agents, found ${n}`);
  }
  if (
    AGENT_CATALOG.some((a) =>
      /autopilot|creative.?factory|self.?improving.?factory|autonomous.?creative.?director.?agent/i.test(
        a.className
      )
    )
  ) {
    throw new Error("Creative Autopilot must not register a 13th BaseAgent");
  }
  const names = new Set(AGENT_CATALOG.map((a) => a.className));
  for (const cls of Object.values(AUTOPILOT_AGENT_MAP)) {
    if (!names.has(cls)) {
      throw new Error(`Autopilot mapping references missing agent ${cls}`);
    }
  }
}

export function autopilotAgentMappingRecord(): Record<string, string> {
  return { ...AUTOPILOT_AGENT_MAP };
}
