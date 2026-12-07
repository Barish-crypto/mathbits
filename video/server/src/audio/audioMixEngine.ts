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
  /**
   * Planned video timeline (sec). When voice is longer than this (render capped
   * at requested), atrrim + soft afade so -shortest does not hard-cut mid-word.
   */
  timelineSec?: number;
}

/** Max seconds the music bed may extend past a voice that is shorter than the timeline. */
export const MUSIC_TAIL_MAX_SEC = 1;

/**
 * Tail (sec) the bed may run past voice end when voice < timeline; 0 when not applicable.
 * Never extends to the full timeline — a short voice is fixed by TTS retry, not fake length.
 */
export function voiceMusicTailSec(voiceDurSec: number, timelineSec: number): number {
  if (!(Number.isFinite(voiceDurSec) && voiceDurSec > 1)) return 0;
  if (!(Number.isFinite(timelineSec) && timelineSec > 1)) return 0;
  const gap = timelineSec - voiceDurSec;
  if (gap <= 0.05) return 0;
  return Math.min(MUSIC_TAIL_MAX_SEC, gap);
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
  const timeline =
    typeof opts?.timelineSec === "number" &&
    Number.isFinite(opts.timelineSec) &&
    opts.timelineSec > 1
      ? opts.timelineSec
      : 0;
  // Soft-cap voice to video timeline when TTS mildly overshot (±1 gate still clips)
  const tail = voiceMusicTailSec(voiceDur, timeline);
  const voiceShort = tail > 0;
  const fitSec = voiceShort
    ? 0 // voice ends naturally — never fade/atrim a voice shorter than the timeline
    : timeline > 1 && voiceDur > timeline + 0.05
      ? timeline
      : timeline > 1
        ? Math.min(voiceDur || timeline, timeline)
        : 0;
  const fadeTail = Math.min(0.35, Math.max(0.12, fadeOut > 0 ? fadeOut * 0.5 : 0.25));
  // Voice shorter than timeline: bed may run at most MUSIC_TAIL_MAX_SEC past voice end
  // (inside the ±1s gate). Anything longer must come from a real TTS retry, not fake length.
  const mixEndSec = voiceShort ? voiceDur + tail : 0;

  const parts: string[] = [];
  if (fitSec > 1) {
    const fadeSt = Math.max(0, fitSec - fadeTail);
    parts.push(
      `[1:a]aformat=sample_fmts=fltp:sample_rates=44100:channel_layouts=stereo,volume=1.05,atrim=0:${fitSec.toFixed(3)},asetpts=PTS-STARTPTS,afade=t=out:st=${fadeSt.toFixed(3)}:d=${fadeTail.toFixed(3)},asplit=2[voz][sc]`
    );
  } else {
    parts.push(
      `[1:a]aformat=sample_fmts=fltp:sample_rates=44100:channel_layouts=stereo,volume=1.05,asplit=2[voz][sc]`
    );
  }
  const bedTrim = voiceShort
    ? `,atrim=0:${mixEndSec.toFixed(3)},asetpts=PTS-STARTPTS`
    : "";
  parts.push(
    `[2:a]aformat=sample_fmts=fltp:sample_rates=44100:channel_layouts=stereo,volume=${bedVol.toFixed(3)}${bedTrim}[bed0]`
  );
  // duration=longest only when the bed is capped to voice+tail above; else voice drives length.
  const amixDur = voiceShort ? "longest" : "first";

  if (duck) {
    parts.push(
      `[bed0][sc]sidechaincompress=threshold=0.022:ratio=14:attack=5:release=420:makeup=1:knee=2.5[ducked]`
    );
    parts.push(
      `[voz][ducked]amix=inputs=2:duration=${amixDur}:dropout_transition=2:normalize=0[mixed]`
    );
  } else {
    parts.push(
      `[voz][bed0]amix=inputs=2:duration=${amixDur}:dropout_transition=2:normalize=0[mixed]`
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
  const fadeAnchor = fitSec > 1 ? fitSec : voiceShort ? mixEndSec : voiceDur;
  if (fadeOut > 0 && fadeAnchor > fadeOut + 0.2 && !(fitSec > 1)) {
    const st = Math.max(0, fadeAnchor - fadeOut);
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
  const timeline =
    typeof opts?.timelineSec === "number" &&
    Number.isFinite(opts.timelineSec) &&
    opts.timelineSec > 1
      ? opts.timelineSec
      : 0;
  const voiceDurSimple =
    typeof opts?.voiceDurationSec === "number" &&
    Number.isFinite(opts.voiceDurationSec) &&
    opts.voiceDurationSec > 1
      ? opts.voiceDurationSec
      : 0;
  const tail = voiceMusicTailSec(voiceDurSimple, timeline);
  if (tail > 0) {
    // Voice shorter than timeline: bed runs at most MUSIC_TAIL_MAX_SEC past voice end.
    return [
      `[1:a]aformat=sample_fmts=fltp:sample_rates=44100:channel_layouts=stereo,volume=1.05[voz]`,
      `[2:a]aformat=sample_fmts=fltp:sample_rates=44100:channel_layouts=stereo,volume=${bedVol.toFixed(3)},atrim=0:${(voiceDurSimple + tail).toFixed(3)},asetpts=PTS-STARTPTS[bed]`,
      `[voz][bed]amix=inputs=2:duration=longest:dropout_transition=2:normalize=0[aout]`,
    ].join(";");
  }
  const voiceIn =
    timeline > 1
      ? `[1:a]aformat=sample_fmts=fltp:sample_rates=44100:channel_layouts=stereo,volume=1.05,atrim=0:${timeline.toFixed(3)},asetpts=PTS-STARTPTS,afade=t=out:st=${Math.max(0, timeline - 0.25).toFixed(3)}:d=0.25[voz]`
      : `[1:a]aformat=sample_fmts=fltp:sample_rates=44100:channel_layouts=stereo,volume=1.05[voz]`;
  return [
    voiceIn,
    `[2:a]aformat=sample_fmts=fltp:sample_rates=44100:channel_layouts=stereo,volume=${bedVol.toFixed(3)}[bed]`,
    `[voz][bed]amix=inputs=2:duration=first:dropout_transition=2:normalize=0[aout]`,
  ].join(";");
}

/** Burn-in style with VN-safe margins (safe zone above TikTok UI). */
export function burnInSubtitleStyleAudioSafe(opts?: {
  fontSize?: number;
  marginV?: number;
  marginH?: number;
}): string {
  const fontRaw = opts?.fontSize ?? 12;
  const marginRaw = opts?.marginV ?? 42;
  const marginHRaw = opts?.marginH ?? 48;
  const marginH =
    typeof marginHRaw === "number" && Number.isFinite(marginHRaw) && marginHRaw >= 0 ? Math.floor(marginHRaw) : 48;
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
    `MarginL=${marginH}`,
    `MarginR=${marginH}`,
  ].join(",");
}
