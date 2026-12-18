/**
 * Two-pass EBU R128 loudness normalization (measure → apply measured values).
 *
 * Single-pass `loudnorm=I=-14` is a dynamic estimate: on the 2026-12-18
 * Mpemba job it landed at −15.44 LUFS (target −14±1) because fades/apad
 * after the filter and programme dynamics shift the integrated value.
 * Measuring first and feeding `measured_*` back lets loudnorm run in
 * linear mode, which lands within ~0.1 LU of target without pumping.
 * The result is re-measured so QA/provenance record the real value.
 */
import fs from "node:fs";
import path from "node:path";
import { getFFmpegCommand } from "../utils/platform.js";
import { trackedExecFile } from "../utils/trackedExec.js";

export interface LoudnessStats {
  inputI: number;
  inputTp: number;
  inputLra: number;
  inputThresh: number;
  targetOffset: number;
}

export interface LoudnessNormalizeResult {
  applied: boolean;
  /** Why normalization was skipped (silence / unmeasurable), when applied=false. */
  skipReason?: string;
  before: { loudnessLufs: number; truePeakDbtp: number } | null;
  after: { loudnessLufs: number; truePeakDbtp: number; loudnessRangeLu: number } | null;
  targetLufs: number;
}

/** Parse the full loudnorm analysis JSON (all measured_* fields). */
export function parseLoudnormStats(stderrText: string): LoudnessStats | null {
  const matches = [...stderrText.matchAll(/\{[^{}]*"input_i"[^{}]*\}/g)];
  const last = matches[matches.length - 1]?.[0];
  if (!last) return null;
  try {
    const p = JSON.parse(last) as Record<string, string>;
    const num = (v: string | undefined): number =>
      v === "-inf" ? Number.NEGATIVE_INFINITY : v === "inf" ? Number.POSITIVE_INFINITY : Number(v);
    const stats: LoudnessStats = {
      inputI: num(p.input_i),
      inputTp: num(p.input_tp),
      inputLra: num(p.input_lra),
      inputThresh: num(p.input_thresh),
      targetOffset: num(p.target_offset),
    };
    // Digital silence reports input_i=-inf: keep it as a measurable
    // verdict (very quiet) so callers skip with AUDIO_SILENT, not "unknown".
    if (stats.inputI === Number.NEGATIVE_INFINITY) {
      return { ...stats, inputI: -70, inputTp: -70, inputThresh: -70, targetOffset: 0 };
    }
    if (!Number.isFinite(stats.inputI)) return null;
    return stats;
  } catch {
    return null;
  }
}

/**
 * Build the second-pass loudnorm filter from measured stats. Linear mode
 * is only valid when the required gain keeps true peak under the ceiling;
 * otherwise loudnorm itself falls back to dynamic when linear=true is
 * impossible — we pre-check so the choice is explicit in the filter.
 */
export function buildMeasuredLoudnormFilter(
  stats: LoudnessStats,
  targetLufs: number,
  truePeakCeiling = -1.5
): string {
  const gainDb = targetLufs - stats.inputI;
  const linear = stats.inputTp + gainDb <= truePeakCeiling;
  const parts = [
    `loudnorm=I=${targetLufs}`,
    `TP=${truePeakCeiling}`,
    `LRA=11`,
    `measured_I=${stats.inputI.toFixed(2)}`,
    `measured_TP=${stats.inputTp.toFixed(2)}`,
    `measured_LRA=${stats.inputLra.toFixed(2)}`,
    `measured_thresh=${stats.inputThresh.toFixed(2)}`,
    `offset=${stats.targetOffset.toFixed(2)}`,
    `linear=${linear ? "true" : "false"}`,
  ];
  // loudnorm upsamples to 192 kHz internally; bring back to 48 kHz so the
  // AAC encode and A/V sync stay on the render timeline.
  return `${parts.join(":")},aresample=48000`;
}

export async function measureLoudnessStats(
  mediaPath: string,
  timeoutMs = 120_000
): Promise<LoudnessStats | null> {
  try {
    const res = await trackedExecFile(
      getFFmpegCommand(),
      ["-hide_banner", "-i", mediaPath, "-vn", "-af", "loudnorm=print_format=json", "-f", "null", "-"],
      { timeout: timeoutMs }
    );
    return parseLoudnormStats(`${res.stderr}\n${res.stdout}`);
  } catch (err) {
    const e = err as { stderr?: string; stdout?: string; message?: string };
    return parseLoudnormStats(`${e.stderr ?? ""}\n${e.stdout ?? ""}\n${e.message ?? ""}`);
  }
}

/**
 * Normalize an audio file to targetLufs with a measured two-pass loudnorm.
 * Writes a 48 kHz stereo WAV (lossless intermediate) to outPath and
 * re-measures it. Silence / unmeasurable input is copied through with
 * applied=false instead of fabricating a loudness value.
 */
export async function normalizeAudioLoudness(params: {
  inputPath: string;
  outputPath: string;
  targetLufs?: number;
  truePeakCeiling?: number;
  timeoutMs?: number;
}): Promise<LoudnessNormalizeResult> {
  const targetLufs = Number.isFinite(params.targetLufs)
    ? Math.max(-17, Math.min(-11, Number(params.targetLufs)))
    : -14;
  const timeoutMs = params.timeoutMs ?? 180_000;
  fs.mkdirSync(path.dirname(params.outputPath), { recursive: true });

  const before = await measureLoudnessStats(params.inputPath, timeoutMs);
  const passthrough = async (skipReason: string): Promise<LoudnessNormalizeResult> => {
    await trackedExecFile(
      getFFmpegCommand(),
      ["-y", "-i", params.inputPath, "-vn", "-ar", "48000", "-ac", "2", "-c:a", "pcm_s16le", params.outputPath],
      { timeout: timeoutMs }
    );
    return {
      applied: false,
      skipReason,
      before: before
        ? { loudnessLufs: Number(before.inputI.toFixed(2)), truePeakDbtp: Number(before.inputTp.toFixed(2)) }
        : null,
      after: null,
      targetLufs,
    };
  };

  if (!before) return passthrough("LOUDNESS_UNMEASURABLE");
  // Digital silence measures at -inf/-70 LUFS; loudnorm cannot fix it and
  // must not invent gain. QA reports the real (silent) track instead.
  if (before.inputI <= -60) return passthrough("AUDIO_SILENT");

  const filter = buildMeasuredLoudnormFilter(before, targetLufs, params.truePeakCeiling ?? -1.5);
  await trackedExecFile(
    getFFmpegCommand(),
    ["-y", "-i", params.inputPath, "-vn", "-af", filter, "-ar", "48000", "-ac", "2", "-c:a", "pcm_s16le", params.outputPath],
    { timeout: timeoutMs }
  );

  let after = await measureLoudnessStats(params.outputPath, timeoutMs);
  // One bounded correction pass if the measured pass still misses by more
  // than 0.5 LU (e.g. dynamic fallback on very peaky material): a plain
  // gain trim toward target, capped so true peak stays under ceiling.
  if (after && Math.abs(after.inputI - targetLufs) > 0.5) {
    const wanted = targetLufs - after.inputI;
    const headroom = -1.5 - after.inputTp;
    const gain = Math.max(-6, Math.min(wanted, headroom, 6));
    if (Math.abs(gain) >= 0.3) {
      const tmpPath = `${params.outputPath}.trim.wav`;
      await trackedExecFile(
        getFFmpegCommand(),
        ["-y", "-i", params.outputPath, "-vn", "-af", `volume=${gain.toFixed(2)}dB,alimiter=limit=0.84:level=false`, "-ar", "48000", "-ac", "2", "-c:a", "pcm_s16le", tmpPath],
        { timeout: timeoutMs }
      );
      fs.renameSync(tmpPath, params.outputPath);
      after = (await measureLoudnessStats(params.outputPath, timeoutMs)) ?? after;
    }
  }

  return {
    applied: true,
    before: {
      loudnessLufs: Number(before.inputI.toFixed(2)),
      truePeakDbtp: Number(before.inputTp.toFixed(2)),
    },
    after: after
      ? {
          loudnessLufs: Number(after.inputI.toFixed(2)),
          truePeakDbtp: Number(after.inputTp.toFixed(2)),
          loudnessRangeLu: Number(after.inputLra.toFixed(2)),
        }
      : null,
    targetLufs,
  };
}
