/**
 * M24 Advanced Cinematic Rendering & Visual Performance — shared types.
 * Never claim GPU offline raster when CPU software is used.
 * Label unimplemented effects honestly. $0 — no paid cinema APIs.
 */

export const CINEMATIC_ENGINE_VERSION = "cinematic-render-1.0.0";
export const CINEMATIC_PACKAGE_VERSION = "1.0";

export type EvidenceStatus =
  | "VERIFIED"
  | "PARTIALLY_VERIFIED"
  | "ESTIMATED"
  | "HYPOTHESIS"
  | "INSUFFICIENT_EVIDENCE"
  | "UNAVAILABLE";

/** Named render presets — must change measurable geometry/CRF/effects. */
export type CinematicPresetId = "PREVIEW" | "STANDARD" | "CINEMATIC" | "MAXIMUM";

export type CinematicRenderMethod =
  | "vp_25d"
  | "vp_true3d"
  | "classic_2d_ffmpeg"
  | "hybrid";

export type SupportedCameraMove =
  | "static"
  | "dolly_in"
  | "dolly_out"
  | "pan_left"
  | "pan_right"
  | "orbit"
  | "crane_up";

export type UnimplementedEffectId =
  | "depth_of_field"
  | "bloom"
  | "motion_blur"
  | "path_tracing"
  | "aces_pipeline"
  | "gpu_offline_raster"
  | "volumetric_fog"
  | "screen_space_reflections";

export type ImplementedEffectId =
  | "vignette"
  | "film_grain"
  | "fade_transition"
  | "color_grade_lift_gamma_gain"
  | "safe_zone_overlay";

export interface CinematicPreset {
  id: CinematicPresetId;
  width: number;
  height: number;
  fps: number;
  durationSec: number;
  crf: number;
  x264Preset: "ultrafast" | "veryfast" | "fast" | "medium";
  effectsBudget: number;
  grainStrength: number;
  vignetteStrength: number;
  gradeStrength: number;
  maxParallelFrames: number;
  preferNvenc: boolean;
  description: string;
}

export interface EffectHonestyEntry {
  id: ImplementedEffectId | UnimplementedEffectId;
  implemented: boolean;
  status: EvidenceStatus;
  note: string;
}

export interface HardwareRenderClaim {
  offlineRaster: "cpu_software";
  gpuOffline: "unimplemented";
  encodeClaim: "cpu-libx264" | "host-nvenc-experimental";
  probedCpuModel: string;
  probedLogicalCpus: number;
  probedTotalMemGb: number;
  probedGpuName: string | null;
  probedGpuVramMiB: number | null;
  dualXeon120GbNarrative: false;
}

export interface CinematicCameraPlan {
  move: SupportedCameraMove;
  fovDeg: number;
  requestedMove?: string;
  supported: boolean;
  fallbackReason?: string;
}

export interface CinematicLightingPlan {
  look: "neutral" | "warm_key" | "cool_fill" | "high_contrast" | "soft_ambient";
  keyIntensity: number;
  fillIntensity: number;
  ambientIntensity: number;
}

export interface CinematicColorPlan {
  lift: number;
  gamma: number;
  gain: number;
  warmth: number;
  /** ACES / full LUT stack — always false until proven. */
  acesEnabled: false;
}

export interface CinematicEffectsPlan {
  vignette: boolean;
  filmGrain: boolean;
  fadeTransition: boolean;
  unimplementedRequested: UnimplementedEffectId[];
}

export interface RenderStrategyPlan {
  preset: CinematicPreset;
  method: CinematicRenderMethod;
  camera: CinematicCameraPlan;
  lighting: CinematicLightingPlan;
  color: CinematicColorPlan;
  effects: CinematicEffectsPlan;
  scheduler: AdaptiveSchedulerPlan;
  rationale: string[];
  honesty: EffectHonestyEntry[];
}

export interface AdaptiveSchedulerPlan {
  maxParallelFrames: number;
  encodeSlots: number;
  preferNvenc: boolean;
  reason: string;
  basedOnProbe: true;
}

export interface FrameDiffEvidence {
  move: SupportedCameraMove;
  frameCount: number;
  changedFramePairs: number;
  meanByteDelta: number;
  status: EvidenceStatus;
  note: string;
}

export interface CinematicQualitySummary {
  m20Integrated: boolean;
  cinematicInspectorStatus: EvidenceStatus | string;
  cinematicScore: number | null;
  confidence: number | null;
  honestyNote: string;
}

export interface CinematicRenderResult {
  outputPath: string;
  frameCount: number;
  width: number;
  height: number;
  fps: number;
  durationSec: number | null;
  encodeClaim: HardwareRenderClaim["encodeClaim"];
  offlineRaster: "cpu_software";
  method: CinematicRenderMethod;
  presetId: CinematicPresetId;
  gatePassed: boolean;
  gateFailReasons: string[];
  frameDiff?: FrameDiffEvidence;
  ffprobeOk: boolean;
}

export interface CinematicPackage {
  id: string;
  engineVersion: string;
  packageVersion: string;
  createdAt: string;
  seedTopic: string;
  strategy: RenderStrategyPlan;
  hardware: HardwareRenderClaim;
  render?: CinematicRenderResult;
  quality?: CinematicQualitySummary;
  limitations: string[];
  spendCents: 0;
  agentMapping: Record<string, string>;
}

export interface CinematicComposeInput {
  topic: string;
  language?: string;
  preset?: CinematicPresetId;
  method?: CinematicRenderMethod;
  cameraMove?: string;
  lightingLook?: CinematicLightingPlan["look"];
  durationSec?: number;
  workDir?: string;
  /** When false, plan-only (no encode). Default true when workDir set. */
  executeRender?: boolean;
  persist?: boolean;
  runM20Quality?: boolean;
  platePath?: string;
}
