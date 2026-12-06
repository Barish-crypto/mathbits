/**
 * Pure helpers: allocate scene durations from TTS length for short-form clips.
 * M15.4: free path supports 15–120s (legacy default max was 30 — caused 60→~30).
 */
import { localizeCaptionLoanwords, wrapViCaption } from "./viCaption.js";
import { FREE_DURATION_MAX_SEC, FREE_DURATION_MIN_SEC } from "./durationIntegrity.js";

export type SceneRole = "hook" | "visual" | "cta";

/**
 * FFmpeg xfade overlap used by FFmpegRenderer.concatWithTransitions.
 * Output duration = sum(sceneDurations) − (fadeCount × XFADE_DURATION_SEC).
 * Without compensation, 2 fades (~0.56s) push near-tolerance jobs past the ±1s gate.
 */
export const XFADE_DURATION_SEC = 0.28;

/** Count mid-timeline fades (index 0 is never a transition-in). */
export function countXfadeTransitions(transitions: Array<string | undefined | null>): number {
  let n = 0;
  for (let i = 1; i < transitions.length; i++) {
    const t = transitions[i];
    if (t && t !== "none") n += 1;
  }
  return n;
}

/**
 * Pad scene durations so after xfade overlap the concat length ≈ intended sum.
 * Extra time is added to the last scene (keeps early hooks/CTAs intact).
 */
export function compensateSceneDurationsForXfade(
  durations: number[],
  transitions: Array<string | undefined | null>,
  xfadeSec = XFADE_DURATION_SEC
): number[] {
  if (!durations.length) return [];
  const fades = countXfadeTransitions(transitions);
  const out = durations.map((d) => (typeof d === "number" && Number.isFinite(d) && d > 0 ? d : 0));
  const xfade = typeof xfadeSec === "number" && Number.isFinite(xfadeSec) && xfadeSec > 0 ? xfadeSec : 0;
  if (fades <= 0 || !(xfade > 0)) return out;
  const pad = fades * xfade;
  const last = out[out.length - 1] ?? 0;
  out[out.length - 1] = Math.round((last + pad) * 1000) / 1000;
  return out;
}

export function sceneRoleForIndex(index: number, total: number): SceneRole {
  const i = typeof index === "number" && Number.isFinite(index) ? index : 0;
  const n = typeof total === "number" && Number.isFinite(total) && total > 0 ? total : 1;
  if (i <= 0) return "hook";
  if (i >= n - 1) return "cta";
  return "visual";
}

/** Clamp total duration into free-path window (default 15–120s). */
export function clampTargetDurationSec(
  voiceSec: number,
  minSec = FREE_DURATION_MIN_SEC,
  maxSec = FREE_DURATION_MAX_SEC
): number {
  const loRaw =
    typeof minSec === "number" && Number.isFinite(minSec) ? minSec : FREE_DURATION_MIN_SEC;
  const hiRaw =
    typeof maxSec === "number" && Number.isFinite(maxSec) ? maxSec : FREE_DURATION_MAX_SEC;
  const lo = Math.min(loRaw, hiRaw);
  const hi = Math.max(loRaw, hiRaw);
  if (!Number.isFinite(voiceSec) || voiceSec <= 0) return lo;
  return Math.min(hi, Math.max(lo, voiceSec));
}

/**
 * Distribute totalSec across scenes by relative text weight.
 * Ensures each scene ≥ minPerScene and sum ≈ totalSec.
 */
export function allocateSceneDurations(
  texts: string[],
  totalSec: number,
  minPerScene = 2.5
): number[] {
  const n = Math.max(1, texts.length);
  const floor = Math.max(0.8, Number.isFinite(minPerScene) && minPerScene > 0 ? minPerScene : 2.5);
  const minTotal = floor * n;
  const total = Number.isFinite(totalSec) && totalSec > 0 ? totalSec : minTotal;
  const budget = Math.max(total, minTotal);

  const weights = texts.map((t) => {
    const w = Math.max(1, (t || "").replace(/\s+/g, " ").trim().length);
    return w;
  });
  const weightSum = weights.reduce((a, b) => a + b, 0);

  // First pass: proportional share, then enforce floor
  const raw = weights.map((w) => (w / weightSum) * budget);
  const durations = raw.map((d) => Math.max(floor, d));

  // Re-normalize so sum == budget (shrink surplus above floor)
  let sum = durations.reduce((a, b) => a + b, 0);
  if (sum > budget + 0.01) {
    let excess = sum - budget;
    // Prefer trimming the longest scenes that are above floor
    const order = durations
      .map((d, i) => ({ i, d }))
      .sort((a, b) => b.d - a.d);
    for (const { i } of order) {
      if (excess <= 0.001) break;
      const canCut = durations[i] - floor;
      if (canCut <= 0) continue;
      const cut = Math.min(canCut, excess);
      durations[i] -= cut;
      excess -= cut;
    }
  } else if (sum < budget - 0.01) {
    // Spread leftover onto longest text scenes
    let need = budget - sum;
    const order = weights
      .map((w, i) => ({ i, w }))
      .sort((a, b) => b.w - a.w);
    const each = need / order.length;
    for (const { i } of order) {
      const add = Math.min(need, each + 0.001);
      durations[i] += add;
      need -= add;
    }
    if (need > 0.01) durations[durations.length - 1] += need;
  }

  // Round to 2 decimals; fix drift on last scene
  const rounded = durations.map((d) => Math.round(d * 100) / 100);
  const drift = Math.round((budget - rounded.reduce((a, b) => a + b, 0)) * 100) / 100;
  rounded[rounded.length - 1] = Math.round((rounded[rounded.length - 1] + drift) * 100) / 100;
  return rounded;
}

/** Build a vivid, non-black image prompt for a scene role. */
export function buildSceneImagePrompt(opts: {
  topic: string;
  sceneText: string;
  role: SceneRole;
  styleHint?: string;
  language?: string;
  /** Prefer this LLM/storyboard visual prompt when present. */
  visualPrompt?: string;
}): string {
  if (opts.visualPrompt && opts.visualPrompt.trim().length > 20) {
    const base = opts.visualPrompt.trim().slice(0, 280);
    return [
      base,
      "vertical 9:16 composition",
      "bright natural daylight, vivid colors, high contrast",
      "no black screen, no empty dark frame, no readable text overlay",
      "photoreal, single clear subject",
    ].join(", ");
  }
  const style = opts.styleHint || "faceless vertical TikTok, photoreal";
  const lighting =
    "bright natural daylight, vivid colors, high contrast, no black screen, no empty dark frame, no text overlay";
  const roleHint =
    opts.role === "hook"
      ? "attention-grabbing opening frame, bold subject centered, shallow depth of field"
      : opts.role === "cta"
        ? "inviting closing frame, warm light, metaphor for follow/save without logos"
        : "illustrative mid-story visual matching narration, concrete object in context";
  const lang = (opts.language || "vi").toLowerCase().startsWith("vi") ? "Vietnamese topic" : "topic";
  // Pull a concrete noun-ish snippet from scene text for less abstract stills
  const concrete = opts.sceneText.replace(/[#*_[\]()]/g, " ").replace(/\s+/g, " ").trim().slice(0, 140);
  return [
    style,
    roleHint,
    lighting,
    `${lang}: ${opts.topic}`,
    `scene (${opts.role}): ${concrete}`,
    "real-world setting, vertical 9:16",
  ].join(", ");
}

/** Wrap caption lines for burn-in (compact; default ~28 chars/line). VN-aware. */
export function wrapCaption(text: string, maxChars = 28): string {
  return wrapViCaption(localizeCaptionLoanwords(text), maxChars);
}
