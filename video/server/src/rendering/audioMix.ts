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
  // libass scales from a 384×288 script: FontSize 12 ≈ 34 px per VN glyph at 1080 wide and
  // MarginL/R 20 ≈ 56 px, so a SUBTITLE_BURN_IN_LINE_CHARS (26) line fits without re-wrapping.
  // FontSize 14 + MarginL/R 48 fit only ~20 chars and re-wrapped 36-char lines to 4 lines.
  return burnInSubtitleStyleAudioSafe({ fontSize: 12, marginV: 48, marginH: 20 });
}

export { buildAdvancedVoiceMusicMix, buildSimpleVoiceMusicMix };
