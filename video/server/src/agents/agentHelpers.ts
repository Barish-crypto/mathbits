/**
 * Shared helpers for pipeline agents — duration integrity, stock queries, errors.
 * Deterministic / $0; no network.
 */
import type { SceneSpec } from "./types.js";
import { extractKeywords } from "../visual/sceneVisualPlanner.js";
import {
  normalizeRequestedDurationSec,
  wordBudgetForDurationSec,
} from "../pipeline/durationIntegrity.js";

/** Errors that must not burn retries (auth, config, validation). */
const NON_RETRYABLE =
  /not configured|missing.*(key|api)|invalid input|validation|paid.*rejected|AGENT_LLM=off|ENOENT|EACCES|abort|SCRIPT_TOO_SHORT/i;

export function isNonRetryableAgentError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  return NON_RETRYABLE.test(msg);
}

/** Scale scene durationSec so they sum to target (±0.05). */
export function normalizeSceneDurations(
  scenes: SceneSpec[],
  durationTargetSec: number,
  minSceneSec = 2
): SceneSpec[] {
  if (!scenes.length) return scenes;
  const target = normalizeRequestedDurationSec(durationTargetSec);
  const n = scenes.length;
  const minFloor =
    typeof minSceneSec === "number" && Number.isFinite(minSceneSec) && minSceneSec > 0
      ? minSceneSec
      : 2;
  const floor = Math.min(minFloor, target / n);
  let weights = scenes.map((s) =>
    typeof s.durationSec === "number" && Number.isFinite(s.durationSec) && s.durationSec > 0
      ? s.durationSec
      : target / n
  );
  const wSumRaw = weights.reduce((a, b) => a + b, 0);
  // Infinity/`|| 1` would still divide by Infinity → 0 scene lengths.
  const wSum = Number.isFinite(wSumRaw) && wSumRaw > 0 ? wSumRaw : 1;
  let durations = weights.map((w) => Math.max(floor, (w / wSum) * target));
  // Renormalize after floor
  let sum = durations.reduce((a, b) => a + b, 0);
  if (sum > 0 && Math.abs(sum - target) > 0.01) {
    const scale = target / sum;
    durations = durations.map((d) => d * scale);
    const drift = target - durations.reduce((a, b) => a + b, 0);
    durations[durations.length - 1] += drift;
  }
  return scenes.map((s, i) => ({
    ...s,
    durationSec: Math.round(durations[i] * 1000) / 1000,
  }));
}

/** Pixabay/Pexels-friendly English query from a visual prompt / topic. */
export function stockSearchQueryFromPrompt(opts: {
  visualPrompt: string;
  topic?: string;
  language?: string;
  sceneNumber?: number;
  role?: string;
}): string {
  const queries = extractKeywords(
    opts.visualPrompt || "",
    opts.topic || opts.visualPrompt || "technology",
    opts.language || "en",
    { role: opts.role || "visual", sceneNumber: opts.sceneNumber ?? 1 }
  );
  return (queries[0] || "bright workspace desk").slice(0, 80);
}

/** Ensure visualPrompt mentions concrete subject + Pixabay-searchable English tokens. */
export function enrichVisualPromptForStock(
  visualPrompt: string,
  opts?: { topic?: string; language?: string; sceneNumber?: number }
): string {
  const base = (visualPrompt || "").replace(/\s+/g, " ").trim();
  const query = stockSearchQueryFromPrompt({
    visualPrompt: base,
    topic: opts?.topic,
    language: opts?.language,
    sceneNumber: opts?.sceneNumber,
  });
  if (!base) {
    return `bright vertical photo, clear subject, ${query}, natural light, no text overlay, no black frame`;
  }
  // Already English-heavy and specific enough
  if (/[a-z]{4,}/i.test(base) && base.length >= 40) {
    if (/no text|no black|photoreal|bright/i.test(base)) return base;
    return `${base}, bright photoreal, no text overlay, no black frame`;
  }
  return `${base}. Stock photo look: ${query}. Bright vertical, clear subject, no text overlay, no black frame`;
}

export function spokenWordBudget(durationTargetSec: number): number {
  return wordBudgetForDurationSec(durationTargetSec);
}

/** Rough spoken length estimate (space-separated tokens ≈ words/syllables). */
export function estimateSpokenSec(script: string, wordsPerSec = 3.2): number {
  const words = (script || "").trim().split(/\s+/).filter(Boolean).length;
  if (words <= 0) return 0;
  const rate = typeof wordsPerSec === "number" && Number.isFinite(wordsPerSec) && wordsPerSec > 0 ? wordsPerSec : 3.2;
  return Math.round((words / rate) * 10) / 10;
}

export function raceWithTimeout<T>(promise: Promise<T>, timeoutMs: number, label: string): Promise<T> {
  if (!Number.isFinite(timeoutMs) || timeoutMs <= 0) return promise;
  return new Promise<T>((resolve, reject) => {
    const t = setTimeout(() => reject(new Error(`${label} timed out after ${timeoutMs}ms`)), timeoutMs);
    promise.then(
      (v) => {
        clearTimeout(t);
        resolve(v);
      },
      (e) => {
        clearTimeout(t);
        reject(e);
      }
    );
  });
}
