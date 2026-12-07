/**
 * M24 — Map cinematic concerns onto the existing 12 agents (NO 13th).
 */
import { AGENT_CATALOG, expectedAgentCount } from "../agents/agentRegistry.js";

/** Stable mapping: cinematic concerns → existing agent class names. */
export const CINEMATIC_AGENT_MAP = {
  orchestrate: "ManagerAgent",
  renderStrategy: "ManagerAgent",
  camera: "StoryboardAgent",
  lighting: "StoryboardAgent",
  motion: "StoryboardAgent",
  compositing: "VideoGeneratorAgent",
  effects: "VideoGeneratorAgent",
  color: "VisualGeneratorAgent",
  optimization: "ManagerAgent",
  quality: "QAInspectorAgent",
  plates: "VisualGeneratorAgent",
  encode: "VideoGeneratorAgent",
  voiceMux: "VoiceEditorAgent",
  characterSeed: "CharacterDesignerAgent",
  growthMetadataOnly: "GrowthOptimizerAgent",
  publish: "PublisherAgent",
  researchUpstream: "ResearchAgent",
  trendUpstream: "TrendHunterAgent",
  scriptBeats: "ScriptwriterAgent",
} as const;

export function assertCinematicNoThirteenthAgent(): void {
  const n = expectedAgentCount();
  if (n !== 12) {
    throw new Error(`Expected exactly 12 agents, found ${n}`);
  }
  if (
    AGENT_CATALOG.some((a) =>
      /cinematic.?render|cinematic.?director|render.?core.?agent/i.test(a.className)
    )
  ) {
    throw new Error("Cinematic must not register a 13th BaseAgent");
  }
  const names = new Set(AGENT_CATALOG.map((a) => a.className));
  for (const cls of Object.values(CINEMATIC_AGENT_MAP)) {
    if (!names.has(cls)) {
      throw new Error(`Cinematic mapping references missing agent ${cls}`);
    }
  }
}

export function cinematicAgentMappingRecord(): Record<string, string> {
  return { ...CINEMATIC_AGENT_MAP };
}
