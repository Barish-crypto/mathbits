/** M4 Universal Video Production Engine — shared types. */

export const VIDEO_STAGES = [
  "CREATED",
  "RESEARCHING",
  "FACT_CHECKING",
  "CONCEPT_DESIGN",
  "SCRIPTING",
  "STORYBOARDING",
  "ASSET_PREPARATION",
  "ANIMATION",
  "AUDIO",
  "COMPOSITING",
  "RENDERING",
  "QUALITY_CONTROL",
  "COMPLETED",
  "NEEDS_REVIEW",
  "FAILED",
  "CANCELLED",
] as const;
export type VideoStage = (typeof VIDEO_STAGES)[number];

export const TERMINAL_STAGES: ReadonlySet<VideoStage> = new Set([
  "COMPLETED",
  "NEEDS_REVIEW",
  "FAILED",
  "CANCELLED",
]);

/** Allowed forward transitions (retry returns via Recovery to a prior non-terminal). */
export const STAGE_TRANSITIONS: Record<VideoStage, VideoStage[]> = {
  CREATED: ["RESEARCHING", "CANCELLED", "FAILED"],
  RESEARCHING: ["FACT_CHECKING", "NEEDS_REVIEW", "FAILED", "CANCELLED"],
  FACT_CHECKING: ["CONCEPT_DESIGN", "NEEDS_REVIEW", "FAILED", "CANCELLED"],
  CONCEPT_DESIGN: ["SCRIPTING", "FAILED", "CANCELLED"],
  SCRIPTING: ["STORYBOARDING", "FAILED", "CANCELLED"],
  STORYBOARDING: ["ASSET_PREPARATION", "FAILED", "CANCELLED"],
  ASSET_PREPARATION: ["ANIMATION", "FAILED", "CANCELLED"],
  ANIMATION: ["AUDIO", "FAILED", "CANCELLED"],
  AUDIO: ["COMPOSITING", "FAILED", "CANCELLED"],
  COMPOSITING: ["RENDERING", "FAILED", "CANCELLED"],
  RENDERING: ["QUALITY_CONTROL", "FAILED", "CANCELLED"],
  QUALITY_CONTROL: ["COMPLETED", "NEEDS_REVIEW", "FAILED"],
  COMPLETED: [],
  NEEDS_REVIEW: ["RESEARCHING", "SCRIPTING", "ANIMATION", "AUDIO", "RENDERING", "CANCELLED"],
  FAILED: ["RESEARCHING", "SCRIPTING", "ANIMATION", "AUDIO", "RENDERING", "CANCELLED"],
  CANCELLED: [],
};

export type AspectRatio = "16:9" | "9:16" | "1:1";
export type AudienceLevel = "intro" | "intermediate" | "advanced";

export interface StageHistoryEntry {
  stage: VideoStage;
  at: string;
  note?: string;
  error?: string;
}

export interface VideoArtifact {
  artifact_id: string;
  kind: string;
  path: string;
  created_at: string;
  provenance: string[];
  metadata?: Record<string, unknown>;
}

export interface VideoJob {
  job_id: string;
  topic: string;
  language: string;
  target_duration: number;
  aspect_ratio: AspectRatio;
  output_resolution: string;
  visual_style: string;
  audience_level: AudienceLevel;
  production_status: VideoStage;
  current_stage: VideoStage;
  stage_history: StageHistoryEntry[];
  artifacts: VideoArtifact[];
  source_refs: string[];
  knowledge_package_id?: string;
  failure_class?: string;
  progress_pct: number;
  created_at: string;
  updated_at: string;
  cancelled: boolean;
}

export interface VideoConcept {
  title: string;
  core_message: string;
  learning_objectives: string[];
  narrative_structure: string[];
  key_concepts: string[];
  visual_opportunities: string[];
  scene_count: number;
  estimated_duration_sec: number;
  required_assets: string[];
  production_complexity: "low" | "medium" | "high";
  research_requirements: string[];
  needs_manual_review: boolean;
  review_reasons: string[];
  domain: string;
}

export interface ScriptSegment {
  segment_id: string;
  narration: string;
  estimated_duration: number;
  scene_reference: string;
  visual_direction: string;
  motion_direction: string;
  sound_direction: string;
  knowledge_refs: string[];
  claim_refs: string[];
}

export interface VideoScript {
  language: string;
  title: string;
  segments: ScriptSegment[];
  total_estimated_duration: number;
}

export type VisualType =
  | "TEXT_MOTION"
  | "INFOGRAPHIC"
  | "ALGORITHM_VISUALIZATION"
  | "MATHEMATICAL_VISUALIZATION"
  | "SCIENTIFIC_SIMULATION"
  | "2D_ANIMATION"
  | "3D_ANIMATION"
  | "DIAGRAM"
  | "DATA_VISUALIZATION"
  | "VIDEO_FOOTAGE";

export interface StoryboardScene {
  scene_id: string;
  sequence: number;
  duration: number;
  narration_ref: string;
  visual_type: VisualType;
  composition: string;
  camera: string;
  objects: string[];
  animation: string;
  transitions: string;
  audio_cues: string[];
  subtitles: string;
  source_refs: string[];
  knowledge_refs: string[];
  educational_purpose: string;
}

export interface Storyboard {
  scenes: StoryboardScene[];
  total_duration: number;
  aspect_ratio: AspectRatio;
}

export type QcStatus =
  | "TECHNICAL_PASS"
  | "VISUAL_PASS"
  | "AUDIO_PASS"
  | "SCIENTIFIC_PASS"
  | "NEEDS_REVIEW"
  | "FAILED";

export interface QualityReport {
  job_id: string;
  technical: QcStatus;
  visual: QcStatus;
  audio: QcStatus;
  scientific: QcStatus;
  output_path: string | null;
  ffprobe: Record<string, unknown> | null;
  frames: string[];
  notes: string[];
  passed: boolean;
}
