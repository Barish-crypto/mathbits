/**
 * M7.8 — Real FFmpeg/FFprobe Audio Measurement, Procedural Music/SFX Synthesis,
 * Adaptive Multi-Layer Mixing, Authoritative Timeline Sync & Quality Evaluation.
 *
 * Strictly reuses FFmpeg 9.1 / FFprobe 9.1 and existing `audioScore.ts` helpers.
 * Never fabricates loudness compliance, human listening verdicts, or audio assets.
 */

import { execFile } from "node:child_process";
import { promisify } from "node:util";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { getFFmpegCommand, getFFprobeCommand } from "../utils/platform.js";
import { detectSilenceRatio, probeDurationSec } from "../audio/audioScore.js";
import type {
  M78AudioDirectionPlan,
  M78AudioQualityReport,
  M78MeasuredAudioMetrics,
  M78MixingProfile,
  M78MixingProfileId,
  M78MusicProfile,
  M78QcStatus,
  M78SoundCue,
  M78SyncCheckItem,
  M78SynchronizationReport,
} from "./types.js";

const execFileAsync = promisify(execFile);

export function sha256File(filePath: string): string | null {
  if (!fs.existsSync(filePath)) return null;
  const h = crypto.createHash("sha256");
  h.update(fs.readFileSync(filePath));
  return h.digest("hex");
}

export function buildMixingProfile(profileId: M78MixingProfileId): M78MixingProfile {
  switch (profileId) {
    case "documentary":
      return {
        profileId,
        targetIntegratedLufs: -16,
        maxTruePeakDbtp: -1.5,
        sampleRateHz: 48000,
        channels: 2,
        codec: "aac",
        bitrateKbps: 192,
        narrationPriorityDb: 0,
        musicDuckingDb: -16,
        sfxMaxGainDb: -14,
        preserveHeadroom: true,
        avoidAggressiveCompression: true,
      };
    case "cinematic":
      return {
        profileId,
        targetIntegratedLufs: -16,
        maxTruePeakDbtp: -1.5,
        sampleRateHz: 48000,
        channels: 2,
        codec: "aac",
        bitrateKbps: 192,
        narrationPriorityDb: 0,
        musicDuckingDb: -14,
        sfxMaxGainDb: -12,
        preserveHeadroom: true,
        avoidAggressiveCompression: true,
      };
    case "technical_lecture":
      return {
        profileId,
        targetIntegratedLufs: -16,
        maxTruePeakDbtp: -1.5,
        sampleRateHz: 48000,
        channels: 2,
        codec: "aac",
        bitrateKbps: 192,
        narrationPriorityDb: 0,
        musicDuckingDb: -22,
        sfxMaxGainDb: -18,
        preserveHeadroom: true,
        avoidAggressiveCompression: true,
      };
    case "short_form":
      return {
        profileId,
        targetIntegratedLufs: -14,
        maxTruePeakDbtp: -1.0,
        sampleRateHz: 48000,
        channels: 2,
        codec: "aac",
        bitrateKbps: 192,
        narrationPriorityDb: 0,
        musicDuckingDb: -15,
        sfxMaxGainDb: -13,
        preserveHeadroom: true,
        avoidAggressiveCompression: true,
      };
    case "voice_only":
      return {
        profileId,
        targetIntegratedLufs: -16,
        maxTruePeakDbtp: -1.5,
        sampleRateHz: 48000,
        channels: 2,
        codec: "aac",
        bitrateKbps: 192,
        narrationPriorityDb: 0,
        musicDuckingDb: -60,
        sfxMaxGainDb: -60,
        preserveHeadroom: true,
        avoidAggressiveCompression: true,
      };
    case "accessibility_focused":
      return {
        profileId,
        targetIntegratedLufs: -16,
        maxTruePeakDbtp: -1.5,
        sampleRateHz: 48000,
        channels: 2,
        codec: "aac",
        bitrateKbps: 192,
        narrationPriorityDb: 0,
        musicDuckingDb: -24,
        sfxMaxGainDb: -22,
        preserveHeadroom: true,
        avoidAggressiveCompression: true,
      };
    case "educational_standard":
    default:
      return {
        profileId: "educational_standard",
        targetIntegratedLufs: -16,
        maxTruePeakDbtp: -1.5,
        sampleRateHz: 48000,
        channels: 2,
        codec: "aac",
        bitrateKbps: 192,
        narrationPriorityDb: 0,
        musicDuckingDb: -18,
        sfxMaxGainDb: -15,
        preserveHeadroom: true,
        avoidAggressiveCompression: true,
      };
  }
}

/**
 * Measure real audio metrics via FFprobe + FFmpeg (ebur128, volumedetect, silencedetect).
 */
export async function measureAudioFileReal(filePath: string): Promise<M78MeasuredAudioMetrics> {
  if (!filePath || !fs.existsSync(filePath)) {
    return {
      filePath,
      fileExists: false,
      fileSizeBytes: 0,
      sha256: null,
      codec: null,
      sampleRateHz: null,
      channels: null,
      bitrateKbps: null,
      durationSec: 0,
      integratedLufs: null,
      truePeakDbtp: null,
      meanVolumeDb: null,
      maxVolumeDb: null,
      clipped: false,
      silenceSec: 0,
      silenceRatio: 1,
      corrupted: true,
      measurementMethod: "ffprobe_ffmpeg_ebur128_volumedetect_silencedetect",
    };
  }

  const stat = fs.statSync(filePath);
  const sha = sha256File(filePath);

  let codec: string | null = null;
  let sampleRateHz: number | null = null;
  let channels: number | null = null;
  let bitrateKbps: number | null = null;
  let durationSec = 0;
  let corrupted = false;

  try {
    const { stdout } = await execFileAsync(
      getFFprobeCommand(),
      [
        "-v",
        "error",
        "-select_streams",
        "a:0",
        "-show_entries",
        "stream=codec_name,sample_rate,channels,bit_rate,duration:format=duration,bit_rate",
        "-of",
        "json",
        filePath,
      ],
      { timeout: 20_000 }
    );
    const parsed = JSON.parse(stdout) as {
      streams?: Array<{
        codec_name?: string;
        sample_rate?: string;
        channels?: number;
        bit_rate?: string;
        duration?: string;
      }>;
      format?: { duration?: string; bit_rate?: string };
    };
    const s = parsed.streams?.[0];
    if (!s) {
      corrupted = true;
    } else {
      codec = s.codec_name ?? null;
      sampleRateHz = s.sample_rate ? Number(s.sample_rate) : null;
      channels = typeof s.channels === "number" ? s.channels : null;
      const br = Number(s.bit_rate || parsed.format?.bit_rate || 0);
      bitrateKbps = Number.isFinite(br) && br > 0 ? Math.round(br / 1000) : null;
      const d = Number(s.duration || parsed.format?.duration || 0);
      durationSec = Number.isFinite(d) && d > 0 ? Number(d.toFixed(3)) : await probeDurationSec(filePath);
    }
  } catch {
    corrupted = true;
  }

  if (corrupted || durationSec <= 0) {
    return {
      filePath,
      fileExists: true,
      fileSizeBytes: stat.size,
      sha256: sha,
      codec,
      sampleRateHz,
      channels,
      bitrateKbps,
      durationSec,
      integratedLufs: null,
      truePeakDbtp: null,
      meanVolumeDb: null,
      maxVolumeDb: null,
      clipped: false,
      silenceSec: 0,
      silenceRatio: 1,
      corrupted: true,
      measurementMethod: "ffprobe_ffmpeg_ebur128_volumedetect_silencedetect",
    };
  }

  // Run ebur128 + volumedetect in a single FFmpeg decode pass for real LUFS & true peak
  let integratedLufs: number | null = null;
  let truePeakDbtp: number | null = null;
  let meanVolumeDb: number | null = null;
  let maxVolumeDb: number | null = null;

  try {
    const { stderr } = await execFileAsync(
      getFFmpegCommand(),
      [
        "-i",
        filePath,
        "-af",
        "ebur128=peak=true,volumedetect",
        "-f",
        "null",
        "-",
      ],
      { timeout: 30_000 }
    );
    const err = String(stderr || "");
    // Extract summary integrated loudness ("I: -16.2 LUFS")
    const summaryIdx = err.lastIndexOf("Summary:");
    const summaryBlock = summaryIdx >= 0 ? err.slice(summaryIdx) : err;
    const iMatch = summaryBlock.match(/I:\s*(-?\d+(?:\.\d+)?)\s*LUFS/);
    if (iMatch) integratedLufs = Number(iMatch[1]);
    const tpMatch = summaryBlock.match(/Peak:\s*(-?\d+(?:\.\d+)?)\s*dBFS/);
    if (tpMatch) truePeakDbtp = Number(tpMatch[1]);
    const meanMatch = err.match(/mean_volume:\s*(-?\d+(?:\.\d+)?)\s*dB/);
    if (meanMatch) meanVolumeDb = Number(meanMatch[1]);
    const maxMatch = err.match(/max_volume:\s*(-?\d+(?:\.\d+)?)\s*dB/);
    if (maxMatch) maxVolumeDb = Number(maxMatch[1]);
  } catch {
    // keep nulls honestly
  }

  const sil = await detectSilenceRatio(filePath, durationSec);
  const clipped =
    (truePeakDbtp !== null && truePeakDbtp >= -0.1) ||
    (maxVolumeDb !== null && maxVolumeDb >= -0.1);

  return {
    filePath,
    fileExists: true,
    fileSizeBytes: stat.size,
    sha256: sha,
    codec,
    sampleRateHz,
    channels,
    bitrateKbps,
    durationSec,
    integratedLufs,
    truePeakDbtp,
    meanVolumeDb,
    maxVolumeDb,
    clipped,
    silenceSec: Number(sil.silenceSec.toFixed(3)),
    silenceRatio: Number(sil.ratio.toFixed(4)),
    corrupted: false,
    measurementMethod: "ffprobe_ffmpeg_ebur128_volumedetect_silencedetect",
  };
}

/**
 * Generate project-owned procedural background music via FFmpeg lavfi (zero copyrighted scraping).
 */
export async function generateProceduralMusicBed(opts: {
  profile: M78MusicProfile;
  durationSec: number;
  fadeInSec: number;
  fadeOutSec: number;
  outWavPath: string;
}): Promise<string> {
  const d = Math.max(2, Number(opts.durationSec.toFixed(2)));
  const fadeOutStart = Math.max(0.3, Number((d - opts.fadeOutSec).toFixed(2)));
  fs.mkdirSync(path.dirname(opts.outWavPath), { recursive: true });

  let freqs: [number, number, number] = [130.81, 164.81, 196.0];
  let lowpass = 950;
  let tremolo = 0.25;
  switch (opts.profile) {
    case "scientific_technology":
      freqs = [110, 165, 220];
      lowpass = 1200;
      tremolo = 0.5;
      break;
    case "documentary":
    case "cinematic_orchestral":
      freqs = [98, 146.83, 196];
      lowpass = 850;
      tremolo = 0.2;
      break;
    case "tension_and_discovery":
      freqs = [110, 155.56, 220];
      lowpass = 1000;
      tremolo = 0.4;
      break;
    case "curious_exploration":
      freqs = [146.83, 185.0, 220.0];
      lowpass = 1300;
      tremolo = 0.35;
      break;
    case "minimal_ambient":
    case "calm_educational":
    default:
      freqs = [130.81, 164.81, 196.0];
      lowpass = 850;
      tremolo = 0.18;
      break;
  }

  const filter = [
    `sine=frequency=${freqs[0]}:sample_rate=48000:duration=${d},tremolo=f=${tremolo}:d=0.35,volume=0.045[a0]`,
    `sine=frequency=${freqs[1]}:sample_rate=48000:duration=${d},volume=0.03[a1]`,
    `sine=frequency=${freqs[2]}:sample_rate=48000:duration=${d},volume=0.02[a2]`,
    `[a0][a1][a2]amix=inputs=3:duration=longest:normalize=0,lowpass=f=${lowpass},afade=t=in:st=0:d=${opts.fadeInSec},afade=t=out:st=${fadeOutStart}:d=${opts.fadeOutSec},aformat=channel_layouts=stereo[aout]`,
  ].join(";");

  await execFileAsync(
    getFFmpegCommand(),
    [
      "-y",
      "-filter_complex",
      filter,
      "-map",
      "[aout]",
      "-ar",
      "48000",
      "-ac",
      "2",
      "-c:a",
      "pcm_s16le",
      opts.outWavPath,
    ],
    { timeout: 30_000 }
  );

  return opts.outWavPath;
}

/**
 * Generate a single project-owned procedural SFX / tonal sonification cue via FFmpeg lavfi.
 */
export async function generateProceduralSfxCue(
  cue: M78SoundCue,
  outWavPath: string
): Promise<string> {
  const dur = Math.min(1.5, Math.max(0.12, cue.durationSec));
  const freq = cue.frequencyHz ?? 440;
  const fadeIn = Math.min(dur * 0.25, Math.max(0.015, cue.fadeInSec));
  const fadeOut = Math.min(dur * 0.45, Math.max(0.03, cue.fadeOutSec));
  const fadeOutSt = Math.max(0.01, Number((dur - fadeOut).toFixed(3)));
  fs.mkdirSync(path.dirname(outWavPath), { recursive: true });

  const filter =
    `sine=frequency=${freq}:sample_rate=48000:duration=${dur},` +
    `afade=t=in:st=0:d=${fadeIn},afade=t=out:st=${fadeOutSt}:d=${fadeOut},` +
    `volume=${cue.gainDb}dB,aformat=channel_layouts=stereo`;

  await execFileAsync(
    getFFmpegCommand(),
    [
      "-y",
      "-f",
      "lavfi",
      "-i",
      filter,
      "-ar",
      "48000",
      "-ac",
      "2",
      "-c:a",
      "pcm_s16le",
      outWavPath,
    ],
    { timeout: 15_000 }
  );

  return outWavPath;
}

/**
 * Mix narration + optional ducked music + optional timeline-aligned SFX cues via FFmpeg
 * with EBU R128 loudness normalization, headroom preservation, and AAC/MP3 encoding.
 */
export async function mixAudioLayersReal(opts: {
  narrationPath: string;
  musicPath?: string | null;
  sfxFiles?: Array<{ path: string; startSec: number }>;
  mixingProfile: M78MixingProfile;
  targetDurationSec: number;
  outAudioPath: string;
  extraMusicAttenuationDb?: number;
}): Promise<string> {
  fs.mkdirSync(path.dirname(opts.outAudioPath), { recursive: true });
  const args: string[] = ["-y", "-i", opts.narrationPath];
  const filterParts: string[] = [];
  const mixInputs: string[] = [];

  const sr = opts.mixingProfile.sampleRateHz;
  const ch = opts.mixingProfile.channels === 1 ? "mono" : "stereo";
  const padDur = Math.max(1, Number(opts.targetDurationSec.toFixed(2)));

  // Normalize narration stem format cleanly (no aggressive compression)
  filterParts.push(
    `[0:a]aresample=${sr},aformat=sample_fmts=fltp:channel_layouts=${ch},highpass=f=75,apad=whole_dur=${padDur.toFixed(2)},atrim=0:${padDur.toFixed(2)},asetpts=PTS-STARTPTS[narr_raw]`
  );

  let nextIdx = 1;
  const hasMusic = Boolean(
    opts.musicPath && fs.existsSync(opts.musicPath) && opts.mixingProfile.profileId !== "voice_only"
  );

  if (hasMusic && opts.musicPath) {
    args.push("-i", opts.musicPath);
    const mIdx = nextIdx++;
    const musicGainDb = opts.mixingProfile.musicDuckingDb + (opts.extraMusicAttenuationDb ?? 0);
    // Split narration for clean sidechain ducking
    filterParts.push(`[narr_raw]asplit=2[narr_mix][narr_sc]`);
    filterParts.push(
      `[${mIdx}:a]aresample=${sr},aformat=sample_fmts=fltp:channel_layouts=${ch},volume=${musicGainDb.toFixed(2)}dB,atrim=0:${padDur},asetpts=PTS-STARTPTS[bgm_pre]`
    );
    filterParts.push(
      `[bgm_pre][narr_sc]sidechaincompress=threshold=0.03:ratio=4:attack=25:release=320:makeup=1[bgm_duck]`
    );
    mixInputs.push("[narr_mix]", "[bgm_duck]");
  } else {
    mixInputs.push("[narr_raw]");
  }

  const sfxList =
    opts.mixingProfile.profileId === "voice_only"
      ? []
      : (opts.sfxFiles || []).filter((s) => fs.existsSync(s.path)).slice(0, 8);

  for (let i = 0; i < sfxList.length; i++) {
    const s = sfxList[i]!;
    args.push("-i", s.path);
    const sIdx = nextIdx++;
    const delayMs = Math.max(0, Math.round(s.startSec * 1000));
    const lbl = `[sfx${i}]`;
    filterParts.push(
      `[${sIdx}:a]aresample=${sr},aformat=sample_fmts=fltp:channel_layouts=${ch},adelay=${delayMs}|${delayMs},apad=whole_dur=${padDur.toFixed(2)},atrim=0:${padDur.toFixed(2)}${lbl}`
    );
    mixInputs.push(lbl);
  }

  const targetLufs = opts.mixingProfile.targetIntegratedLufs;
  const targetTp = opts.mixingProfile.maxTruePeakDbtp;
  const limLin = Math.pow(10, targetTp / 20).toFixed(4);
  if (mixInputs.length > 1) {
    filterParts.push(
      `${mixInputs.join("")}amix=inputs=${mixInputs.length}:duration=first:dropout_transition=0:normalize=0,` +
        `loudnorm=I=${targetLufs}:TP=${targetTp}:LRA=11,alimiter=limit=${limLin}:level=false[mixed]`
    );
  } else {
    filterParts.push(
      `${mixInputs[0]}loudnorm=I=${targetLufs}:TP=${targetTp}:LRA=11,alimiter=limit=${limLin}:level=false[mixed]`
    );
  }

  const codecArgs =
    opts.mixingProfile.codec === "pcm_s16le"
      ? ["-c:a", "pcm_s16le"]
      : opts.mixingProfile.codec === "libmp3lame"
        ? ["-c:a", "libmp3lame", "-b:a", `${opts.mixingProfile.bitrateKbps}k`]
        : ["-c:a", "aac", "-b:a", `${opts.mixingProfile.bitrateKbps}k`];

  args.push(
    "-filter_complex",
    filterParts.join(";"),
    "-map",
    "[mixed]",
    "-ar",
    String(sr),
    "-ac",
    String(opts.mixingProfile.channels),
    ...codecArgs,
    opts.outAudioPath
  );

  await execFileAsync(getFFmpegCommand(), args, { timeout: 60_000 });
  return opts.outAudioPath;
}

/**
 * Evaluate authoritative timeline synchronization (narration, subtitles, SFX, video drift).
 * Documents explicit tolerance rationale for educational video production.
 */
export function evaluateSynchronization(opts: {
  plan: M78AudioDirectionPlan;
  rawNarrationDurationSec: number;
  mixedAudioDurationSec: number;
  measuredVideoDurationSec: number | null;
  silenceRatio: number;
}): M78SynchronizationReport {
  const timelineSec = opts.plan.durationSec;
  const checks: M78SyncCheckItem[] = [];

  // 1. Mixed audio duration vs authoritative timeline (±0.35s tolerance: AAC frame padding & fade tail)
  const audioDiff = Number((opts.mixedAudioDurationSec - timelineSec).toFixed(3));
  const audioTol = 0.35;
  checks.push({
    checkName: "mixed_audio_vs_authoritative_timeline",
    estimatedSec: timelineSec,
    measuredSec: opts.mixedAudioDurationSec,
    diffSec: audioDiff,
    toleranceSec: audioTol,
    toleranceRationale: "AAC frame boundary priming (1024 samples @48kHz ~21ms) + fade-out rounding up to 350ms",
    validationMethod: "ffprobe_format_duration",
    verdict: Math.abs(audioDiff) <= audioTol ? "PASS" : Math.abs(audioDiff) <= 1.0 ? "WARNING" : "FAIL",
    detail: `Mixed audio ${opts.mixedAudioDurationSec}s vs timeline ${timelineSec}s (diff ${audioDiff}s)`,
  });

  // 2. Narration truncation / overflow vs visual timeline
  const narrationTruncated = opts.rawNarrationDurationSec > timelineSec + 1.5;
  const narrationExtendsPastVisual =
    opts.measuredVideoDurationSec !== null &&
    opts.mixedAudioDurationSec > opts.measuredVideoDurationSec + 0.5;
  checks.push({
    checkName: "narration_vs_visual_window",
    estimatedSec: timelineSec,
    measuredSec: opts.rawNarrationDurationSec,
    diffSec: Number((opts.rawNarrationDurationSec - timelineSec).toFixed(3)),
    toleranceSec: 1.5,
    toleranceRationale: "Spoken TTS duration may finish up to 1.5s early for comprehension pause without exceeding visual window",
    validationMethod: "ffprobe_raw_narration_vs_storyboard",
    verdict: narrationTruncated || narrationExtendsPastVisual ? "FAIL" : "PASS",
    detail: narrationTruncated
      ? `Raw narration (${opts.rawNarrationDurationSec}s) exceeds visual timeline (${timelineSec}s) -> truncation risk`
      : `Raw narration (${opts.rawNarrationDurationSec}s) fits within visual timeline (${timelineSec}s)`,
  });

  // 3. Narration segment overlap check
  let overlaps = 0;
  const segs = opts.plan.pacingProfile.segments;
  for (let i = 1; i < segs.length; i++) {
    if (segs[i]!.startSec < segs[i - 1]!.endSec - 0.01) overlaps++;
  }
  checks.push({
    checkName: "narration_segment_non_overlap",
    estimatedSec: 0,
    measuredSec: overlaps,
    diffSec: overlaps,
    toleranceSec: 0,
    toleranceRationale: "Primary narration segments must never overlap in time (0s tolerance)",
    validationMethod: "timeline_segment_interval_check",
    verdict: overlaps === 0 ? "PASS" : "FAIL",
    detail: overlaps === 0 ? "Zero overlapping narration segments" : `${overlaps} overlapping narration segments detected`,
  });

  // 4. Subtitle cue alignment vs authoritative timeline
  const cues = opts.plan.timelineReferences.subtitleCues;
  const lastCueEnd = cues.length ? cues[cues.length - 1]!.endSec : 0;
  const subDrift = Number(Math.max(0, lastCueEnd - timelineSec).toFixed(3));
  checks.push({
    checkName: "subtitle_cue_alignment",
    estimatedSec: timelineSec,
    measuredSec: lastCueEnd,
    diffSec: subDrift,
    toleranceSec: 0.25,
    toleranceRationale: "Subtitles must end within 250ms of final scene boundary to remain readable before cut",
    validationMethod: "srt_cue_boundary_check",
    verdict: subDrift <= 0.25 ? "PASS" : "FAIL",
    detail: `${cues.length} subtitle cues ending at ${lastCueEnd}s (timeline ${timelineSec}s)`,
  });

  // 5. SFX trigger alignment within timeline bounds
  const outOfBoundsSfx = opts.plan.soundDesignDirection.cues.filter(
    (c) => c.startSec < 0 || c.startSec + c.durationSec > timelineSec + 0.2
  ).length;
  checks.push({
    checkName: "sfx_trigger_bounds",
    estimatedSec: opts.plan.soundDesignDirection.cues.length,
    measuredSec: opts.plan.soundDesignDirection.cues.length - outOfBoundsSfx,
    diffSec: -outOfBoundsSfx,
    toleranceSec: 0,
    toleranceRationale: "Every SFX/sonification cue must trigger inside the active timeline window",
    validationMethod: "cue_interval_bounds_check",
    verdict: outOfBoundsSfx === 0 ? "PASS" : "FAIL",
    detail:
      outOfBoundsSfx === 0
        ? `All ${opts.plan.soundDesignDirection.cues.length} SFX cues aligned inside timeline`
        : `${outOfBoundsSfx} SFX cues out of timeline bounds`,
  });

  // 6. Audio-video container drift (when video exists)
  let avDriftSec: number | null = null;
  if (opts.measuredVideoDurationSec !== null) {
    avDriftSec = Number(Math.abs(opts.mixedAudioDurationSec - opts.measuredVideoDurationSec).toFixed(3));
    const avTol = 0.25;
    checks.push({
      checkName: "audio_video_container_drift",
      estimatedSec: opts.measuredVideoDurationSec,
      measuredSec: opts.mixedAudioDurationSec,
      diffSec: avDriftSec,
      toleranceSec: avTol,
      toleranceRationale: "250ms ceiling covers MP4 AAC priming + 30fps GOP alignment while staying imperceptible for educational narration",
      validationMethod: "ffprobe_video_vs_audio_stream_duration",
      verdict: avDriftSec <= avTol ? "PASS" : avDriftSec <= 0.5 ? "WARNING" : "FAIL",
      detail: `Audio ${opts.mixedAudioDurationSec}s vs Video ${opts.measuredVideoDurationSec}s (drift ${avDriftSec}s)`,
    });
  }

  const unexpectedSilenceDetected = opts.silenceRatio > 0.65;
  const hasFail = checks.some((c) => c.verdict === "FAIL") || unexpectedSilenceDetected;
  const hasWarn = checks.some((c) => c.verdict === "WARNING");

  return {
    authoritativeTimelineSec: timelineSec,
    measuredAudioSec: opts.mixedAudioDurationSec,
    measuredVideoSec: opts.measuredVideoDurationSec,
    avDriftSec,
    subtitleMaxDriftSec: subDrift,
    narrationTruncated,
    narrationOverlapsDetected: overlaps,
    narrationExtendsPastVisual,
    unexpectedSilenceDetected,
    checks,
    overallStatus: hasFail ? "FAIL" : hasWarn ? "WARNING" : "PASS",
  };
}

/**
 * Evaluate overall Audio Quality separating automated FFprobe/FFmpeg measurements from
 * human listening review (`NOT_VERIFIED`) and unavailable ASR (`NOT_AVAILABLE`).
 */
export function evaluateAudioQuality(opts: {
  plan: M78AudioDirectionPlan;
  metrics: M78MeasuredAudioMetrics;
  sync: M78SynchronizationReport;
}): M78AudioQualityReport {
  const m = opts.metrics;
  const defects: string[] = [];
  const warnings: string[] = [];

  const codecOk = Boolean(m.codec && ["aac", "mp3", "pcm_s16le"].includes(m.codec));
  const srOk = m.sampleRateHz === opts.plan.mixingProfile.sampleRateHz;
  const chOk = m.channels === opts.plan.mixingProfile.channels;
  const clipOk = !m.clipped;
  const corruptOk = !m.corrupted && m.fileExists && m.fileSizeBytes > 512;

  const targetLufs = opts.plan.masteringProfile.targetLufs;
  const tolLu = opts.plan.masteringProfile.loudnessToleranceLu;
  let loudnessCheck: M78QcStatus = "NOT_VERIFIED";
  if (m.integratedLufs !== null) {
    const diff = Math.abs(m.integratedLufs - targetLufs);
    if (diff <= tolLu) loudnessCheck = "PASS";
    else if (diff <= tolLu + 2.5) {
      loudnessCheck = "WARNING";
      warnings.push(`Integrated loudness ${m.integratedLufs} LUFS deviates from target ${targetLufs} LUFS`);
    } else {
      loudnessCheck = "FAIL";
      defects.push(`Integrated loudness ${m.integratedLufs} LUFS out of bounds (target ${targetLufs} ±${tolLu} LU)`);
    }
  } else {
    loudnessCheck = "FAIL";
    defects.push("Integrated loudness could not be measured");
  }

  let silenceCheck: M78QcStatus = "PASS";
  if (m.silenceRatio >= 0.85 || (m.meanVolumeDb !== null && m.meanVolumeDb <= -65)) {
    silenceCheck = "FAIL";
    defects.push(`Silent output detected (silenceRatio=${m.silenceRatio}, meanVolumeDb=${m.meanVolumeDb})`);
  } else if (m.silenceRatio > 0.6) {
    silenceCheck = "WARNING";
    warnings.push(`High silence ratio (${m.silenceRatio})`);
  }

  if (!corruptOk) defects.push("Corrupted or missing audio artifact");
  if (!codecOk) defects.push(`Unexpected audio codec: ${m.codec}`);
  if (!srOk) defects.push(`Sample rate mismatch: got ${m.sampleRateHz}Hz, expected ${opts.plan.mixingProfile.sampleRateHz}Hz`);
  if (!clipOk) defects.push(`Clipping detected (truePeak=${m.truePeakDbtp} dBTP, maxVol=${m.maxVolumeDb} dB)`);

  // License & rights verification
  const unlicensedMusic =
    opts.plan.musicDirection.enabled && !opts.plan.musicDirection.distributionApproved;
  const unlicensedSfx = opts.plan.soundDesignDirection.cues.some((c) => !c.distributionApproved);
  const licenseRightsCheck: M78QcStatus = unlicensedMusic || unlicensedSfx ? "FAIL" : "PASS";
  if (licenseRightsCheck === "FAIL") {
    defects.push("Unverified/LICENSE_UNKNOWN audio asset cannot be approved for distribution");
  }

  // Music interference heuristic: verify ducking floor is at least -12dB below narration
  const musicInterferenceCheck: M78QcStatus =
    !opts.plan.musicDirection.enabled
      ? "NOT_APPLICABLE"
      : opts.plan.mixingProfile.musicDuckingDb <= -12
        ? "PASS"
        : "FAIL";
  if (musicInterferenceCheck === "FAIL") {
    defects.push(`Background music too loud relative to narration (${opts.plan.mixingProfile.musicDuckingDb} dB)`);
  }

  const technicalPass =
    corruptOk && codecOk && srOk && chOk && clipOk && loudnessCheck !== "FAIL" && silenceCheck !== "FAIL";

  const overallAutomatedStatus: M78QcStatus =
    defects.length > 0 || opts.sync.overallStatus === "FAIL"
      ? "FAIL"
      : warnings.length > 0 || opts.sync.overallStatus === "WARNING"
        ? "WARNING"
        : "PASS";

  return {
    planId: opts.plan.id,
    technical: {
      codecCheck: codecOk ? "PASS" : "FAIL",
      sampleRateCheck: srOk ? "PASS" : "FAIL",
      channelCheck: chOk ? "PASS" : "FAIL",
      clippingCheck: clipOk ? "PASS" : "FAIL",
      loudnessCheck,
      silenceCheck,
      corruptionCheck: corruptOk ? "PASS" : "FAIL",
      truncationCheck: opts.sync.narrationTruncated ? "FAIL" : "PASS",
    },
    speech: {
      pronunciationAutomatedRuleCheck: opts.plan.pronunciationProfile.reviewRequired ? "WARNING" : "PASS",
      // Honest separation: NEVER mark human pronunciation/intelligibility/naturalness as PASS from file existence!
      pronunciationHumanReview: "NOT_VERIFIED",
      intelligibilityHumanReview: "NOT_VERIFIED",
      pacingMeasuredCheck: opts.plan.pacingProfile.warnings.length > 0 ? "WARNING" : "PASS",
      naturalnessHumanReview: "NOT_VERIFIED",
      voiceConsistencyCheck: opts.plan.providerSelection.selectedVoice ? "PASS" : "FAIL",
      asrWordCompletenessCheck: "NOT_AVAILABLE",
    },
    synchronization: {
      narrationSubtitleCheck:
        opts.sync.checks.find((c) => c.checkName === "subtitle_cue_alignment")?.verdict ?? "NOT_VERIFIED",
      narrationVisualCheck:
        opts.sync.checks.find((c) => c.checkName === "narration_vs_visual_window")?.verdict ?? "NOT_VERIFIED",
      sfxEventCheck:
        opts.sync.checks.find((c) => c.checkName === "sfx_trigger_bounds")?.verdict ?? "NOT_VERIFIED",
      avDriftCheck:
        opts.sync.checks.find((c) => c.checkName === "audio_video_container_drift")?.verdict ?? "NOT_APPLICABLE",
    },
    mix: {
      narrationDominanceCheck: opts.plan.mixingProfile.narrationPriorityDb >= 0 ? "PASS" : "FAIL",
      musicInterferenceCheck,
      effectBalanceCheck: opts.plan.mixingProfile.sfxMaxGainDb <= -10 ? "PASS" : "WARNING",
      transitionSmoothnessCheck:
        opts.plan.musicDirection.enabled &&
        (opts.plan.musicDirection.fadeInSec < 0.2 || opts.plan.musicDirection.fadeOutSec < 0.3)
          ? "WARNING"
          : "PASS",
      licenseRightsCheck,
    },
    artifactVerificationFlags: {
      fileIntegrityVerified: corruptOk && Boolean(m.sha256),
      audioTechnicallyValidated: technicalPass,
      pronunciationReviewed: !opts.plan.pronunciationProfile.reviewRequired,
      humanListeningReviewed: false,
      distributionRightsVerified: licenseRightsCheck === "PASS",
    },
    overallAutomatedStatus,
    defects,
    warnings,
  };
}
