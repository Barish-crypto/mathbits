/** Audio Intelligence Engine — shared types (M14). */

export type VoicePersona = "warm_female" | "clear_male" | "neutral";
export type ContentAudioMood =
  | "tech_focus"
  | "curious_learn"
  | "product_bright"
  | "calm_facts"
  | "energetic_hook"
  | "epic_trend";

/** Free-produce audio: music-only (no TTS) is the default product direction. */
export type FreeAudioMode = "music_only" | "voice";

export type AudioAssetKind = "voice" | "music" | "sfx";

export interface AudioAttribution {
  provider: string;
  title?: string;
  author?: string;
  sourceUrl?: string;
  license: string;
  licenseUrl?: string;
  commercialUse: boolean;
  fetchedAt: string;
}

export interface WordTimestamp {
  word: string;
  startSec: number;
  endSec: number;
}

export interface PhraseTimestamp {
  text: string;
  startSec: number;
  endSec: number;
  words?: WordTimestamp[];
}

export interface VoicePlan {
  language: string;
  persona: VoicePersona;
  voiceId: string;
  providerPreference: string[];
  ratePercent: number; // edge-tts rate, e.g. -5 .. +10
  pitchHz?: number;
  mood: ContentAudioMood;
  insertPauses: boolean;
  emphasisHints: string[];
  spokenText: string;
  /** Text prepared for TTS (pronunciation expansions). */
  ttsText: string;
}

export interface MusicPlan {
  mood: ContentAudioMood;
  bedStyle: "soft_pad" | "pulse_tech" | "warm_pluck" | "ambient_learn";
  targetDurationSec: number;
  bedVolume: number;
  duckUnderVoice: boolean;
}

export interface SfxPlan {
  atSec: number;
  kind: "whoosh" | "click" | "chime" | "none";
  durationSec: number;
}

export interface VoiceRenderResult {
  localPath: string;
  provider: string;
  voiceId: string;
  durationSec: number;
  phrases: PhraseTimestamp[];
  words: WordTimestamp[];
  attribution: AudioAttribution;
}

export interface MusicRenderResult {
  localPath: string;
  provider: string;
  durationSec: number;
  attribution: AudioAttribution;
  mood: ContentAudioMood;
}

export interface AudioMixReport {
  ducked: boolean;
  loudnormApplied: boolean;
  limiterApplied: boolean;
  fadeInSec: number;
  fadeOutSec: number;
  targetLufs: number;
}

export interface AudioQualityGate {
  checkId: string;
  passed: boolean;
  severity: "info" | "warning" | "failure";
  details: string;
  value?: number;
}

export interface AudioJobReport {
  jobId: string;
  voice?: VoiceRenderResult;
  music?: MusicRenderResult;
  mix?: AudioMixReport;
  gates: AudioQualityGate[];
  audioScore: number;
  audioPassed: boolean;
  failReasons: string[];
  attributions: AudioAttribution[];
}

/** Minimum audio score for production success. */
export const AUDIO_SCORE_PASS = 60;
