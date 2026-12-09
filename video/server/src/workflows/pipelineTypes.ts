/** Shared types for WorkflowEngine.executePipeline (mock + free_only live). */

import type { PromptProvenance, PromptSourceUsed } from "../prompts/types.js";

export type AgentStageStatus = "ran" | "skipped";

export interface AgentStageLog {
  stage: string;
  agent: string;
  status: AgentStageStatus;
  reason?: string;
  providerHints?: string[];
  /** M17.1: Prompt Intelligence fallback tier evidence for this stage. */
  promptSourceUsed?: PromptSourceUsed;
}

export interface PipelineExecuteOptions {
  /**
   * When true, run free_only live providers + FFmpeg render instead of mock assets.
   * Publishing stays skipped unless explicitly overridden (TikTok disabled by default).
   */
  freeOnlyLive?: boolean;
  /** Legacy flag — publish is outside the 9-agent spine; kept for API compatibility. */
  skipPublish?: boolean;
  styleHint?: string;
  sceneCount?: number;
  durationTargetSec?: number;
  /**
   * music_only (default): trending/epic bed, no TTS.
   * voice: legacy voiceover + quiet bed. Override with FREE_AUDIO_MODE=voice.
   */
  audioMode?: "music_only" | "voice";
  preferPollinations?: boolean;
  /** Absolute work directory for assets/final.mp4. Created if missing. */
  workDir?: string;
  dbPath?: string;
  /**
   * M15.6V: compose via Virtual Studio (2.5D/true3D frames→MP4) instead of Ken Burns stills.
   * Maps onto VideoGeneratorAgent — does not add a 13th agent.
   */
  virtualStudioMode?: boolean | "2.5d" | "true3d";
  /** True when the topic was auto-picked (no explicit user topic) and may rotate away from recent topics. */
  topicAutoPicked?: boolean;
  /**
   * M22: optional Content & Trend Strategy stage (ContentIntelligenceCore).
   * Logged via updateStage("content_strategy") like prompt_intelligence —
   * outside PIPELINE_STAGES resume order (M18-safe; does not break checkpoints).
   */
  enableContentStrategy?: boolean;
  /** M22 research depth when enableContentStrategy is true. */
  strategyResearchDepth?: "QUICK" | "STANDARD" | "DEEP";
  /**
   * M23: optional Character & World Continuity stage (ContinuityCore).
   * Logged via updateStage("continuity") like prompt_intelligence / content_strategy —
   * outside PIPELINE_STAGES resume order (M18-safe; does not break checkpoints).
   */
  enableContinuity?: boolean;
  /** Reuse an existing continuity package id when set. */
  continuityPackageId?: string;
  /**
   * M24: optional Cinematic Rendering stage (CinematicRenderCore).
   * Logged via updateStage("cinematic") — outside PIPELINE_STAGES (M18-safe).
   */
  enableCinematic?: boolean;
  /** PREVIEW | STANDARD | CINEMATIC | MAXIMUM */
  cinematicPreset?: "PREVIEW" | "STANDARD" | "CINEMATIC" | "MAXIMUM";
  /** Reuse an existing cinematic package id when set. */
  cinematicPackageId?: string;
  /**
   * M25: optional Adaptive Learning stage (AdaptiveLearningCore).
   * Logged via updateStage("adaptive_learning") — outside PIPELINE_STAGES (M18-safe).
   */
  enableAdaptiveLearning?: boolean;
  /** OBSERVE | RECOMMEND | GUARDED */
  learningMode?: "OBSERVE" | "RECOMMEND" | "GUARDED";
  /** Reuse / attach learning package id when set. */
  learningPackageId?: string;
  /**
   * M26: optional Autonomous Studio stage (MasterOrchestrator).
   * Logged via updateStage("autonomous_studio") — outside PIPELINE_STAGES (M18-safe).
   */
  enableAutonomousStudio?: boolean;
  /** MANUAL | ASSISTED | AUTONOMOUS (BATCH/SERIES via /api/studio). */
  studioMode?: "MANUAL" | "ASSISTED" | "AUTONOMOUS";
  /** Reuse / attach studio production id when set. */
  studioProductionId?: string;
}

export interface PipelineExecuteResult {
  workflowId: string;
  jobId: string;
  agents: AgentStageLog[];
  outputPath?: string;
  providersUsed?: Record<string, string>;
  qualityScore?: number;
  visualScore?: number;
  visualPassed?: boolean;
  audioScore?: number;
  audioPassed?: boolean;
  contentScore?: number;
  contentPassed?: boolean;
  /** False when visual/audio/content/quality gates fail — MP4 may exist but job is not success. */
  productionSuccess?: boolean;
  script?: string;
  spentCents: number;
  voiceDurationSec?: number;
  sceneDurationsSec?: number[];
  /** M17.1: PromptIntelligenceCore provenance for free-produce. */
  promptIntelligence?: PromptProvenance;
}
