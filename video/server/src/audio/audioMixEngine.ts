/**
 * Voice-first mix: ducking, loudness normalize, limiter, fades (M14).
 */
import type { AudioMixReport } from "./types.js";

export interface MixOptions {
  musicVolume?: number;
  duckUnderVoice?: boolean;
  /** Target integrated loudness (LUFS). Default -14 for short-form. */
  targetLufs?: number;
  fadeInSec?: number;
  fadeOutSec?: number;
  /** True peak limiter ceiling (dBTP-ish via alimiter). */
  limit?: boolean;
  voiceDurationSec?: number;
}

/**
 * Build filter_complex: voice=1, music=2 → [aout]
 * Order: format → duck → amix → loudnorm → limiter → fades
 */
export function buildAdvancedVoiceMusicMix(opts?: MixOptions): {
  filterComplex: string;
  report: AudioMixReport;
} {
  // VP-42: quieter bed + aggressive duck so voice stays primary
  const bedVolRaw = opts?.musicVolume ?? 0.07;
  const bedVol = Math.min(
    1,
    Math.max(
      0.02,
      typeof bedVolRaw === "number" && Number.isFinite(bedVolRaw) ? bedVolRaw : 0.07
    )
  );
  const duck = opts?.duckUnderVoice !== false;
  const lufsRaw = opts?.targetLufs ?? -14;
  const targetLufs =
    typeof lufsRaw === "number" && Number.isFinite(lufsRaw) ? lufsRaw : -14;
  const fadeInRaw = opts?.fadeInSec ?? 0.15;
  const fadeOutRaw = opts?.fadeOutSec ?? 0.6;
  const fadeIn = Math.max(
    0,
    typeof fadeInRaw === "number" && Number.isFinite(fadeInRaw) ? fadeInRaw : 0.15
  );
  const fadeOut = Math.max(
    0,
    typeof fadeOutRaw === "number" && Number.isFinite(fadeOutRaw) ? fadeOutRaw : 0.6
  );
  const limit = opts?.limit !== false;
  const voiceDur =
    typeof opts?.voiceDurationSec === "number" &&
    Number.isFinite(opts.voiceDurationSec) &&
    opts.voiceDurationSec > 1
      ? opts.voiceDurationSec
      : 0;

  const parts: string[] = [];
  parts.push(
    `[1:a]aformat=sample_fmts=fltp:sample_rates=44100:channel_layouts=stereo,volume=1.05,asplit=2[voz][sc]`
  );
  parts.push(
    `[2:a]aformat=sample_fmts=fltp:sample_rates=44100:channel_layouts=stereo,volume=${bedVol.toFixed(3)}[bed0]`
  );

  if (duck) {
    parts.push(
      `[bed0][sc]sidechaincompress=threshold=0.022:ratio=14:attack=5:release=420:makeup=1:knee=2.5[ducked]`
    );
    parts.push(
      `[voz][ducked]amix=inputs=2:duration=first:dropout_transition=2:normalize=0[mixed]`
    );
  } else {
    parts.push(
      `[voz][bed0]amix=inputs=2:duration=first:dropout_transition=2:normalize=0[mixed]`
    );
  }

  // loudnorm (single-pass I=target) then soft limiter to prevent clipping
  let chain = `[mixed]loudnorm=I=${targetLufs}:TP=-1.5:LRA=11`;
  if (limit) {
    chain += `,alimiter=limit=0.95:attack=5:release=50`;
  }
  if (fadeIn > 0) {
    chain += `,afade=t=in:st=0:d=${fadeIn.toFixed(2)}`;
  }
  if (fadeOut > 0 && voiceDur > fadeOut + 0.2) {
    const st = Math.max(0, voiceDur - fadeOut);
    chain += `,afade=t=out:st=${st.toFixed(2)}:d=${fadeOut.toFixed(2)}`;
  }
  chain += `[aout]`;
  parts.push(chain);

  return {
    filterComplex: parts.join(";"),
    report: {
      ducked: duck,
      loudnormApplied: true,
      limiterApplied: limit,
      fadeInSec: fadeIn,
      fadeOutSec: fadeOut,
      targetLufs,
    },
  };
}

/** Simpler volume-only fallback when loudnorm/sidechain unavailable. */
export function buildSimpleVoiceMusicMix(opts?: MixOptions): string {
  const bedVolRaw = opts?.musicVolume ?? 0.07;
  const bedVol = Math.min(
    1,
    Math.max(
      0.02,
      typeof bedVolRaw === "number" && Number.isFinite(bedVolRaw) ? bedVolRaw : 0.07
    )
  );
  return [
    `[1:a]aformat=sample_fmts=fltp:sample_rates=44100:channel_layouts=stereo,volume=1.05[voz]`,
    `[2:a]aformat=sample_fmts=fltp:sample_rates=44100:channel_layouts=stereo,volume=${bedVol.toFixed(3)}[bed]`,
    `[voz][bed]amix=inputs=2:duration=first:dropout_transition=2:normalize=0[aout]`,
  ].join(";");
}

/** Burn-in style with VN-safe margins (safe zone above TikTok UI). */
export function burnInSubtitleStyleAudioSafe(opts?: {
  fontSize?: number;
  marginV?: number;
}): string {
  const fontRaw = opts?.fontSize ?? 12;
  const marginRaw = opts?.marginV ?? 42;
  const fontSize =
    typeof fontRaw === "number" && Number.isFinite(fontRaw) && fontRaw > 0
      ? Math.floor(fontRaw)
      : 12;
  const marginV =
    typeof marginRaw === "number" && Number.isFinite(marginRaw) && marginRaw >= 0
      ? Math.floor(marginRaw)
      : 42;
  return [
    "FontName=Arial",
    `FontSize=${fontSize}`,
    "PrimaryColour=&H00FFFFFF",
    "OutlineColour=&H80000000",
    "BackColour=&H80000000",
    "BorderStyle=3",
    "Outline=1",
    "Shadow=0",
    "Alignment=2",
    `MarginV=${marginV}`,
    "MarginL=48",
    "MarginR=48",
  ].join(",");
}
