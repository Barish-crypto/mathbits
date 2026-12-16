/**
 * Loudness honesty gate (issue #5, QA needs_changes 2026-12-16).
 *
 * A single dynamic loudnorm pass does NOT reliably hit its integrated
 * target: the submitted COFER sample claimed -14 LUFS but independent QA
 * measured -17.70 LUFS / -1.81 dBTP. Declaring the target is not evidence.
 * The exporter therefore measures the rendered file, re-applies loudnorm
 * while the measurement is outside tolerance (bounded passes; iterative
 * loudnorm converges where a plain gain cannot, because true-peak headroom
 * blocks a +3.7 dB gain), re-measures, and records every measurement in a
 * manifest. Values here are only ever copied from real ffmpeg analysis.
 */

export interface LoudnessSample {
  loudnessLufs: number;
  truePeakDbtp: number | null;
  loudnessRangeLu?: number | null;
}

export interface LoudnessReport {
  targetLufs: number;
  toleranceLu: number;
  truePeakCeilingDbtp: number;
  /** False when ffmpeg analysis produced no parseable measurement. */
  measured: boolean;
  /** Measurement before any correction pass (null when unmeasured). */
  initial: LoudnessSample | null;
  /** Measurement of the file as delivered (null when unmeasured). */
  final: LoudnessSample | null;
  /** Extra loudnorm passes applied after the initial render. */
  correctionPasses: number;
  /** True only when the final measurement is inside target ± tolerance
   *  and true peak is at or under the ceiling. Never assumed. */
  withinTolerance: boolean;
  history: LoudnessSample[];
}

export const LOUDNESS_TOLERANCE_LU = 1;
export const LOUDNESS_TRUE_PEAK_CEILING_DBTP = -1.5;
export const LOUDNESS_MAX_CORRECTION_PASSES = 3;

export function loudnessWithinTolerance(
  sample: LoudnessSample | null,
  targetLufs: number,
  toleranceLu: number = LOUDNESS_TOLERANCE_LU,
  truePeakCeilingDbtp: number = LOUDNESS_TRUE_PEAK_CEILING_DBTP
): boolean {
  if (!sample || !Number.isFinite(sample.loudnessLufs)) return false;
  if (Math.abs(sample.loudnessLufs - targetLufs) > toleranceLu) return false;
  if (sample.truePeakDbtp != null && sample.truePeakDbtp > truePeakCeilingDbtp) return false;
  return true;
}

export function needsLoudnessCorrection(
  sample: LoudnessSample | null,
  targetLufs: number,
  passesAlreadyApplied: number,
  maxPasses: number = LOUDNESS_MAX_CORRECTION_PASSES
): boolean {
  if (!sample) return false; // unmeasured: report honestly, never guess a fix
  if (passesAlreadyApplied >= maxPasses) return false;
  return !loudnessWithinTolerance(sample, targetLufs);
}

export function buildLoudnormFilter(targetLufs: number): string {
  return `loudnorm=I=${targetLufs}:TP=${LOUDNESS_TRUE_PEAK_CEILING_DBTP}:LRA=11`;
}

export function buildLoudnessReport(params: {
  targetLufs: number;
  history: LoudnessSample[];
  correctionPasses: number;
}): LoudnessReport {
  const history = params.history;
  const final = history.length > 0 ? history[history.length - 1]! : null;
  return {
    targetLufs: params.targetLufs,
    toleranceLu: LOUDNESS_TOLERANCE_LU,
    truePeakCeilingDbtp: LOUDNESS_TRUE_PEAK_CEILING_DBTP,
    measured: final != null,
    initial: history.length > 0 ? history[0]! : null,
    final,
    correctionPasses: params.correctionPasses,
    withinTolerance: loudnessWithinTolerance(final, params.targetLufs),
    history,
  };
}
