/**
 * Pure helpers: allocate scene durations from TTS length for TikTok-length clips.
 */

export type SceneRole = "hook" | "visual" | "cta";

export function sceneRoleForIndex(index: number, total: number): SceneRole {
  if (index <= 0) return "hook";
  if (index >= total - 1) return "cta";
  return "visual";
}

/** Clamp total duration into the TikTok sample window (15–30s). */
export function clampTargetDurationSec(voiceSec: number, minSec = 15, maxSec = 30): number {
  if (!Number.isFinite(voiceSec) || voiceSec <= 0) return minSec;
  return Math.min(maxSec, Math.max(minSec, voiceSec));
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
  const floor = Math.max(0.8, minPerScene);
  const minTotal = floor * n;
  const budget = Math.max(totalSec, minTotal);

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

/** Wrap caption lines for burn-in (compact; default ~28 chars/line). */
export function wrapCaption(text: string, maxChars = 28): string {
  const words = (text || "").replace(/\s+/g, " ").trim().split(" ");
  if (words.length === 0) return "";
  const lines: string[] = [];
  let cur = "";
  for (const w of words) {
    const next = cur ? `${cur} ${w}` : w;
    if (next.length > maxChars && cur) {
      lines.push(cur);
      cur = w;
      if (lines.length >= 2) {
        // Cap at 2 lines; append remainder truncated
        const rest = words.slice(words.indexOf(w)).join(" ");
        lines[1] = (lines[1] ? lines[1] + " " : "") + rest;
        lines[1] = lines[1].slice(0, maxChars * 2);
        return lines.slice(0, 2).join("\n");
      }
    } else {
      cur = next;
    }
  }
  if (cur) lines.push(cur);
  return lines.slice(0, 2).join("\n");
}
