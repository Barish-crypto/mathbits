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
  /** Force-skip PublisherAgent (default true for freeOnlyLive; also honors PIPELINE_AUTO_PUBLISH). */
  skipPublish?: boolean;
  styleHint?: string;
  sceneCount?: number;
  durationTargetSec?: number;
  preferPollinations?: boolean;
  /** Absolute work directory for assets/final.mp4. Created if missing. */
  workDir?: string;
  dbPath?: string;
  /**
   * M15.6V: compose via Virtual Studio (2.5D/true3D frames→MP4) instead of Ken Burns stills.
   * Maps onto VideoGeneratorAgent — does not add a 13th agent.
   */
  virtualStudioMode?: boolean | "2.5d" | "true3d";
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
