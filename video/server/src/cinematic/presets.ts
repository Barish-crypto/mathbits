/**
 * M24 cinematic presets — measurable geometry / CRF / effects budgets.
 */
import type { CinematicPreset, CinematicPresetId } from "./types.js";

const PRESETS: Record<CinematicPresetId, CinematicPreset> = {
  PREVIEW: {
    id: "PREVIEW",
    width: 360,
    height: 640,
    fps: 12,
    durationSec: 1.5,
    crf: 28,
    x264Preset: "ultrafast",
    effectsBudget: 1,
    grainStrength: 0,
    vignetteStrength: 0.15,
    gradeStrength: 0.2,
    maxParallelFrames: 2,
    preferNvenc: false,
    description: "Fast draft — low res, short duration, minimal effects",
  },
  STANDARD: {
    id: "STANDARD",
    width: 540,
    height: 960,
    fps: 24,
    durationSec: 2.5,
    crf: 23,
    x264Preset: "veryfast",
    effectsBudget: 2,
    grainStrength: 0.04,
    vignetteStrength: 0.25,
    gradeStrength: 0.35,
    maxParallelFrames: 4,
    preferNvenc: false,
    description: "Default product-quality short cinematic clip",
  },
  CINEMATIC: {
    id: "CINEMATIC",
    width: 720,
    height: 1280,
    fps: 24,
    durationSec: 3.5,
    crf: 20,
    x264Preset: "fast",
    effectsBudget: 3,
    grainStrength: 0.07,
    vignetteStrength: 0.35,
    gradeStrength: 0.5,
    maxParallelFrames: 4,
    preferNvenc: false,
    description: "Higher fidelity grade + vignette + grain within CPU caps",
  },
  MAXIMUM: {
    id: "MAXIMUM",
    width: 720,
    height: 1280,
    fps: 30,
    durationSec: 4,
    crf: 18,
    x264Preset: "medium",
    effectsBudget: 4,
    grainStrength: 0.1,
    vignetteStrength: 0.4,
    gradeStrength: 0.65,
    maxParallelFrames: 6,
    preferNvenc: false,
    description:
      "Best CPU software quality within probed host caps (not dual-Xeon/120GB)",
  },
};

export function listCinematicPresets(): CinematicPreset[] {
  return Object.values(PRESETS);
}

export function getCinematicPreset(id: CinematicPresetId | string | undefined): CinematicPreset {
  const key = String(id || "STANDARD").toUpperCase() as CinematicPresetId;
  return PRESETS[key] || PRESETS.STANDARD;
}

export function clampGeometryToHostCaps(
  preset: CinematicPreset,
  caps: { maxOfflineWidth: number; maxOfflineHeight: number; maxOfflineFps: number; maxOfflineDurationSec: number }
): CinematicPreset {
  return {
    ...preset,
    width: Math.min(preset.width, caps.maxOfflineWidth),
    height: Math.min(preset.height, caps.maxOfflineHeight),
    fps: Math.min(preset.fps, caps.maxOfflineFps),
    durationSec: Math.min(preset.durationSec, caps.maxOfflineDurationSec),
  };
}
