/**
 * M6.7 — Universal Production Template & Workflow Intelligence Engine Contracts.
 */
import type { DomainId } from "../domains/types.js";
import type { WorkflowDefinition } from "../m62/types.js";

export const M67_TEMPLATE_STATES = [
  "DRAFT",
  "VALIDATING",
  "VALID",
  "ACTIVE",
  "DEPRECATED",
  "DISABLED",
  "INCOMPATIBLE",
] as const;
export type M67TemplateState = (typeof M67_TEMPLATE_STATES)[number];

export const M67_CAPABILITY_STATUSES = [
  "IMPLEMENTED",
  "PARTIAL",
  "EXPERIMENTAL",
  "UNSUPPORTED",
] as const;
export type M67CapabilityStatus = (typeof M67_CAPABILITY_STATUSES)[number];

export const M67_MATCH_TIERS = [
  "EXACT_MATCH",
  "COMPATIBLE_ADAPTATION",
  "PARTIAL_SUPPORT",
  "UNSUPPORTED",
] as const;
export type M67MatchTier = (typeof M67_MATCH_TIERS)[number];

export const M67_DOMAIN_CATEGORIES = [
  "MATHEMATICS",
  "PHYSICS",
  "CHEMISTRY",
  "BIOLOGY",
  "ASTRONOMY",
  "COMPUTER_SCIENCE",
  "ENGINEERING",
  "EARTH_SCIENCE_GEOGRAPHY",
  "ECONOMICS",
] as const;
export type M67DomainCategory = (typeof M67_DOMAIN_CATEGORIES)[number];

export const M67_COMPONENT_IDS = [
  "opening_hook",
  "context_introduction",
  "concept_explanation",
  "mathematical_derivation",
  "scientific_mechanism",
  "visual_demonstration",
  "simulation",
  "comparison",
  "experiment",
  "real_world_application",
  "misconception_correction",
  "limitations",
  "summary",
  "closing",
] as const;
export type M67ComponentId = (typeof M67_COMPONENT_IDS)[number];

export interface TemplateSceneComponent {
  component_id: M67ComponentId;
  name: string;
  description: string;
  version: string;
  dependencies: M67ComponentId[];
  input_contract: { contract_type: string; required_fields: string[] };
  output_contract: { contract_type: string; required_fields: string[] };
  resource_requirements: { cpu_units: number; ram_mb: number };
  duration_estimate_sec: number;
  validation_requirements: string[];
}

export interface ValidationLayerResult {
  layer: "STRUCTURAL" | "WORKFLOW" | "DOMAIN" | "KNOWLEDGE" | "RESOURCE" | "QUALITY";
  ok: boolean;
  critical_failures: string[];
  warnings: string[];
}

export interface TemplateValidationReport {
  template_id: string;
  version: string;
  ok: boolean;
  validated_at: string;
  layers: ValidationLayerResult[];
  critical_failures: string[];
  warnings: string[];
}

export interface ProductionTemplate {
  template_id: string;
  name: string;
  description: string;
  version: string;
  state: M67TemplateState;
  capability_status: M67CapabilityStatus;
  category: M67DomainCategory;
  supported_domains: DomainId[];
  supported_topics: string[];
  required_capabilities: string[];
  optional_capabilities: string[];
  input_schema: {
    required_fields: string[];
    optional_fields: string[];
    supported_languages: Array<"en" | "vi">;
    supported_orientations: Array<"vertical_9x16" | "landscape_16x9">;
  };
  knowledge_policy: {
    require_consulted_sources: boolean;
    require_claim_provenance: boolean;
    block_on_critical_contradiction: boolean;
    require_explicit_limitations: boolean;
    require_scale_or_analogy_disclosure: boolean;
  };
  research_policy: {
    local_first: boolean;
    allow_paid_apis: false;
    minimum_verified_claims: number;
    domain_plugin_required: DomainId | null;
  };
  explanation_strategy: {
    pedagogical_order: string[];
    default_complexity: "beginner" | "intermediate" | "advanced";
    require_worked_example: boolean;
  };
  script_strategy: {
    target_wpm: number;
    max_sentence_words: number;
    distinguish_analogy_from_fact: boolean;
  };
  storyboard_strategy: {
    default_scene_count: number;
    min_scene_sec: number;
    max_scene_sec: number;
  };
  visual_strategy: {
    primary_representations: string[];
    uses_3d: boolean;
    require_finite_geometry: boolean;
  };
  animation_strategy: {
    default_density: "low" | "medium" | "high";
    deterministic_state_sync: boolean;
  };
  audio_strategy: {
    codec: "aac";
    sample_rate_hz: number;
    tts_provider: "free_local_edge_or_sapi";
    music_ducking_db: number;
  };
  rendering_strategy: {
    video_codec: "h264";
    default_fps: number;
    vertical_resolution: { width: number; height: number };
    landscape_resolution: { width: number; height: number };
    requires_gpu: boolean;
  };
  quality_policy: {
    require_ffprobe_verification: boolean;
    require_sha256_integrity: boolean;
    require_subtitle_sync: boolean;
    require_scientific_gate_pass: boolean;
    human_review_default: "NOT_VERIFIED";
  };
  resource_profile: {
    cpu_units: number;
    ram_mb: number;
    vram_mb: number;
    disk_mb: number;
    requires_render_worker: boolean;
  };
  component_ids: M67ComponentId[];
  workflow_definition: WorkflowDefinition;
  compatibility: {
    min_engine_version: string;
    m62_workflow_compatible: boolean;
    m64_artifact_compatible: boolean;
    m65_traceability_compatible: boolean;
    m66_multijob_compatible: boolean;
  };
  metadata: {
    author: string;
    tags: string[];
    known_limitations: string[];
    m64_artifact_id: string | null;
    created_at: string;
    updated_at: string;
  };
  validation_result: TemplateValidationReport | null;
}

export interface TemplateVersionComparison {
  template_id: string;
  from_version: string;
  to_version: string;
  changed_fields: string[];
  added_components: M67ComponentId[];
  removed_components: M67ComponentId[];
  capability_changed: boolean;
  breaking_workflow_change: boolean;
}

export interface TemplateSelectionRequest {
  topic: string;
  domain_hint?: DomainId;
  learning_objective?: string;
  complexity?: "beginner" | "intermediate" | "advanced";
  target_audience?: string;
  desired_duration_sec?: number;
  aspect_ratio?: "vertical_9x16" | "landscape_16x9";
  language?: "en" | "vi";
  available_capabilities?: string[];
  max_ram_mb?: number;
  require_strict_evidence?: boolean;
}

export interface TemplateSelectionCandidate {
  template_id: string;
  version: string;
  name: string;
  category: M67DomainCategory;
  capability_status: M67CapabilityStatus;
  match_tier: M67MatchTier;
  score: number;
  reasons: string[];
  missing_capabilities: string[];
}

export interface TemplateSelectionResult {
  topic: string;
  detected_domain: DomainId | null;
  detected_concept: string | null;
  selected: TemplateSelectionCandidate | null;
  match_tier: M67MatchTier;
  explanation: string;
  required_visual_representations: string[];
  scientific_validation_requirements: string[];
  alternatives: TemplateSelectionCandidate[];
  selected_at: string;
}

export interface AdaptiveProductionPlan {
  plan_id: string;
  topic: string;
  selected_template_id: string;
  selected_template_version: string;
  capability_status: M67CapabilityStatus;
  match_tier: M67MatchTier;
  alternative_template_ids: string[];
  selection_reasons: string[];
  missing_capabilities: string[];
  adapted_parameters: {
    narrative_components: M67ComponentId[];
    explanation_order: string[];
    visual_style: string;
    scene_count: number;
    animation_density: "low" | "medium" | "high";
    narration_wpm: number;
    subtitle_density: "compact" | "balanced" | "detailed";
    rendering_profile: {
      width: number;
      height: number;
      fps: number;
      codec: "h264";
      uses_3d: boolean;
    };
    qc_thresholds: {
      scientific_accuracy_hard_gate: true;
      require_explicit_limitations: boolean;
      max_subtitle_overflow_sec: number;
    };
  };
  adaptation_decisions: string[];
  expected_artifacts: string[];
  resource_estimate: {
    cpu_units: number;
    ram_mb: number;
    disk_mb: number;
    estimated_duration_sec: number;
  };
  validation_requirements: string[];
  known_limitations: string[];
  executable: boolean;
  created_at: string;
}

export interface TemplateExecutionRecord {
  execution_record_id: string;
  template_id: string;
  template_version: string;
  job_id: string;
  workflow_execution_id: string | null;
  topic: string;
  domain_id: string | null;
  selection_explanation: string;
  adaptation_decisions: string[];
  status: "COMPLETED" | "PARTIAL" | "FAILED" | "BLOCKED";
  artifact_ids: string[];
  mp4_path: string | null;
  mp4_sha256: string | null;
  scientific_qc_verdict: string;
  technical_qc_verdict: string;
  human_review_status: "NOT_VERIFIED";
  render_duration_ms: number | null;
  measured_cpu_ms: number | null;
  measured_peak_ram_mb: number | null;
  retry_count: number;
  qc_failure_categories: string[];
  scientific_failure_count: number;
  integrity_failure_count: number;
  executed_at: string;
}

export interface TemplatePerformanceSummary {
  template_id: string;
  template_version: string;
  measured: {
    total_executions: number;
    completed_count: number;
    failed_count: number;
    blocked_count: number;
    workflow_success_rate: number | null;
    avg_render_duration_ms: number | null;
    avg_cpu_ms: number | null;
    avg_peak_ram_mb: number | null;
    avg_retry_frequency: number | null;
    qc_failure_categories: Record<string, number>;
    scientific_validation_failures: number;
    artifact_integrity_failures: number;
    paid_api_cost_usd: 0;
  };
  estimated: {
    expected_cpu_units: number;
    expected_ram_mb: number;
    expected_disk_mb: number;
  };
  unknown: {
    audience_engagement_rate: "UNKNOWN";
    viewer_retention_curve: "UNKNOWN";
    human_pedagogical_rating: "UNKNOWN";
  };
}

export interface TemplateRecommendation {
  recommendation_id: string;
  affected_template_id: string;
  affected_version: string;
  recommendation_type:
    | "ADD_SCENE_COMPONENT"
    | "IMPROVE_EXPLANATION_ORDER"
    | "CHANGE_VISUALIZATION_METHOD"
    | "IMPROVE_SUBTITLE_DENSITY"
    | "ADJUST_RENDER_PROFILE"
    | "ADD_SCIENTIFIC_LIMITATIONS"
    | "ADD_MISCONCEPTION_CORRECTION";
  summary: string;
  evidence: string[];
  expected_benefit: string;
  potential_risk: string;
  validation_requirement: string;
  status: "PENDING_REVIEW" | "APPLIED_AS_NEW_VERSION" | "REJECTED";
  auto_applied: false;
  created_at: string;
}
