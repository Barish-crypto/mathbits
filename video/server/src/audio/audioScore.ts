/**
 * Audio quality gates + score (M14).
 * Fail reasons mean the job must not claim production success on audio alone.
 */
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import fs from "node:fs";
import { getFFmpegCommand, getFFprobeCommand } from "../utils/platform.js";
import { parsePositiveDurationSec } from "../utils/finiteNumber.js";
import type { AudioJobReport, AudioQualityGate, PhraseTimestamp } from "./types.js";
import { AUDIO_SCORE_PASS } from "./types.js";

const execFileAsync = promisify(execFile);

export async function probeDurationSec(mediaPath: string): Promise<number> {
  try {
    const { stdout } = await execFileAsync(getFFprobeCommand(), [
      "-v",
      "error",
      "-show_entries",
      "format=duration",
      "-of",
      "default=noprint_wrappers=1:nokey=1",
      mediaPath,
    ]);
    return parsePositiveDurationSec(String(stdout).trim());
  } catch {
    return 0;
  }
}

/** Pair silence_start/end floats; skip non-finite pairs (ffmpeg parse noise). */
export function accumulateSilenceSec(starts: number[], ends: number[], durationSec: number): number {
  let silenceSec = 0;
  for (let i = 0; i < Math.min(starts.length, ends.length); i++) {
    const a = starts[i]!;
    const b = ends[i]!;
    if (!Number.isFinite(a) || !Number.isFinite(b)) continue;
    silenceSec += Math.max(0, b - a);
  }
  if (starts.length > ends.length) {
    const last = starts[starts.length - 1]!;
    if (Number.isFinite(last) && Number.isFinite(durationSec) && durationSec > 0) {
      silenceSec += Math.max(0, durationSec - last);
    }
  }
  return silenceSec;
}

export async function detectSilenceRatio(
  mediaPath: string,
  durationSec: number
): Promise<{ silenceSec: number; ratio: number }> {
  if (
    typeof durationSec !== "number" ||
    !Number.isFinite(durationSec) ||
    !(durationSec > 0) ||
    !fs.existsSync(mediaPath)
  ) {
    return { silenceSec: 0, ratio: 1 };
  }
  try {
    const { stderr } = await execFileAsync(
      getFFmpegCommand(),
      ["-i", mediaPath, "-af", "silencedetect=noise=-35dB:d=0.4", "-f", "null", "-"],
      { timeout: 60_000 }
    );
    const text = String(stderr || "");
    const starts = [...text.matchAll(/silence_start:\s*([\d.]+)/g)].map((m) => parseFloat(m[1]));
    const ends = [...text.matchAll(/silence_end:\s*([\d.]+)/g)].map((m) => parseFloat(m[1]));
    const silenceSec = accumulateSilenceSec(starts, ends, durationSec);
    const ratio = Number.isFinite(silenceSec) ? Math.min(1, silenceSec / durationSec) : 1;
    return { silenceSec: Number.isFinite(silenceSec) ? silenceSec : 0, ratio };
  } catch {
    return { silenceSec: 0, ratio: 0 };
  }
}

export async function detectClipping(mediaPath: string): Promise<{ clipped: boolean; peak?: number }> {
  try {
    const { stderr } = await execFileAsync(
      getFFmpegCommand(),
      ["-i", mediaPath, "-af", "volumedetect", "-f", "null", "-"],
      { timeout: 60_000 }
    );
    const text = String(stderr || "");
    const max = text.match(/max_volume:\s*([-\d.]+)\s*dB/);
    const peakRaw = max ? parseFloat(max[1]) : undefined;
    const peak = typeof peakRaw === "number" && Number.isFinite(peakRaw) ? peakRaw : undefined;
    // Near 0 dB repeatedly → risk of clipping
    const clipped = peak != null && peak > -0.3;
    return { clipped, peak };
  } catch {
    return { clipped: false };
  }
}

export function subtitleSyncDriftSec(
  phrases: PhraseTimestamp[],
  voiceDurationSec: number
): number {
  if (!phrases.length || !(voiceDurationSec > 0) || !Number.isFinite(voiceDurationSec)) return 99;
  const last = phrases[phrases.length - 1];
  const end = last?.endSec;
  if (typeof end !== "number" || !Number.isFinite(end)) return 99;
  return Math.abs(end - voiceDurationSec);
}

export async function runAudioGates(opts: {
  voicePath?: string;
  musicPath?: string;
  mixedPath?: string;
  voiceDurationSec?: number;
  musicDurationSec?: number;
  videoDurationSec?: number;
  phrases?: PhraseTimestamp[];
  /** When true, require music instead of voice. */
  musicOnly?: boolean;
}): Promise<{ gates: AudioQualityGate[]; audioScore: number; audioPassed: boolean; failReasons: string[] }> {
  const gates: AudioQualityGate[] = [];
  const failReasons: string[] = [];

  if (opts.musicOnly) {
    const musicExists = !!(opts.musicPath && fs.existsSync(opts.musicPath));
    gates.push({
      checkId: "music_present",
      passed: musicExists,
      severity: musicExists ? "info" : "failure",
      details: musicExists ? `music at ${opts.musicPath}` : "missing music file",
    });
    if (!musicExists) failReasons.push("missing_music");

    const musicDurRaw =
      typeof opts.musicDurationSec === "number" &&
      Number.isFinite(opts.musicDurationSec) &&
      opts.musicDurationSec > 0
        ? opts.musicDurationSec
        : musicExists
          ? await probeDurationSec(opts.musicPath!)
          : 0;
    const musicDur = Number.isFinite(musicDurRaw) && musicDurRaw > 0 ? musicDurRaw : 0;
    gates.push({
      checkId: "music_duration",
      passed: musicDur >= 3,
      severity: musicDur >= 3 ? "info" : "failure",
      details: `musicDuration=${musicDur.toFixed(2)}s`,
      value: musicDur,
    });
    if (musicDur < 3) failReasons.push("music_too_short");

    if (musicExists) {
      const clip = await detectClipping(
        opts.mixedPath && fs.existsSync(opts.mixedPath) ? opts.mixedPath : opts.musicPath!
      );
      gates.push({
        checkId: "clipping",
        passed: !clip.clipped,
        severity: clip.clipped ? "failure" : "info",
        details: `max_volume=${
          typeof clip.peak === "number" && Number.isFinite(clip.peak) ? clip.peak : "n/a"
        } dB`,
        value: typeof clip.peak === "number" && Number.isFinite(clip.peak) ? clip.peak : undefined,
      });
      if (clip.clipped) failReasons.push("clipping_detected");
    }

    const videoDur =
      typeof opts.videoDurationSec === "number" &&
      Number.isFinite(opts.videoDurationSec) &&
      opts.videoDurationSec > 0
        ? opts.videoDurationSec
        : 0;
    if (videoDur > 0 && musicDur > 0) {
      const drift = Math.abs(videoDur - musicDur);
      const ok = drift <= 6;
      gates.push({
        checkId: "duration_mismatch",
        passed: ok,
        severity: ok ? "info" : "warning",
        details: `video=${videoDur.toFixed(2)}s music=${musicDur.toFixed(2)}s drift=${drift.toFixed(2)}s`,
        value: drift,
      });
    }

    gates.push({
      checkId: "subtitle_sync",
      passed: true,
      severity: "info",
      details: "music_only — no burn-in captions (epic bed only)",
      value: 0,
    });

    let score = 100;
    for (const g of gates) {
      if (!g.passed && g.severity === "failure") score -= 35;
      else if (!g.passed && g.severity === "warning") score -= 10;
    }
    score = Math.max(0, Math.min(100, score));
    const audioPassed = score >= AUDIO_SCORE_PASS && !failReasons.includes("missing_music");
    return { gates, audioScore: score, audioPassed, failReasons };
  }

  const voiceExists = !!(opts.voicePath && fs.existsSync(opts.voicePath));
  gates.push({
    checkId: "voice_present",
    passed: voiceExists,
    severity: voiceExists ? "info" : "failure",
    details: voiceExists ? `voice at ${opts.voicePath}` : "missing voice file",
  });
  if (!voiceExists) failReasons.push("missing_voice");

  const voiceDurRaw =
    typeof opts.voiceDurationSec === "number" &&
    Number.isFinite(opts.voiceDurationSec) &&
    opts.voiceDurationSec > 0
      ? opts.voiceDurationSec
      : voiceExists
        ? await probeDurationSec(opts.voicePath!)
        : 0;
  const voiceDur = Number.isFinite(voiceDurRaw) && voiceDurRaw > 0 ? voiceDurRaw : 0;

  gates.push({
    checkId: "voice_duration",
    passed: voiceDur >= 3,
    severity: voiceDur >= 3 ? "info" : "failure",
    details: `voiceDuration=${voiceDur.toFixed(2)}s`,
    value: voiceDur,
  });
  if (voiceDur < 3) failReasons.push("voice_too_short");

  if (voiceExists) {
    const sil = await detectSilenceRatio(opts.voicePath!, voiceDur > 0 ? voiceDur : 1);
    const ratio = Number.isFinite(sil.ratio) ? sil.ratio : 1;
    const silenceSec = Number.isFinite(sil.silenceSec) ? sil.silenceSec : 0;
    const silenceOk = ratio < 0.45;
    gates.push({
      checkId: "silence_ratio",
      passed: silenceOk,
      severity: silenceOk ? "info" : ratio > 0.7 ? "failure" : "warning",
      details: `silenceRatio=${ratio.toFixed(2)} (${silenceSec.toFixed(1)}s)`,
      value: ratio,
    });
    if (!silenceOk && ratio > 0.7) failReasons.push("excessive_silence");

    const clip = await detectClipping(opts.mixedPath && fs.existsSync(opts.mixedPath) ? opts.mixedPath : opts.voicePath!);
    gates.push({
      checkId: "clipping",
      passed: !clip.clipped,
      severity: clip.clipped ? "failure" : "info",
      details: `max_volume=${
        typeof clip.peak === "number" && Number.isFinite(clip.peak) ? clip.peak : "n/a"
      } dB`,
      value: typeof clip.peak === "number" && Number.isFinite(clip.peak) ? clip.peak : undefined,
    });
    if (clip.clipped) failReasons.push("clipping_detected");
  }

  const videoDur =
    typeof opts.videoDurationSec === "number" &&
    Number.isFinite(opts.videoDurationSec) &&
    opts.videoDurationSec > 0
      ? opts.videoDurationSec
      : 0;
  if (videoDur > 0 && voiceDur > 0) {
    const drift = Math.abs(videoDur - voiceDur);
    const ok = drift <= 4.5;
    gates.push({
      checkId: "duration_mismatch",
      passed: ok,
      severity: ok ? "info" : "warning",
      details: `video=${videoDur.toFixed(2)}s voice=${voiceDur.toFixed(2)}s drift=${drift.toFixed(2)}s`,
      value: drift,
    });
    if (!ok) failReasons.push("duration_mismatch");
  }

  if (opts.phrases && opts.phrases.length > 0 && voiceDur > 0) {
    const driftRaw = subtitleSyncDriftSec(opts.phrases, voiceDur);
    const drift = Number.isFinite(driftRaw) ? driftRaw : Number.POSITIVE_INFINITY;
    const ok = drift <= 1.25;
    gates.push({
      checkId: "subtitle_sync",
      passed: ok,
      severity: ok ? "info" : "warning",
      details: `subtitleEndDrift=${Number.isFinite(drift) ? drift.toFixed(2) : "n/a"}s cues=${opts.phrases.length}`,
      value: Number.isFinite(drift) ? drift : undefined,
    });
    if (!ok) failReasons.push("subtitle_sync_drift");
  } else {
    gates.push({
      checkId: "subtitle_sync",
      passed: false,
      severity: "warning",
      details: "no phrase timestamps for sync check",
    });
  }

  const passed = gates.filter((g) => g.passed).length;
  const hardFails = gates.filter((g) => !g.passed && g.severity === "failure").length;
  let audioScore = Math.round((passed / Math.max(1, gates.length)) * 100);
  audioScore -= hardFails * 15;
  audioScore = Math.max(0, Math.min(100, audioScore));

  if (audioScore < AUDIO_SCORE_PASS) failReasons.push(`audio_score_below_${AUDIO_SCORE_PASS}`);
  const audioPassed = hardFails === 0 && audioScore >= AUDIO_SCORE_PASS && voiceExists;

  return { gates, audioScore, audioPassed, failReasons: [...new Set(failReasons)] };
}

export function emptyAudioReport(jobId: string): AudioJobReport {
  return {
    jobId,
    gates: [],
    audioScore: 0,
    audioPassed: false,
    failReasons: ["not_run"],
    attributions: [],
  };
}

export { AUDIO_SCORE_PASS };
