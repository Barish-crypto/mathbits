/**
 * M8.7 — Multi-Modal Experience Composer Types & Unified Experience Composition Schema
 */
import type { M81SemanticContext } from "../m81/types.js";
import type { P1CreativeDirection, P1SceneDirection } from "../p1/types.js";
import type { M86ControllerSession } from "../m86/types.js";

export const M87_SCHEMA_VERSION = "m8.7.v1" as const;

export type M87TemplateId =
  | "algorithm_explanation"
  | "mathematics_lesson"
  | "physics_experiment"
  | "biology_lesson"
  | "chemistry_demonstration"
  | "computer_science_lesson"
  | "interactive_data_visualization"
  | "spatial_3d_exploration";

export type M87CompositionLayout =
  | "fullscreen_visualization"
  | "split_screen_explanation"
  | "visualization_with_side_panel"
  | "comparison_2d_3d"
  | "step_by_step_algorithm"
  | "simulation_with_parameter_panel"
  | "timeline_presentation";

export type M87SceneExecutionPolicy =
  | "fixed_duration"
  | "algorithm_driven"
  | "simulation_driven"
  | "user_controlled";

export type M87TimelinePlaybackState = "IDLE" | "PLAYING" | "PAUSED" | "WAITING_FOR_USER" | "COMPLETED" | "STOPPED";

export type M87SubsystemName =
  | "semantic_planner"
  | "visualization"
  | "simulation"
  | "spatial_3d"
  | "audio_narration"
  | "subtitles"
  | "timeline"
  | "model_binding";

export interface M87SubsystemFailure {
  failureId: string;
  subsystem: M87SubsystemName;
  sceneId?: string;
  severity: "warning" | "error";
  code: string;
  message: string;
  fallbackApplied: string;
  recoverable: boolean;
  timestamp: string;
}

export interface M87TemplateDefinition {
  templateId: M87TemplateId;
  name: string;
  description: string;
  suitableDomains: string[];
  defaultLayout: M87CompositionLayout;
  defaultSceneExecutionPolicy: M87SceneExecutionPolicy;
  supports3D: boolean;
  supportsLiveParameters: boolean;
}

export interface M87LearningObjective {
  objectiveId: string;
  statement: string;
  targetConcepts: string[];
  /** Honest pedagogy policy: playing a scene NEVER automatically equals mastery. */
  masteryClaimAllowed: false;
  assessmentHint: string;
}

export interface M87NarrationSegment {
  segmentId: string;
  sceneId: string;
  order: number;
  text: string;
  startSec: number;
  endSec: number;
  voiceProfile: string;
  audioStatus: "provider_ready" | "fallback_text_only" | "failed_with_fallback";
  providerName: string;
  audioFilePath: string | null;
  fallbackReason?: string;
}

export interface M87SubtitleCueRecord {
  cueId: string;
  sceneId: string;
  segmentId: string;
  text: string;
  startSec: number;
  endSec: number;
  safeZone: "bottom_center" | "lower_third";
  preservesNotation: boolean;
}

export interface M87AudioTrackConfig {
  trackId: string;
  kind: "narration" | "background_ambient" | "sfx";
  label: string;
  volume: number; // 0..1
  muted: boolean;
  providerStatus: "ready" | "fallback_text_only" | "unavailable";
  note: string;
}

export interface M87InteractionPoint {
  interactionId: string;
  label: string;
  description: string;
  modelId: string;
  parameterIds: string[];
  actionType: "parameter_adjust" | "step_execute" | "simulation_control" | "compare_configs" | "reset_experiment";
  blocksAutoAdvance: boolean;
}

export interface M87SceneModelBinding {
  modelId: string;
  engineSource: "m82_simulation" | "m84_algorithm" | "m85_science";
  initialParameters: Record<string, unknown>;
  recommendedSteps?: number;
  isExplanatoryIllustrationOnly: boolean;
}

export interface M87ComposedScene {
  sceneId: string;
  order: number;
  title: string;
  purpose: string;
  learningObjectiveId: string;
  conceptsCovered: string[];
  /** P1 creative-direction instruction, applied when a P1 direction is supplied. */
  creativeDirection?: P1SceneDirection;
  executionPolicy: M87SceneExecutionPolicy;
  durationSec: number;
  layout: M87CompositionLayout;
  visualComposition: {
    renderMode: "2d" | "3d" | "hybrid_2d_3d";
    visualizationType: string;
    primaryVisualElement: string;
    linkedToRealModel: boolean;
    explanatoryIllustrationNote?: string;
    spatial3DSummary?: {
      mode: string;
      rationale: string;
      webglFallbackMode: "2d";
    };
  };
  modelBinding: M87SceneModelBinding | null;
  narrationSegments: M87NarrationSegment[];
  subtitleCues: M87SubtitleCueRecord[];
  interactionPoints: M87InteractionPoint[];
  entryCondition: string;
  exitCondition: string;
  transitionIn: "cut" | "crossfade" | "slide";
  transitionOut: "cut" | "crossfade" | "slide";
}

export interface M87TimelineState {
  playbackState: M87TimelinePlaybackState;
  currentSceneIndex: number;
  currentSceneId: string;
  currentTimeSec: number;
  totalEstimatedDurationSec: number;
  playbackSpeed: number;
  waitingForUserInteraction: boolean;
  sceneTimeRanges: Array<{
    sceneId: string;
    sceneIndex: number;
    startSec: number;
    endSec: number;
    executionPolicy: M87SceneExecutionPolicy;
  }>;
  lastSyncedAt: string;
}

export interface M87TraceabilityEntry {
  topic: string;
  concept: string;
  objectiveId: string;
  sceneId: string;
  modelId: string | null;
  visualElement: string;
  narrationSegmentIds: string[];
  validationStatus: "verified" | "warning" | "failed";
}

export interface M87ValidationIssue {
  code: string;
  severity: "error" | "warning";
  category:
    | "topic_relevance"
    | "concept_coverage"
    | "concept_order"
    | "scientific_accuracy"
    | "visual_semantic"
    | "narration_relevance"
    | "subtitle_sync"
    | "timeline_sync"
    | "schema_integrity";
  sceneId?: string;
  message: string;
}

export interface M87ValidationReport {
  valid: boolean;
  checkedAt: string;
  issues: M87ValidationIssue[];
  traceability: M87TraceabilityEntry[];
  conceptCoverageRatio: number;
  subtitleChecks: {
    totalCues: number;
    overlappingCues: number;
    overflowingCues: number;
    missingFinalNarrationScenes: string[];
  };
  masteryHonestyNotice: "PLAYBACK_COMPLETION_DOES_NOT_EQUAL_LEARNER_MASTERY";
}

export interface M87ComposedExperience {
  schemaVersion: typeof M87_SCHEMA_VERSION;
  experienceId: string;
  title: string;
  description: string;
  topic: string;
  domain: string;
  audienceLevel: "beginner" | "intermediate" | "advanced";
  templateId: M87TemplateId;
    semanticContext: M81SemanticContext;
    /** P1 creative direction applied to this experience, when available. */
    creativeDirection?: P1CreativeDirection;
    learningObjectives: M87LearningObjective[];
  scenes: M87ComposedScene[];
  timeline: M87TimelineState;
  audioTracks: M87AudioTrackConfig[];
  controllerSessions: Record<string, M86ControllerSession>;
  activeControllerSessionId: string | null;
  parameterBindings: Array<{
    sceneId: string;
    modelId: string;
    parameterIds: string[];
    controllerSessionId: string;
  }>;
  orchestrationSkillsUsed: string[];
  failures: M87SubsystemFailure[];
  validation: M87ValidationReport;
  createdAt: string;
  updatedAt: string;
}
