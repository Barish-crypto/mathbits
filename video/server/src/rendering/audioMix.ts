/**
 * Build FFmpeg filter_complex fragments for voice + BGM with optional ducking.
 * Voice = input 1, music = input 2 (after video at 0).
 */

export function buildVoiceMusicMixFilter(opts?: {
  musicVolume?: number;
  duckUnderVoice?: boolean;
}): string {
  const bedVol = Math.min(1, Math.max(0.02, opts?.musicVolume ?? 0.14));
  const duck = opts?.duckUnderVoice !== false;

  if (duck) {
    // asplit voice: one copy drives sidechain, one mixes — pad cannot be reused twice.
    return [
      `[1:a]aformat=sample_fmts=fltp:sample_rates=44100:channel_layouts=stereo,asplit=2[voz][sc]`,
      `[2:a]aformat=sample_fmts=fltp:sample_rates=44100:channel_layouts=stereo,volume=${bedVol.toFixed(3)}[bed]`,
      `[bed][sc]sidechaincompress=threshold=0.05:ratio=8:attack=20:release=250:makeup=1[ducked]`,
      `[voz][ducked]amix=inputs=2:duration=first:dropout_transition=2:normalize=0[aout]`,
    ].join(";");
  }

  return [
    `[1:a]aformat=sample_fmts=fltp:sample_rates=44100:channel_layouts=stereo,volume=1.0[voz]`,
    `[2:a]aformat=sample_fmts=fltp:sample_rates=44100:channel_layouts=stereo,volume=${bedVol.toFixed(3)}[bed]`,
    `[voz][bed]amix=inputs=2:duration=first:dropout_transition=2:normalize=0[aout]`,
  ].join(";");
}

/** Burn-in subtitle force_style — compact type, bottom-safe on 1080×1920. */
export function burnInSubtitleStyle(): string {
  return [
    "FontName=Arial",
    "FontSize=15",
    "PrimaryColour=&H00FFFFFF",
    "OutlineColour=&H80000000",
    "BackColour=&H80000000",
    "BorderStyle=3",
    "Outline=1",
    "Shadow=0",
    "Alignment=2",
    "MarginV=160",
    "MarginL=48",
    "MarginR=48",
  ].join(",");
}
