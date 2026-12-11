import type { KenBurnsMotion, OverlayStyle, SafeZoneSpec, SceneTransition } from "../visual/types.js";
export type DirectedSequence = { shots?: unknown[]; [key: string]: unknown };

export interface RenderScene {
  sceneNumber: number;
  type: "image" | "video" | "mixed";
  mediaPath: string;
  durationSec: number;
  transition?: SceneTransition | "fade" | "none";
  /** Ken Burns camera move — solid stills without motion score poorly. */
  kenBurns?: KenBurnsMotion;
  overlayText?: string;
  overlayStyle?: OverlayStyle;
  safeZone?: SafeZoneSpec;
}

export interface RenderAudio {
  voiceoverPath?: string;
  musicPath?: string;
  /** Bed level before ducking (0–1). Default ~0.07 (voice-first). */
  musicVolume?: number;
  /** Duck BGM under voice via sidechaincompress (falls back to volume mix). */
  duckUnderVoice?: boolean;
  /** Used for fade-out alignment + loudnorm timing (M14). */
  voiceDurationSec?: number;
  /** Planned video timeline — soft-trim voice when TTS overshoots (VP-90). */
  timelineSec?: number;
  /** Prefer advanced loudnorm/limiter mix filter. */
  advancedMix?: boolean;
}

export interface RenderSubtitle {
  text: string;
  startSec: number;
  endSec: number;
}

export interface RenderJobConfig {
  jobId: string;
  width: number;
  height: number;
  fps: number;
  scenes: RenderScene[];
  audio: RenderAudio;
  subtitles: RenderSubtitle[];
  outputPath: string;
  /** M30.1: render shot-by-shot from a DirectedSequence (scenes are ignored by that path). */
  directed?: { sequence: DirectedSequence; workDir: string };
}

export interface RenderJobState {
  id: string;
  videoJobId: string;
  status: "queued" | "processing" | "completed" | "failed" | "cancelled";
  progress: number;
  outputPath?: string;
  error?: string;
  createdAt: string;
  updatedAt: string;
}

export interface QualityCheckReport {
  passed: boolean;
  resolution: { width: number; height: number };
  fps: number;
  durationSec: number;
  hasVideo: boolean;
  hasAudio: boolean;
  codec: string;
  audioCodec: string;
  errors: string[];
  visualScore?: number;
  visualPassed?: boolean;
}
