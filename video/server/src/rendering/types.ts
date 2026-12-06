export interface RenderScene {
  sceneNumber: number;
  type: "image" | "video" | "mixed";
  mediaPath: string;
  durationSec: number;
  transition?: "fade" | "none";
}

export interface RenderAudio {
  voiceoverPath?: string;
  musicPath?: string;
  /** Bed level before ducking (0–1). Default ~0.14. */
  musicVolume?: number;
  /** Duck BGM under voice via sidechaincompress (falls back to volume mix). */
  duckUnderVoice?: boolean;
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
}
