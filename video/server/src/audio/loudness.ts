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
 *
 * True-peak follow-up (Paul re-QA on the real 19b8a90 MP4): LUFS closed
 * at -14.25 but true peak measured -1.23 dBTP, over the -1.5 ceiling; the
 * VieNeu hook sample likewise measured -14.68 LUFS / -1.44 dBTP. Root
 * cause: the loudnorm filter targeted TP=-1.5, exactly the ceiling, with
 * zero margin. Dynamic loudnorm is not a hard true-peak limiter, and
 * AAC/MP3 encode plus resampling overshoot pushes the delivered file's
 * true peak back over the ceiling even when the filter "targeted" it.
 * The gate now (1) targets TP=-2.0 inside loudnorm, keeping 0.5 dB of
 * encode-overshoot margin, and (2) when integrated loudness is already
 * inside tolerance but true peak still exceeds the ceiling on the final
 * encoded artifact, applies a dedicated true-peak stage — an exact gain
 * trim when the projected LUFS stays inside tolerance, otherwise a
 * lookahead limiter — then re-measures the delivered file. The manifest
 * always records the final measured LUFS/TP, never the filter target.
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
  /** TP value handed to loudnorm (ceiling minus encode-overshoot margin). */
  truePeakFilterTargetDbtp: number;
  /** False when ffmpeg analysis produced no parseable measurement. */
  measured: boolean;
  /** Measurement before any correction pass (null when unmeasured). */
  initial: LoudnessSample | null;
  /** Measurement of the file as delivered (null when unmeasured). */
  final: LoudnessSample | null;
  /** Extra correction passes applied after the initial render. */
  correctionPasses: number;
  /** Kind of each correction pass, in order (loudnorm/trim/limiter). */
  correctionKinds: string[];
  /** True only when the final measurement is inside target ± tolerance
   *  and true peak is at or under the ceiling. Never assumed. */
  withinTolerance: boolean;
  /**
   * Artifact the measurements were taken on. For CREATE exports this is
   * the final encoded MP4/AAC file, re-measured after every correction
   * pass — never a pre-encode WAV/MP3 intermediate. Paul's MP3->AAC
   * stacked-encode simulation pushed TP -2.22 -> -0.76 dBTP, so a
   * measurement on anything but the delivered MP4/AAC is not evidence.
   */
  measuredArtifact: string | null;
  history: LoudnessSample[];
}

export const LOUDNESS_TOLERANCE_LU = 1;
/** Acceptance ceiling for the delivered file's measured true peak. */
export const LOUDNESS_TRUE_PEAK_CEILING_DBTP = -1.5;
/**
 * TP target inside the loudnorm filter. 0.5 dB below the ceiling because
 * dynamic loudnorm does not hard-limit true peak and lossy encode /
 * resampling overshoot adds back a few tenths of a dB on the final file
 * (Paul measured -1.23 dBTP on an MP4 whose filter targeted -1.5).
 */
export const LOUDNESS_TRUE_PEAK_FILTER_TARGET_DBTP = -2.0;
/** Aim point for an exact gain trim: ceiling minus 0.3 dB safety margin. */
export const LOUDNESS_TRUE_PEAK_TRIM_TARGET_DBTP = -1.8;
/**
 * Bounded correction loop. Raised from 3 to 5: dynamic loudnorm converges
 * only ~0.3 LU per pass from a cold start, so 3 passes could exhaust the
 * bound before LUFS and true peak were simultaneously inside tolerance.
 */
export const LOUDNESS_MAX_CORRECTION_PASSES = 5;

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

export function buildLoudnormFilter(targetLufs: number): string {
  return `loudnorm=I=${targetLufs}:TP=${LOUDNESS_TRUE_PEAK_FILTER_TARGET_DBTP}:LRA=11`;
}

/** Exact linear gain trim that lands true peak on the trim target. */
export function buildTruePeakTrimFilter(gainDb: number): string {
  return `volume=${gainDb.toFixed(2)}dB`;
}

/**
 * Lookahead limiter at the filter-target ceiling (linear amplitude).
 * level=false is essential: alimiter's auto-level would boost the signal
 * back up and undo the peak reduction. Used only when an exact trim
 * would push integrated loudness below tolerance.
 */
export function buildTruePeakLimiterFilter(): string {
  const limitLinear = Math.pow(10, LOUDNESS_TRUE_PEAK_FILTER_TARGET_DBTP / 20);
  return `alimiter=limit=${limitLinear.toFixed(3)}:level=false`;
}

export type LoudnessCorrectionPlan =
  | { kind: "loudnorm"; filter: string }
  | { kind: "true_peak_trim"; gainDb: number; projectedLufs: number; filter: string }
  | { kind: "true_peak_limiter"; filter: string };

/**
 * Decide the next correction pass from a measurement of the final encoded
 * artifact. Returns null when the measurement is already inside LUFS
 * tolerance and under the true-peak ceiling, when unmeasured (never
 * guess a fix), or when the pass bound is exhausted.
 */
export function planLoudnessCorrection(
  sample: LoudnessSample | null,
  targetLufs: number,
  passesAlreadyApplied: number,
  maxPasses: number = LOUDNESS_MAX_CORRECTION_PASSES
): LoudnessCorrectionPlan | null {
  if (!sample || !Number.isFinite(sample.loudnessLufs)) return null;
  if (passesAlreadyApplied >= maxPasses) return null;
  if (loudnessWithinTolerance(sample, targetLufs)) return null;

  const lufsOutOfTolerance =
    Math.abs(sample.loudnessLufs - targetLufs) > LOUDNESS_TOLERANCE_LU;
  if (lufsOutOfTolerance) {
    return { kind: "loudnorm", filter: buildLoudnormFilter(targetLufs) };
  }

  // LUFS inside tolerance, so the only violation left is true peak.
  // Prefer an exact trim (predictable LUFS shift) when the projected
  // integrated loudness stays inside tolerance with a small safety
  // margin; otherwise limit peaks only and let a later loudnorm pass
  // restore any LUFS the limiter took.
  const truePeak = sample.truePeakDbtp ?? LOUDNESS_TRUE_PEAK_CEILING_DBTP;
  const gainDb =
    Math.round((LOUDNESS_TRUE_PEAK_TRIM_TARGET_DBTP - truePeak) * 100) / 100;
  const projectedLufs = sample.loudnessLufs + gainDb;
  if (projectedLufs >= targetLufs - LOUDNESS_TOLERANCE_LU + 0.05) {
    return {
      kind: "true_peak_trim",
      gainDb,
      projectedLufs,
      filter: buildTruePeakTrimFilter(gainDb),
    };
  }
  return { kind: "true_peak_limiter", filter: buildTruePeakLimiterFilter() };
}

export function needsLoudnessCorrection(
  sample: LoudnessSample | null,
  targetLufs: number,
  passesAlreadyApplied: number,
  maxPasses: number = LOUDNESS_MAX_CORRECTION_PASSES
): boolean {
  return planLoudnessCorrection(sample, targetLufs, passesAlreadyApplied, maxPasses) != null;
}

export function buildLoudnessReport(params: {
  targetLufs: number;
  history: LoudnessSample[];
  correctionPasses: number;
  correctionKinds?: string[];
  measuredArtifact?: string;
}): LoudnessReport {
  const history = params.history;
  const final = history.length > 0 ? history[history.length - 1]! : null;
  return {
    targetLufs: params.targetLufs,
    toleranceLu: LOUDNESS_TOLERANCE_LU,
    truePeakCeilingDbtp: LOUDNESS_TRUE_PEAK_CEILING_DBTP,
    truePeakFilterTargetDbtp: LOUDNESS_TRUE_PEAK_FILTER_TARGET_DBTP,
    measured: final != null,
    initial: history.length > 0 ? history[0]! : null,
    final,
    correctionPasses: params.correctionPasses,
    correctionKinds: params.correctionKinds ?? [],
    withinTolerance: loudnessWithinTolerance(final, params.targetLufs),
    measuredArtifact: params.measuredArtifact ?? null,
    history,
  };
}
