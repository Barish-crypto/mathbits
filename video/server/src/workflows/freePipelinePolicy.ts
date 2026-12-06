/**
 * Pure skip/run policy for free_only 12-agent pipeline.
 * Kept separate so tests can assert without live providers / FFmpeg.
 */

export function shouldSkipCharacterDesign(mode: string): { skip: boolean; reason?: string } {
  const m = (mode || "").toLowerCase();
  if (m === "faceless" || m === "faceless_free") {
    return {
      skip: true,
      reason: "faceless free_only — CharacterDesignerAgent không áp dụng",
    };
  }
  return { skip: false };
}

/**
 * Free live path never publishes to TikTok/social.
 * Mock path still gates on PIPELINE_AUTO_PUBLISH unless skipPublish forced.
 */
export function shouldSkipPublish(opts: {
  freeOnlyLive?: boolean;
  skipPublish?: boolean;
  autoPublishEnv?: string;
}): { skip: boolean; reason?: string } {
  if (opts.freeOnlyLive) {
    return {
      skip: true,
      reason: "free_only — không publish TikTok/social (skipPublish=true)",
    };
  }
  if (opts.skipPublish === true) {
    return { skip: true, reason: "skipPublish=true" };
  }
  const enabled = (opts.autoPublishEnv || "").toLowerCase() === "true";
  if (!enabled) {
    return { skip: true, reason: "PIPELINE_AUTO_PUBLISH not enabled" };
  }
  return { skip: false };
}

/** Canonical 12 agent names (analytics is a marker, not an agent). */
export const TWELVE_AGENTS = [
  "ManagerAgent",
  "TrendHunterAgent",
  "ResearchAgent",
  "ScriptwriterAgent",
  "StoryboardAgent",
  "CharacterDesignerAgent",
  "VisualGeneratorAgent",
  "VideoGeneratorAgent",
  "VoiceEditorAgent",
  "QAInspectorAgent",
  "GrowthOptimizerAgent",
  "PublisherAgent",
] as const;
