/**
 * Agent collaboration protocol — typed handoffs between the 12 agents.
 * Deterministic envelope; pipeline fills fields as stages complete.
 */
import type { CharacterProfile, ResearchClaim, SceneSpec, Script, TrendItem, VisualAsset, VoiceAsset } from "./types.js";

export type HandoffStatus = "pending" | "ready" | "stale" | "skipped";

export interface AgentHandoff<T = unknown> {
  fromAgent: string;
  toAgent: string;
  key: string;
  status: HandoffStatus;
  payload?: T;
  note?: string;
  at: string;
}

export interface CollaborationContext {
  jobId: string;
  workflowId: string;
  topic: string;
  language: string;
  mode: string;
  durationTargetSec: number;
  angledTopic?: string;
  researchSummary?: string;
  claims?: ResearchClaim[];
  trends?: TrendItem[];
  script?: Script;
  spokenText?: string;
  scenes?: SceneSpec[];
  characters?: CharacterProfile[];
  assets?: VisualAsset[];
  voice?: VoiceAsset;
  outputPath?: string;
  qaPassed?: boolean;
  lessons?: string[];
  handoffs: AgentHandoff[];
}

export function createCollaborationContext(seed: {
  jobId: string;
  workflowId: string;
  topic: string;
  language: string;
  mode: string;
  durationTargetSec: number;
}): CollaborationContext {
  return {
    ...seed,
    handoffs: [],
  };
}

export function recordHandoff<T>(
  ctx: CollaborationContext,
  handoff: Omit<AgentHandoff<T>, "at"> & { at?: string }
): CollaborationContext {
  const entry: AgentHandoff = {
    ...handoff,
    at: handoff.at || new Date().toISOString(),
  };
  ctx.handoffs.push(entry);
  return ctx;
}

/** Validate required keys before a downstream agent runs. */
export function requireHandoffs(
  ctx: CollaborationContext,
  keys: string[]
): { ok: boolean; missing: string[] } {
  const ready = new Set(
    ctx.handoffs.filter((h) => h.status === "ready" || h.status === "skipped").map((h) => h.key)
  );
  const missing = keys.filter((k) => !ready.has(k));
  return { ok: missing.length === 0, missing };
}

/** Standard free-path collaboration sequence (logical). */
export const FREE_PATH_HANDOFF_KEYS = [
  "plan",
  "trends",
  "research",
  "script",
  "storyboard",
  "characters",
  "assets",
  "voice",
  "clips",
  "qa",
  "metadata",
  "publish",
] as const;
