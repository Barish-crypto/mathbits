/**
 * M21 Intelligent Creative Director — shared types.
 * Plans must be executable by real engines; no fake engagement metrics.
 */

export const CREATIVE_ENGINE_VERSION = "creative-director-1.0.0";
export const CREATIVE_PACKAGE_VERSION = "1.0";
/** Hard cap on agent creative review rounds (Manager/QA owned). */
export const MAX_CREATIVE_REVIEW_ROUNDS = 3;

export type CreativeGenre =
  | "educational"
  | "futuristic"
  | "nature"
  | "product"
  | "general";

export type ProductionMethod =
  | "free_2d_stock"
  | "free_2d_svg"
  | "vp_25d"
  | "vp_true3d"
  | "hybrid";

export type SupportedCameraMove =
  | "static"
  | "dolly_in"
  | "dolly_out"
  | "pan_left"
  | "pan_right"
  | "orbit"
  | "crane_up";

/** Cinema moves that are NOT executable today — must fall back. */
export type UnsupportedCameraMove =
  | "handheld_shake"
  | "whip_pan"
  | "dutch_angle_roll"
  | "rack_focus"
  | "drone_flyover"
  | "steadicam_follow";

export type RequestedCameraMove = SupportedCameraMove | UnsupportedCameraMove | string;

export type KenBurnsFallback =
  | "zoom_in"
  | "zoom_out"
  | "pan_left"
  | "pan_right"
  | "pan_up"
  | "static";

export interface CameraFallback {
  requested: string;
  resolved: SupportedCameraMove | KenBurnsFallback;
  path: "vp_camera" | "ken_burns_2d" | "static";
  reason: string;
  supported: boolean;
}

export interface CreativeBrief {
  topic: string;
  genre: CreativeGenre;
  language: string;
  durationTargetSec: number;
  audience: string;
  goal: string;
  tone: string;
  constraints: string[];
  mustAvoid: string[];
  brandHints?: string[];
}

export interface CreativeConcept {
  title: string;
  logline: string;
  visualThesis: string;
  emotionalArc: string;
  uniqueHook: string;
  genre: CreativeGenre;
  confidence: number;
  source: "deterministic" | "freellm" | "template";
}

export interface NarrativeBeat {
  role: string;
  text: string;
  targetSec: number;
  emotion: string;
  visualIntent: string;
}

export interface NarrativePlan {
  beats: NarrativeBeat[];
  spokenScript: string;
  structure: string;
  wordBudget: number;
}

export interface VisualBeatPlan {
  sceneNumber: number;
  role: string;
  description: string;
  searchQuery: string;
  composition: string;
  transition: "fade" | "cut";
  durationSec: number;
}

export interface StyleBible {
  palette: string[];
  typographyMood: string;
  lightingMood: string;
  textureNotes: string[];
  doList: string[];
  dontList: string[];
  characterNotes: string;
}

export interface CinematographyShot {
  id: string;
  startSec: number;
  endSec: number;
  subject: string;
  mood: string;
  requestedMove: string;
  fallback: CameraFallback;
  fovDeg: number;
  lightingHint: string;
}

export interface CinematographyPlan {
  shots: CinematographyShot[];
  executableOnVp: boolean;
  unsupportedRequested: string[];
  notes: string[];
}

export interface EmotionalPacingPlan {
  curve: Array<{ atSec: number; intensity: number; label: string }>;
  peakSec: number;
  lullAvoidance: string[];
  retentionNotes: string[];
}

export interface AudioDirectionPlan {
  voiceStyle: string;
  paceWpm: number;
  musicMood: string;
  ducking: boolean;
  silenceBudgetSec: number;
  beatSyncHints: string[];
  executableEngine: "AudioIntelligenceEngine";
}

export interface AdaptiveProductionDecision {
  method: ProductionMethod;
  rationale: string[];
  resourceSnapshot: {
    cpuLogical: number;
    totalMemGiB: number;
    gpuName: string | null;
    gpuVramMiB: number | null;
    offlineGpuRender: "unimplemented";
  };
  fallbackChain: ProductionMethod[];
  vpMode?: "2.5d" | "true3d";
  estimatedRisk: "low" | "medium" | "high";
}

export interface CreativeReviewRound {
  round: number;
  fromAgent: string;
  toAgent: string;
  critique: string[];
  changesApplied: string[];
  status: "applied" | "skipped" | "capped";
}

export interface CreativeFeedbackItem {
  code: string;
  severity: "info" | "warning" | "failure";
  message: string;
  evidenceKind: "measured" | "heuristic" | "subjective" | "unavailable" | "mocked" | "none";
  suggestedCreativeAction: string;
  sourceInspector?: string;
  confidence: number;
}

export interface CreativeFeedbackReport {
  items: CreativeFeedbackItem[];
  qaReportId?: string;
  overallFromQa?: string;
  reviewRounds: CreativeReviewRound[];
  engagementMetrics: null;
  honestyNote: string;
}

export interface PromptIntegrationHints {
  used: boolean;
  source: string;
  scriptHint?: string;
  visualHint?: string;
  storyboardHint?: string;
  audioHint?: string;
  vsCameraHint?: string;
}

export interface CreativePackage {
  id: string;
  version: typeof CREATIVE_PACKAGE_VERSION;
  engineVersion: typeof CREATIVE_ENGINE_VERSION;
  createdAt: string;
  brief: CreativeBrief;
  concept: CreativeConcept;
  narrative: NarrativePlan;
  visualStory: VisualBeatPlan[];
  styleBible: StyleBible;
  cinematography: CinematographyPlan;
  emotionalPacing: EmotionalPacingPlan;
  audioDirection: AudioDirectionPlan;
  adaptivePlan: AdaptiveProductionDecision;
  promptHints: PromptIntegrationHints;
  feedback: CreativeFeedbackReport;
  agentMapping: Record<string, string>;
  limitations: string[];
  spendCents: 0;
}
