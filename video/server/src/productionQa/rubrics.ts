/**
 * Versioned Production QA rubrics (M20).
 * Separate from M15 analysis rubric-v1.2 — do not overwrite analysis calibration.
 */
import {
  PRODUCTION_QA_RUBRIC_VERSION,
  type InspectorId,
} from "./types.js";

export interface RubricWeight {
  inspectorId: InspectorId;
  weight: number;
  /** Minimum confidence to include numeric score in aggregate. */
  minConfidence: number;
  /** If true, FAILED hard-fails overall regardless of soft warnings. */
  hardGate: boolean;
}

export interface ProductionRubric {
  version: string;
  description: string;
  weights: RubricWeight[];
  passScore: number;
  warnScore: number;
  autoFixMinConfidence: number;
  subjectiveMaxConfidence: number;
}

export const PRODUCTION_RUBRIC_V1: ProductionRubric = {
  version: PRODUCTION_QA_RUBRIC_VERSION,
  description:
    "Local-first cinematic/production QA: FFmpeg measured gates first; heuristics labeled; subjective capped",
  weights: [
    { inspectorId: "video_technical", weight: 1.4, minConfidence: 0.5, hardGate: true },
    { inspectorId: "audio_quality", weight: 1.2, minConfidence: 0.4, hardGate: true },
    { inspectorId: "subtitle_quality", weight: 1.1, minConfidence: 0.4, hardGate: true },
    { inspectorId: "visual_quality", weight: 1.0, minConfidence: 0.35, hardGate: false },
    { inspectorId: "narrative_quality", weight: 0.7, minConfidence: 0.3, hardGate: false },
    { inspectorId: "cinematic_quality", weight: 0.6, minConfidence: 0.25, hardGate: false },
    { inspectorId: "virtual_scene", weight: 1.0, minConfidence: 0.4, hardGate: false },
  ],
  passScore: 70,
  warnScore: 55,
  autoFixMinConfidence: 0.85,
  subjectiveMaxConfidence: 0.55,
};

export function getActiveRubric(): ProductionRubric {
  return PRODUCTION_RUBRIC_V1;
}

/** Functional ownership onto the existing 9 pipeline agents — never a 10th BaseAgent. */
export const PRODUCTION_QA_AGENT_MAP: Record<InspectorId | "scoring" | "correction" | "core", string> = {
  video_technical: "QAInspectorAgent",
  visual_quality: "QAInspectorAgent",
  cinematic_quality: "QAInspectorAgent",
  audio_quality: "QAInspectorAgent",
  subtitle_quality: "QAInspectorAgent",
  narrative_quality: "QAInspectorAgent",
  virtual_scene: "QAInspectorAgent",
  scoring: "QAInspectorAgent",
  correction: "QAInspectorAgent",
  core: "QAInspectorAgent",
};

export const PRODUCTION_QA_SUPPORT_AGENTS = {
  composeEvidence: "VideoGeneratorAgent",
  visualEvidence: "VisualGeneratorAgent",
  voiceEvidence: "VideoGeneratorAgent",
  scriptEvidence: "ScriptwriterAgent",
  storyboardEvidence: "StoryboardAgent",
  researchEvidence: "ResearchAgent",
  approveDestructive: "ManagerAgent",
} as const;
