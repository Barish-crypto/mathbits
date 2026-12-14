/**
 * Pure render-binding helpers (lát cắt 4): DesignPlan scene timing profile,
 * caption-cue SRT, and loudnorm analysis parsing. Dependency-light so golden
 * tests run without the full exporter graph; videoExporter re-exports these
 * for compatibility with existing imports/tests.
 */
import type { M87ComposedExperience } from "../m87/types.js";
import type { M89ExportOptions } from "./types.js";
import { formatSrtTimestamp } from "../utils/srtTime.js";

/** Build an SRT directly from explicit (DesignPlan Format C) caption cues. */
export function buildCaptionCuesSrt(
  cues: Array<{ startSec: number; endSec: number; text: string }>
): string {
  const lines: string[] = [];
  let idx = 1;
  let prevEnd = 0;
  const sorted = [...cues]
    .filter(
      (c) => c.text.trim().length > 0 && Number.isFinite(c.startSec) && Number.isFinite(c.endSec)
    )
    .sort((a, b) => a.startSec - b.startSec);
  for (const cue of sorted) {
    const start = Math.max(prevEnd, Math.max(0, cue.startSec));
    const end = Math.max(start + 0.3, cue.endSec);
    lines.push(String(idx++));
    lines.push(`${formatSrtTimestamp(start)} --> ${formatSrtTimestamp(end)}`);
    lines.push(cue.text.replace(/\r?\n/g, " ").trim());
    lines.push("");
    prevEnd = end;
  }
  return lines.join("\n");
}

/**
 * Scale DesignPlan caption cues from the planned timeline onto the effective
 * rendered timeline (xfade transitions shorten the MP4; see
 * scaleOverlayCuesToDuration). Without this the final SRT cue can end after
 * the media duration and fail subtitle-sync verification.
 */
export function scaleCaptionCuesToDuration(
  cues: Array<{ startSec: number; endSec: number; text: string }>,
  authoredDurationSec: number,
  effectiveDurationSec: number
): Array<{ startSec: number; endSec: number; text: string }> {
  if (
    cues.length === 0 ||
    !Number.isFinite(authoredDurationSec) ||
    !Number.isFinite(effectiveDurationSec) ||
    authoredDurationSec <= 0 ||
    effectiveDurationSec <= 0 ||
    effectiveDurationSec >= authoredDurationSec - 0.01
  ) {
    return cues;
  }
  const factor = effectiveDurationSec / authoredDurationSec;
  return cues.map((cue) => ({
    ...cue,
    startSec: Number((cue.startSec * factor).toFixed(2)),
    endSec: Number(Math.min(effectiveDurationSec, cue.endSec * factor).toFixed(2)),
  }));
}

/**
 * Resample a planned scene-duration profile onto a different scene count by
 * sampling the profile at each output scene centre, preserving the rhythm
 * shape (short hook, long body, short payoff) instead of flattening it.
 */
export function resampleSceneDurationProfile(profile: number[], sceneCount: number): number[] {
  const clean = profile.map((d) => Math.max(0.5, Number(d) || 0.5)).filter((d) => d > 0);
  if (clean.length === 0 || sceneCount <= 0) return [];
  if (clean.length === sceneCount) return [...clean];
  const out: number[] = [];
  for (let i = 0; i < sceneCount; i++) {
    const pos = ((i + 0.5) / sceneCount) * clean.length - 0.5;
    const lo = Math.max(0, Math.min(clean.length - 1, Math.floor(pos)));
    const hi = Math.max(0, Math.min(clean.length - 1, lo + 1));
    const frac = Math.max(0, Math.min(1, pos - lo));
    out.push(Number((clean[lo]! * (1 - frac) + clean[hi]! * frac).toFixed(2)));
  }
  return out;
}

/**
 * Resolve per-scene render durations.
 * - With a DesignPlan sceneDurationsSec profile: resample the profile onto
 *   the composed scene count and normalize to the target total, so plan
 *   rhythm drives board pacing.
 * - Default preserves the historical 6s cap per scene.
 * - With only targetDurationSec: scale authored durations proportionally.
 */
export function resolveExportSceneDurations(
  experience: M87ComposedExperience,
  options: Pick<M89ExportOptions, "targetDurationSec" | "sceneDurationsSec">
): number[] {
  const authoredDurs = experience.scenes.map((s) => Math.max(0.5, Number(s.durationSec) || 3));
  const requested = Number(options.targetDurationSec);
  const planned = (options.sceneDurationsSec ?? []).filter(
    (d) => Number.isFinite(d) && d > 0
  );
  if (planned.length > 0 && experience.scenes.length > 0) {
    const profile = resampleSceneDurationProfile(planned, experience.scenes.length);
    const profileTotal = profile.reduce((a, b) => a + b, 0);
    const total = Number.isFinite(requested) && requested > 0 ? requested : profileTotal;
    const scaled = profile.map((d) => Number(((d / profileTotal) * total).toFixed(2)));
    const drift = Number((total - scaled.reduce((a, b) => a + b, 0)).toFixed(2));
    scaled[scaled.length - 1] = Number(
      Math.max(0.5, scaled[scaled.length - 1]! + drift).toFixed(2)
    );
    return scaled;
  }
  const authoredTotal = authoredDurs.reduce((a, b) => a + b, 0);
  if (!Number.isFinite(requested) || requested <= 0) {
    return authoredDurs.map((d) => Math.min(6, Math.max(1.5, d)));
  }
  const minTotal = experience.scenes.length * 1.5;
  if (requested < minTotal) {
    return experience.scenes.map(() => 1.5);
  }
  return authoredDurs.map((d) => Number(((d / authoredTotal) * requested).toFixed(2)));
}

export interface LoudnessMeasurement {
  loudnessLufs: number;
  truePeakDbtp: number | null;
  loudnessRangeLu: number | null;
}

/** Parse the JSON block emitted by ffmpeg loudnorm analysis (print_format=json). */
export function parseLoudnormAnalysis(stderrText: string): LoudnessMeasurement | null {
  const matches = [...stderrText.matchAll(/\{[^{}]*"input_i"[^{}]*\}/g)];
  const last = matches[matches.length - 1]?.[0];
  if (!last) return null;
  try {
    const parsed = JSON.parse(last) as Record<string, string>;
    const integrated = Number(parsed.input_i);
    if (!Number.isFinite(integrated)) return null;
    const truePeak = Number(parsed.input_tp);
    const range = Number(parsed.input_lra);
    return {
      loudnessLufs: Number(integrated.toFixed(2)),
      truePeakDbtp: Number.isFinite(truePeak) ? Number(truePeak.toFixed(2)) : null,
      loudnessRangeLu: Number.isFinite(range) ? Number(range.toFixed(2)) : null,
    };
  } catch {
    return null;
  }
}
