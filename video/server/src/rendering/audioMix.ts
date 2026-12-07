/**
 * Build FFmpeg filter_complex fragments for voice + BGM with optional ducking.
 * Voice = input 1, music = input 2 (after video at 0).
 * M14: prefers advanced loudnorm/limiter mix; keeps legacy ducking API.
 */
import {
  buildAdvancedVoiceMusicMix,
  buildSimpleVoiceMusicMix,
  burnInSubtitleStyleAudioSafe,
} from "../audio/audioMixEngine.js";

export function buildVoiceMusicMixFilter(opts?: {
  musicVolume?: number;
  duckUnderVoice?: boolean;
  targetLufs?: number;
  fadeInSec?: number;
  fadeOutSec?: number;
  voiceDurationSec?: number;
  timelineSec?: number;
  advanced?: boolean;
}): string {
  if (opts?.advanced === false) {
    return buildSimpleVoiceMusicMix(opts);
  }
  // Prefer advanced voice-first mix (duck + loudnorm + limiter + fades)
  try {
    return buildAdvancedVoiceMusicMix(opts).filterComplex;
  } catch {
    return buildSimpleVoiceMusicMix(opts);
  }
}

/** Burn-in subtitle force_style — VN-safe margins, flush bottom on 1080×1920. */
export function burnInSubtitleStyle(): string {
  // VP-90: slightly larger type for 9:16 readability; keep bottom safe margin
  return burnInSubtitleStyleAudioSafe({ fontSize: 14, marginV: 48 });
}

export { buildAdvancedVoiceMusicMix, buildSimpleVoiceMusicMix };
