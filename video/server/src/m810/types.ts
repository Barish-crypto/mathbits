/**
 * M8.10 — One-Click Universal Experience Creator: Canonical Types & Contracts
 */
import type { M87ComposedExperience } from "../m87/types.js";
import type { StoryboardDirective } from "../m87/storyboardAdapter.js";
import type { M88QualityReport } from "../m88/types.js";
import type { M89ExportFormatId, M89ExportJob } from "../m89/types.js";
import type { P1CreativeDirection, P1SemanticUnderstanding } from "../p1/types.js";

export const M810_SCHEMA_VERSION = "m8.10.v1" as const;

export type M810AudienceLevel = "beginner" | "intermediate" | "advanced";
export type M810ExperienceType = "auto" | "interactive_lab" | "visual_explainer" | "guided_simulation" | "video_first";
export type M810DepthLevel = "concise" | "standard" | "deep";

export type M810StageId =
  | "input_validation"
  | "semantic_understanding"
  | "domain_concept_planning"
  | "engine_skill_routing"
  | "visualization_model_execution"
  | "scene_composition"
  | "audio_subtitle_generation"
  | "experience_assembly"
  | "quality_validation"
  | "automatic_repair_revalidation"
  | "preview_and_export_prep";

export type M810StageStatus =
  | "PENDING"
  | "RUNNING"
  | "COMPLETED"
  | "COMPLETED_FROM_CACHE"
  | "COMPLETED_WITH_WARNING"
  | "FAILED"
  | "BLOCKED"
  | "SKIPPED"
  | "CANCELLED";

export type M810JobStatus = "QUEUED" | "RUNNING" | "COMPLETED" | "BLOCKED" | "FAILED" | "CANCELLED";

export interface M810CreateRequest {
  topic: string;
  language?: string;
  audienceLevel?: M810AudienceLevel;
  experienceType?: M810ExperienceType;
  outputFormat?: M89ExportFormatId | "none";
  depth?: M810DepthLevel;
    seed?: number;
    /** P1 semantic understanding, when the M8.11 creative-director layer produced one. */
    p1SemanticUnderstanding?: P1SemanticUnderstanding;
    /** P1 creative direction, applied to the M8.7 experience during composition. */
    p1CreativeDirection?: P1CreativeDirection;
  /** Optional flags strictly for deterministic testing & failure recovery verification */
  options?: {
    autoRepair?: boolean;
    preferLocalFreeProviders?: boolean;
    useCache?: boolean;
    simulateAudioFailure?: boolean;
    simulateCoreModelFailure?: boolean;
    simulateCancelAtStage?: M810StageId;
        injectDefectForTest?: "bitcoin_neural_poison" | "subtitle_overflow" | "invalid_si_unit";
        /** Production duration target forwarded from M8.11; M8.9 scales scene durations to this total. */
        durationTargetSec?: number | string | null;
        /** Requested scene count; M8.10 records mismatches explicitly rather than silently dropping it. */
        sceneCount?: number | string | null;
        /** DesignPlan storyboard (lát cắt 6): scene count/timing/representation lái compose thật qua adapter M8.7. */
        designPlanStoryboard?: StoryboardDirective | null;
  };
}

export interface M810SemanticTruth {
  originalTopic: string;
  normalizedTopic: string;
  language: string;
  domain: string;
  subdomain: string;
  coreConcepts: string[];
  relatedConcepts: string[];
  conceptDependencies: Array<{ from: string; to: string }>;
  learningObjectives: string[];
  relevantAlgorithms: string[];
  relevantScientificModels: string[];
  expectedVisualRepresentations: string[];
  excludedConcepts: string[];
  recommendedMode: "2D" | "3D" | "2D_WITH_OPTIONAL_3D";
  confidence: number;
  evidenceSource: string;
}

export interface M810RoutingStep {
  stepId: string;
  concept: string;
  requiredCapability: string;
  selectedSkillId: string;
  skillFileExists: boolean;
  skillExecutionMode: "LOCAL_NODE_SPEC_ONLY";
  selectedEngine: string;
  dependencies: string[];
  parallelGroup: number;
  rationale: string;
}

export interface M810StageResult {
  stageId: M810StageId;
  label: string;
  status: M810StageStatus;
  dependencies: M810StageId[];
  parallelGroup: number;
  startedAt?: string;
  completedAt?: string;
  durationMs: number;
  attempts: number;
  cacheHit: boolean;
  summary: string;
  warnings: string[];
  error?: { code: string; message: string; recoverable: boolean };
  outputPreview?: Record<string, unknown>;
}

export interface M810PerformanceMetrics {
  totalDurationMs: number;
  stageDurationsMs: Record<string, number>;
  cacheHits: number;
  memoryRssMb: number;
  heapUsedMb: number;
  cpuCount: number;
  platform: string;
  providerPolicy: "LOCAL_FREE_PREFERRED_NO_PAID_SWITCH";
  externalPaidApiCalls: number;
  estimatedPaidCostUsd: number;
}

export interface M810ExperienceVersion {
  versionId: string;
  versionNumber: number;
  experienceId: string;
  ownerId: string;
  parentVersionId?: string;
  createdAt: string;
  originalTopic: string;
  language: string;
  audienceLevel: M810AudienceLevel;
  seed?: number;
  semanticTruth: M810SemanticTruth;
  routingPlan: M810RoutingStep[];
  engineVersions: Record<string, string>;
  modelVersions: Record<string, string>;
  parameterConfigurations: Record<string, Record<string, unknown>>;
  experience: M87ComposedExperience;
  qualityReport: M88QualityReport;
  exportHistoryIds: string[];
}

export interface M810CreationJob {
  schemaVersion: typeof M810_SCHEMA_VERSION;
  jobId: string;
  ownerId: string;
  request: M810CreateRequest;
  status: M810JobStatus;
  currentStageId: M810StageId | null;
  completedStageCount: number;
  totalStageCount: number;
  stages: M810StageResult[];
  semanticTruth?: M810SemanticTruth;
  routingPlan: M810RoutingStep[];
  experience?: M87ComposedExperience;
  qualityReport?: M88QualityReport;
  repairAppliedCount: number;
  versionId?: string;
  exportJobs: M89ExportJob[];
  availableExportFormats: Array<{
    formatId: M89ExportFormatId;
    displayName: string;
    supportLevel: string;
    interactiveControlsPreserved: boolean;
    ready: boolean;
  }>;
  warnings: string[];
  error?: { code: string; message: string; stageId?: M810StageId };
  performance: M810PerformanceMetrics;
  createdAt: string;
  updatedAt: string;
  completedAt?: string;
}
