/**
 * Pure skip/run policy for free_only 12-agent pipeline.
 * Kept separate so tests can assert without live providers / FFmpeg.
 */

export function shouldSkipCharacterDesign(mode: string): { skip: boolean; reason?: string } {
  const m = (mode || "").toLowerCase();
  // Cinematic free path is still no-avatar B-roll (directed shots), not character design.
  if (m === "faceless" || m === "faceless_free" || m === "cinematic") {
    return {
      skip: true,
      reason:
        m === "cinematic"
          ? "cinematic free_only — no avatar; CharacterDesignerAgent không áp dụng"
          : "faceless free_only — CharacterDesignerAgent không áp dụng",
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

function normTokens(s: string): string[] {
  return (s || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .split(/[^\p{L}\p{N}]+/u)
    .filter((w) => w.length >= 3);
}

/**
 * Seed is "generic" only when short / vague — specific user topics must stay put.
 * Prevents TrendHunter from swapping e.g. "VP43 smoke free produce…" into unrelated niches.
 */
export function isGenericSeedTopic(seed: string): boolean {
  const t = (seed || "").trim();
  if (!t) return true;
  if (t.length < 18) return true;
  const words = t.split(/\s+/).filter(Boolean);
  if (words.length <= 2) return true;
  return /^(topic|demo|test|untitled|mẹo|tips?|thói quen)\b/i.test(t);
}

export interface TrendAngleCandidate {
  topic?: string;
  confidence?: number;
}

/**
 * Prefer a sharper TrendHunter angle only for generic seeds, and only when the
 * candidate still overlaps the seed tokens. Unrelated high-confidence trends are rejected.
 */
export function pickAngledTopic(
  seedTopic: string,
  trends: TrendAngleCandidate[] | undefined | null
): string {
  const topic = (seedTopic || "").trim() || "untitled";
  if (!isGenericSeedTopic(topic)) return topic;
  const seedTokens = new Set(normTokens(topic));
  const hit = (trends || []).find((t) => {
    const cand = (t.topic || "").trim();
    const conf =
      typeof t.confidence === "number" && Number.isFinite(t.confidence) ? t.confidence : 0;
    if (!cand || cand === topic || conf < 0.7) return false;
    const lower = cand.toLowerCase();
    const seed = topic.toLowerCase();
    const candTokens = normTokens(cand);
    const overlap = candTokens.filter((w) => seedTokens.has(w)).length;
    // Need real topical overlap (not a single coincidental token like a ticket id).
    if (seedTokens.size >= 2 && overlap < 2) return false;
    if (seedTokens.size === 1 && overlap < 1) return false;
    const wrapPrefix = /^(3 mẹo|3 quick|sai lầm phổ biến|common mistakes)/i.test(cand);
    const wrapSuffix = /:\s*(sai lầm|common pitfall|tips?)\b/i.test(cand) && lower.includes(seed);
    // Near-identical rewrites only — short seeds often appear inside longer valid angles.
    const mostlySeed =
      seed.length >= 18 &&
      lower.includes(seed) &&
      Math.abs(cand.length - topic.length) <= 28;
    return !(wrapPrefix || wrapSuffix || mostlySeed);
  });
  return hit?.topic?.trim() || topic;
}
