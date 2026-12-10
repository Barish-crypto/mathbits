/**
 * M6.7.1 — M4 × M6 Unified Create Integration Type Contracts.
 *
 * Unifies Create UI → M6.1 Job Control Plane → M6.7 Template Selection →
 * M6.2 Executable DAG Workflow → M6.3/M6.6 Resource & Multi-Job Scheduling →
 * Decoupled M6→M4 Production Adapter → M6.4 Artifact Registry →
 * M6.5 Knowledge Traceability → M4 Scientific/Technical QC → Create Result.
 */

export const M671_DOMAIN_CATEGORIES = [
  "auto",
  "mathematics",
  "physics",
  "chemistry",
  "biology",
  "astronomy",
  "computer_science",
  "engineering",
  "geography",
  "earth_science",
  "economics",
  "general_knowledge",
  "cross_domain",
] as const;
export type M671DomainCategory = (typeof M671_DOMAIN_CATEGORIES)[number];

export type M671CapabilityStatus =
  | "IMPLEMENTED"
  | "PARTIAL"
  | "EXPERIMENTAL"
  | "UNSUPPORTED";

export type M671AspectRatio = "vertical_9x16" | "landscape_16x9";
export type M671ResolutionPreset = "720p" | "1080p";
export type M671VisualStyle =
  | "scientific_precision"
  | "cinematic_explainer"
  | "conceptual_board"
  | "technical_diagram"
  | "documentary_clean";
export type M671ProductionMode = "full_video" | "plan_and_evidence_only";
export type M671QualityTier = "standard" | "high" | "strict_scientific";
export type M671Complexity = "beginner" | "intermediate" | "advanced";
export type M671Priority = "low" | "normal" | "high" | "urgent";

export interface CreateNarrationPreferences {
  enabled: boolean;
  audio_mode: "voice_and_music" | "music_only";
  pace?: "slow" | "normal" | "brisk";
}

export interface CreateSubtitlePreferences {
  enabled: boolean;
  format: "srt" | "ass" | "both";
  burn_in: boolean;
}

export interface CreateQualityRequirements {
  tier: M671QualityTier;
  require_scientific_verification: boolean;
  require_source_traceability: boolean;
  min_resolution: M671ResolutionPreset;
}

export interface CreateResourcePreferences {
  priority: M671Priority;
  allow_cpu_fallback: boolean;
  execution_mode: "parallel_safe" | "sequential";
}

export interface CreateTemplatePreference {
  mode: "auto" | "manual";
  template_id?: string | null;
}

/**
 * Strongly typed CreateVideoRequest (Phase B).
 * Every field is validated; unsupported options are rejected honestly.
 */
export interface CreateVideoRequest {
  request_id: string;
  topic: string;
  description?: string;
  domain: M671DomainCategory;
  learning_objectives: string[];
  target_audience: string;
  language: "vi" | "en";
  duration: number;
  aspect_ratio: M671AspectRatio;
  resolution: M671ResolutionPreset;
  visual_style: M671VisualStyle;
  narration_preferences: CreateNarrationPreferences;
  subtitle_preferences: CreateSubtitlePreferences;
  complexity: M671Complexity;
  template_preference: CreateTemplatePreference;
  production_mode: M671ProductionMode;
  quality_requirements: CreateQualityRequirements;
  resource_preferences: CreateResourcePreferences;
  metadata?: Record<string, string | number | boolean | null>;
}

export const M671_ERROR_CATEGORIES = [
  "INVALID_CREATE_REQUEST",
  "UNSUPPORTED_DOMAIN",
  "TEMPLATE_UNAVAILABLE",
  "RESEARCH_FAILED",
  "EVIDENCE_VALIDATION_FAILED",
  "SCIENTIFIC_BLOCKER",
  "RESOURCE_UNAVAILABLE",
  "WORKFLOW_FAILED",
  "AGENT_EXECUTION_FAILED",
  "VISUALIZATION_FAILED",
  "AUDIO_FAILED",
  "RENDER_FAILED",
  "ARTIFACT_REGISTRATION_FAILED",
  "ARTIFACT_INTEGRITY_FAILED",
  "QUALITY_CONTROL_FAILED",
] as const;
export type M671ErrorCategory = (typeof M671_ERROR_CATEGORIES)[number];

export interface M671ErrorDetail {
  stage: string;
  category: M671ErrorCategory;
  message: string;
  diagnostics?: Record<string, unknown>;
  retry_eligible: boolean;
  affected_artifacts: string[];
  recovery_recommendation: string;
}

export type M671JobDisplayStatus =
  | "QUEUED"
  | "WAITING_FOR_RESOURCES"
  | "RUNNING"
  | "PAUSED"
  | "RENDERING"
  | "QUALITY_CONTROL"
  | "COMPLETED"
  | "FAILED"
  | "PARTIAL"
  | "BLOCKED"
  | "CANCELLED";

export type M671StageStatus =
  | "PENDING"
  | "WAITING"
  | "RUNNING"
  | "SUCCEEDED"
  | "FAILED"
  | "SKIPPED"
  | "CANCELLED"
  | "BLOCKED"
  | "UNSUPPORTED";

export interface M671AdapterStageContract {
  stage_id: string;
  stage_name: string;
  service_owner: "M6" | "M4";
  input_summary: Record<string, unknown>;
  output_summary: Record<string, unknown>;
  status: M671StageStatus;
  error: M671ErrorDetail | null;
  duration_ms: number;
  started_at: string | null;
  completed_at: string | null;
  artifact_refs: string[];
  provenance: string;
  retry_eligible: boolean;
  retry_count: number;
  idempotency_key: string;
  reused_from_checkpoint?: boolean;
}

export interface M671DomainCapabilityInfo {
  id: Exclude<M671DomainCategory, "auto">;
  label_vi: string;
  label_en: string;
  capability_status: M671CapabilityStatus;
  m42_plugin_supported: boolean;
  m44_dynamic_motion: boolean;
  example_topics: string[];
  note: string;
}

export interface M671ScientificVerificationSummary {
  status:
    | "SCIENTIFICALLY_VERIFIED"
    | "PARTIALLY_VERIFIED"
    | "DISPUTED"
    | "UNVERIFIED"
    | "NOT_APPLICABLE"
    | "NOT_VERIFIED";
  verified_claims: number;
  total_claims: number;
  disputed_claims: number;
  sources_count: number;
  consulted_sources_count: number;
  gate_passed: boolean;
  warnings: string[];
}

export interface M671TechnicalQcSummary {
  status: "PASSED" | "FAILED" | "PARTIAL" | "NOT_RUN";
  overall_score: number | null;
  checks: Array<{
    id: string;
    label: string;
    passed: boolean;
    detail: string;
  }>;
  warnings: string[];
}

export interface M671VideoMetadataSummary {
  exists: boolean;
  integrity_verified: boolean;
  sha256: string | null;
  size_bytes: number | null;
  duration_sec: number | null;
  width: number | null;
  height: number | null;
  fps: number | null;
  video_codec: string | null;
  audio_codec: string | null;
  audio_sample_rate: number | null;
  probed_by: string | null;
  preview_url: string | null;
  download_url: string | null;
}

export interface M671ScriptSegmentView {
  segment_id: string;
  text: string;
  start_sec: number;
  end_sec: number;
  claim_ids: string[];
}

export interface M671StoryboardSceneView {
  scene_id: string;
  title: string;
  visual_goal: string;
  duration_sec: number;
  camera_note?: string;
}

export interface M671SubtitleCueView {
  index: number;
  start: string;
  end: string;
  text: string;
}

export interface M671SourceRefView {
  source_id: string;
  title: string;
  kind: string;
  consulted: boolean;
  url?: string | null;
}

export interface M671ArtifactView {
  artifact_id: string;
  logical_key: string;
  type: string;
  name: string;
  version: number;
  producer: string;
  content_hash: string;
  size_bytes: number;
  physical_presence: string;
  integrity_status: string;
  validation_status: string;
  created_at: string;
}

export interface M671TraceabilityView {
  chain_stages: string[];
  all_scenes_grounded: boolean;
  flagged_scene_count: number;
  scientific_status: M671ScientificVerificationSummary["status"];
  claims: Array<{
    claim_id: string;
    text: string;
    verification_status: string;
    source_ids: string[];
  }>;
  scenes: Array<{
    scene_id: string;
    title: string;
    claim_ids: string[];
    source_ids: string[];
    timecode_range: string;
    validation_status: string;
  }>;
}

import type { M68JobObservabilityView } from "../m68/types.js";
import type { M711IntelligenceSummary, M711ProgressMilestone } from "../m711/index.js";

export interface M671LogEntry {
  timestamp: string;
  level: "info" | "warn" | "error";
  stage: string;
  message: string;
}

export interface M671PlanPreview {
  valid: boolean;
  normalized_request: CreateVideoRequest;
  detected_domain: string | null;
  detected_concept: string | null;
  domain_capability_status: M671CapabilityStatus;
  m42_supported: boolean;
  template: {
    template_id: string;
    name: string;
    version: string;
    category: string;
    capability_status: M671CapabilityStatus;
    match_tier: string;
    explanation: string;
    components: string[];
  } | null;
  workflow: {
    workflow_id: string;
    version: string;
    total_stages: number;
    conditional_branches: string[];
    stages: Array<{ id: string; name: string; service: "M6" | "M4"; conditional?: boolean }>;
  };
  director_preview: {
    available: boolean;
    narrative_structure?: string;
    visual_method?: string;
    uses_3d?: boolean;
    scene_count?: number;
  };
  resource_estimate: {
    host_cpu_cores: number;
    host_free_ram_mb: number;
    gpu_available: boolean;
    execution_target: "CPU";
  };
  warnings: string[];
  errors: M671ErrorDetail[];
}

export interface M671CreateJobRecord {
  create_job_id: string;
  request_id: string;
  idempotency_key: string;
  owner_id: string;
  m6_job_id: string;
  workflow_execution_id: string | null;
  workflow_id: string;
  workflow_version: string;
  m66_job_id: string | null;
  m43_job_id: string | null;
  template_id: string | null;
  template_version: string | null;
  template_name: string | null;
  detected_domain: string | null;
  detected_concept: string | null;
  domain_capability_status: M671CapabilityStatus;
  resource_allocation_ids: string[];
  status: M671JobDisplayStatus;
  current_stage: string | null;
  progress_pct: number;
  completed_stage_count: number;
  total_stage_count: number;
  request: CreateVideoRequest;
  stages: M671AdapterStageContract[];
  video: M671VideoMetadataSummary;
  script_segments: M671ScriptSegmentView[];
  full_script_text: string | null;
  storyboard_scenes: M671StoryboardSceneView[];
  subtitles: M671SubtitleCueView[];
  scientific_qc: M671ScientificVerificationSummary;
  technical_qc: M671TechnicalQcSummary;
  sources: M671SourceRefView[];
  artifacts: M671ArtifactView[];
  traceability: M671TraceabilityView | null;
  logs: M671LogEntry[];
  error: M671ErrorDetail | null;
  warnings: string[];
  observability?: M68JobObservabilityView | null;
  m7_intelligence?: M711IntelligenceSummary | null;
  progress_milestones?: M711ProgressMilestone[];
  audit_events: Array<{
    timestamp: string;
    action: string;
    from_status: string | null;
    to_status: string | null;
    detail: string;
  }>;
  created_at: string;
  updated_at: string;
  completed_at: string | null;
}
