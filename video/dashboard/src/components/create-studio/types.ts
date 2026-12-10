import type { UiLang } from "@/lib/uiLocale";

export type CapabilityStatus = "IMPLEMENTED" | "PARTIAL" | "EXPERIMENTAL" | "UNSUPPORTED";

export interface DomainCap {
  id: string;
  label_vi: string;
  label_en: string;
  capability_status: CapabilityStatus;
  m42_plugin_supported: boolean;
  m44_dynamic_motion: boolean;
  example_topics: string[];
  note: string;
}

export interface CreateCapabilities {
  version: string;
  workflow_id: string;
  workflow_version: string;
  domains: DomainCap[];
  templates: {
    total: number;
    items: Array<{
      template_id: string;
      name: string;
      version: string;
      category: string;
      capability_status: CapabilityStatus;
    }>;
  };
  host: {
    cpu_cores: number;
    total_ram_mb: number;
    free_ram_mb: number;
    gpu_available: boolean;
    gpu_note: string;
  };
  scheduler: {
    max_concurrent_jobs: number;
    max_concurrent_renders: number;
    active_jobs: number;
    active_renders: number;
    queued_jobs: number;
  };
  artifact_registry: { total_artifacts: number; unique_blobs: number };
  multi_job: { active_jobs: number; queued_jobs: number; batches: number };
}

export interface StageContract {
  stage_id: string;
  stage_name: string;
  service_owner: "M6" | "M4";
  status: string;
  duration_ms: number;
  retry_eligible: boolean;
  retry_count: number;
  reused_from_checkpoint?: boolean;
  output_summary: Record<string, unknown>;
  error: { category: string; message: string; recovery_recommendation: string } | null;
}

export interface UnifiedCreateJob {
  create_job_id: string;
  request_id: string;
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
  domain_capability_status: CapabilityStatus;
  resource_allocation_ids: string[];
  status: string;
  current_stage: string | null;
  progress_pct: number;
  completed_stage_count: number;
  total_stage_count: number;
  request: {
    topic: string;
    description?: string;
    domain: string;
    language: string;
    duration: number;
    aspect_ratio: string;
    resolution: string;
    visual_style: string;
    production_mode: string;
  };
  stages: StageContract[];
  video: {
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
    preview_url: string | null;
    download_url: string | null;
  };
  script_segments: Array<{
    segment_id: string;
    text: string;
    start_sec: number;
    end_sec: number;
    claim_ids: string[];
  }>;
  full_script_text: string | null;
  storyboard_scenes: Array<{
    scene_id: string;
    title: string;
    visual_goal: string;
    duration_sec: number;
    camera_note?: string;
  }>;
  subtitles: Array<{ index: number; start: string; end: string; text: string }>;
  scientific_qc: {
    status: string;
    verified_claims: number;
    total_claims: number;
    disputed_claims: number;
    sources_count: number;
    consulted_sources_count: number;
    gate_passed: boolean;
    warnings: string[];
  };
  technical_qc: {
    status: string;
    overall_score: number | null;
    checks: Array<{ id: string; label: string; passed: boolean; detail: string }>;
    warnings: string[];
  };
  sources: Array<{
    source_id: string;
    title: string;
    kind: string;
    consulted: boolean;
    url?: string | null;
  }>;
  artifacts: Array<{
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
  }>;
  traceability: {
    chain_stages: string[];
    all_scenes_grounded: boolean;
    flagged_scene_count: number;
    scientific_status: string;
    claims: Array<{ claim_id: string; text: string; verification_status: string; source_ids: string[] }>;
    scenes: Array<{
      scene_id: string;
      title: string;
      claim_ids: string[];
      source_ids: string[];
      timecode_range: string;
      validation_status: string;
    }>;
  } | null;
  logs: Array<{ timestamp: string; level: string; stage: string; message: string }>;
  progress_milestones?: Array<{
    key: string;
    label: string;
    status: "COMPLETED" | "RUNNING" | "WAITING" | "FAILED" | "BLOCKED" | "SKIPPED";
    backedByStages: string[];
  }>;
  m7_intelligence?: {
    m710_plan_id: string;
    production_mode: string;
    domain: string;
    selected_template: string;
    research_depth: string;
    explanation_strategy: string;
    narrative_structure: string;
    simulation_required: boolean;
    simulation_status: string;
    audio_provider: string;
    selected_skills: Array<{ skillId: string; role: string; skillFileExists: boolean }>;
    m79_evaluation: {
      report_id: string;
      before_status: string;
      after_status: string;
      resolved_defect_codes: string[];
      human_review_status: string;
      verification_taxonomy: {
        automatically_verified: string[];
        model_assisted_assessment: string[];
        human_reviewed: string[];
        not_verified: string[];
      };
    } | null;
  } | null;
  error: {
    stage: string;
    category: string;
    message: string;
    retry_eligible: boolean;
    recovery_recommendation: string;
  } | null;
  warnings: string[];
  observability?: {
    job_id: string;
    trace_id: string | null;
    correlation_id: string | null;
    queue_wait_ms: number;
    execution_duration_ms: number;
    retry_attempts: number;
    recovery_status: "NONE" | "RECOVERING" | "VERIFIED_RECOVERED" | "RECOVERY_FAILED" | "RECOVERY_REFUSED";
    worker_state: {
      worker_id: string;
      worker_type: string;
      pid: number;
      status: string;
      last_heartbeat_at: string;
    } | null;
    resource_pressure: {
      level: string;
      admit_new_jobs: boolean;
      effective_max_concurrent_renders: number;
      use_cpu_fallback: boolean;
      reasons: string[];
    } | null;
    active_incidents: Array<{
      incident_id: string;
      severity: string;
      status: string;
      category: string;
      title: string;
      occurrence_count: number;
      suspected_cause: string;
      confirmed_cause: string | null;
      resolution_evidence: string | null;
    }>;
    diagnoses: Array<{
      diagnosis_id: string;
      category: string;
      status: string;
      suspected_cause: string;
      confidence: number;
      recommended_action: string;
    }>;
    recovery_history: Array<{
      recovery_id: string;
      action_type: string;
      attempt: number;
      max_attempts: number;
      backoff_ms: number;
      status: string;
      preserved_checkpoints: string[];
      regenerated_stages: string[];
      verification_detail: string;
      reason: string;
      started_at: string;
      completed_at: string | null;
    }>;
    trace_summary: {
      trace_id: string;
      correlation_id: string;
      total_queue_wait_ms: number;
      total_execution_ms: number;
      spans: Array<{
        span_id: string;
        stage_name: string;
        component: string;
        attempt: number;
        queue_wait_ms: number;
        execution_duration_ms: number;
        status: string;
        error_message: string | null;
      }>;
    } | null;
  } | null;
  audit_events: Array<{
    timestamp: string;
    action: string;
    from_status: string | null;
    to_status: string | null;
    detail: string;
  }>;
  created_at: string;
  updated_at: string;
}

export interface M71UnderstandingPlanView {
  plan_id: string;
  understanding: {
    topic_id: string;
    original_input: string;
    normalized_topic: string;
    topic_summary: string;
    primary_domain: string;
    secondary_domains: string[];
    topic_type: string;
    user_intent: { primary_intent: string; description: string };
    learning_objectives: string[];
    target_audience: string;
    complexity: string;
    abstraction_level: string;
    scope: { level: string };
    ambiguity: {
      is_ambiguous: boolean;
      clarification_required: boolean;
      clarification_questions: string[];
      alternate_interpretations: Array<{ interpretation: string; domain_id: string }>;
      scope_problems: string[];
    };
    unresolved_questions: string[];
    understanding_status: string;
  };
  domain_classification: {
    primary_domain: { domain_id: string; name: string; capability_status: CapabilityStatus };
    supporting_domains: Array<{ domain_id: string; name: string; capability_status: CapabilityStatus }>;
    is_interdisciplinary: boolean;
  };
  concept_decomposition: {
    concepts: Array<{
      concept_id: string;
      canonical_name: string;
      domain: string;
      abstraction_level: string;
      prerequisite_concepts: string[];
    }>;
  };
  prerequisite_graph: {
    has_cycle: boolean;
    max_depth: number;
    topological_order: string[];
    missing_prerequisites: Array<{ concept_id: string; missing_prerequisite_name: string }>;
  };
  complexity_analysis: {
    category: string;
    composite_structural_score: number;
    abstraction_level: string;
  };
  misconceptions: Array<{
    misconception_id: string;
    description: string;
    severity: string;
  }>;
  knowledge_gaps: Array<{
    gap_id: string;
    category: string;
    classification: string;
    description: string;
  }>;
  recommended_visualizations: Array<{
    representation_type: string;
    educational_purpose: string;
    support_status: CapabilityStatus;
  }>;
  production_constraints: {
    m4_capability_status: CapabilityStatus;
    m4_production_supported: boolean;
    blocking_reasons: string[];
  };
}

export interface PlanPreviewData {
  valid: boolean;
  detected_domain: string | null;
  detected_concept: string | null;
  domain_capability_status: CapabilityStatus;
  m42_supported: boolean;
  topic_understanding?: M71UnderstandingPlanView | null;
  template: {
    template_id: string;
    name: string;
    version: string;
    category: string;
    capability_status: CapabilityStatus;
    match_tier: string;
    explanation: string;
    components: string[];
  } | null;
  workflow: {
    workflow_id: string;
    version: string;
    total_stages: number;
    conditional_branches: string[];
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
    execution_target: string;
  };
  warnings: string[];
  errors: Array<{ category: string; message: string }>;
}

export interface M74PlanPreview {
  explanation_id: string;
  topic: string;
  domain: string;
  status: string;
  version: number;
  audience_profile: { audience_level: string; explanation_depth: string; was_defaulted: boolean };
  core_concepts: Array<{ concept_id: string; name: string; summary: string }>;
  explanation_strategy: { primary_strategy: string; selected_styles: string[]; selected_progressive_levels: string[] };
  difficulty_profile: { overall_band: string; composite_estimate_0_to_1: number };
  limitations: string[];
  explanation_segments: Array<{ segment_id: string; explanation_level: string; key_message: string; estimated_duration: number }>;
  quality_report: { scientific_accuracy_hard_gate_passed: boolean; weighted_structural_score_0_to_1: number };
}

export interface M75PlanPreview {
  visual_plan_id: string;
  topic: string;
  domain: string;
  visual_style: string;
  status: string;
  representation_decisions: Array<{
    decision_id: string;
    concept_name: string;
    selected_representation: string;
    render_3d_classification: string;
    known_limitations: string[];
  }>;
  motion_direction: {
    events: Array<{ motion_id: string; motion_type: string; causality: string; start_sec: number; duration_sec: number }>;
  };
  rendering_requirements: {
    primary_3d_classification: string;
    m44_scene_builder_id: string;
    runtime_capabilities: { honest_3d_note: string };
  };
  scientific_constraints: string[];
  quality_report: { scientific_visual_hard_gate_passed: boolean; weighted_score_0_to_1: number };
}

export interface M77PlanPreview {
  id: string;
  topic: string;
  narrativeStructure: string;
  narrativeStyle: string;
  centralQuestion: string;
  validationStatus: string;
  openingHook: { hookType: string; text: string };
  persona: { label: string };
  estimatedDuration: number;
  evaluation: { overallStatus: string; hardGatesPassed: boolean; passCount: number };
  factualIntegrity: { passed: boolean; checkedStatementCount: number };
  narrativeBeats: Array<{ beatId: string; role: string; title: string; estimatedDurationSec: number }>;
  limitations: string[];
}

export interface M77VariantSummary {
  selectedVariantId: string | null;
  selectionEvidence: string;
  variants: Array<{ variantId: string; label: string; narrativeStructure: string; narrativeStyle: string }>;
}

export interface M78PlanPreview {
  id: string;
  status: string;
  language: string;
  narrationStyle: string;
  deliveryStyle: string;
  durationSec: number;
  providerSelection: {
    selectedProvider: string;
    selectedVoice: { voiceId: string; locale: string } | null;
    fallbackChain: string[];
    capabilityStatus: string;
  };
  musicDirection: { profile: string; enabled: boolean; deliberateNoMusic: boolean; licenseStatus: string };
  soundDesignDirection: { enabled: boolean; sonificationCount: number; illustrativeCount: number };
  mixingProfile: { profileId: string; targetIntegratedLufs: number; maxTruePeakDbtp: number };
  pronunciationProfile: { appliedEntries: Array<{ originalTerm: string; spokenForm: string }>; reviewRequired: boolean };
  limitations: string[];
}

export interface M79QualityReportPreview {
  id: string;
  version: number;
  overallStatus: string;
  statusRationale: string;
  evaluationDimensions: Record<string, { status: string; score: number | null }>;
  objectiveCoverageMatrix: Array<{ objectiveId: string; statement: string; status: string }>;
  criticalFindings: Array<{ code: string; description: string; affectedSegmentOrTimestamp: string }>;
  majorDefects: Array<{ code: string; description: string; affectedSegmentOrTimestamp: string }>;
  optimizationRecommendations: Array<{ priority: number; category: string; action: string }>;
  humanReview: { status: string; requiredCategories: string[] };
  unresolvedRisks: string[];
}

export interface M710PlanPreview {
  id: string;
  productionMode: string;
  domain: string;
  status: string;
  decisionRationale: string;
  productionTemplate: { templateId: string; reason: string };
  researchPlan: { depth: string; readiness: string };
  explanationPlan: { strategy: string };
  narrativePlan: { structure: string; style: string };
  visualDirectionPlan: { representations: string[]; resolution: string; aspectRatio: string };
  simulationPlan: { required: boolean; status: string; honestyNote: string };
  audioDirectionPlan: { providerSelected: string; musicProfile: string };
  decisions: Array<{ decisionId: string; category: string; selectedOption: string; reason: string }>;
  unavailableCapabilities: Array<{ capability: string; status: string; detail: string }>;
}

export type ResultTabId =
  | "overview"
  | "workflow"
  | "script"
  | "artifacts"
  | "traceability"
  | "logs"
  | "observability";

export interface CreateUnifiedStudioProps {
  uiLang: UiLang;
  externalTopic?: string;
  externalLanguage?: string;
  externalAudience?: string;
  onSyncTopic?: (topic: string) => void;
}

export const ACTIVE_JOB_STORAGE_KEY = "mathbits_m671_active_create_job_id";
export const TERMINAL_STATUSES = new Set(["COMPLETED", "FAILED", "PARTIAL", "BLOCKED", "CANCELLED"]);

export const QUICK_SAMPLE_TOPICS = [
  "Fourier Series and Signal Reconstruction",
  "Electromagnetic Induction",
  "Photosynthesis",
  "Neural Network Backpropagation",
  "Molecular Orbitals and Chemical Bonding",
  "Merge Sort Algorithm Visualization",
] as const;

export function statusTone(status: string): string {
  switch (status) {
    case "COMPLETED":
    case "SUCCEEDED":
    case "PASSED":
    case "VERIFIED":
    case "SCIENTIFICALLY_VERIFIED":
    case "IMPLEMENTED":
      return "border-emerald-600/70 bg-emerald-950/50 text-emerald-200";
    case "PARTIAL":
    case "PARTIALLY_VERIFIED":
    case "PAUSED":
    case "EXPERIMENTAL":
      return "border-amber-600/70 bg-amber-950/50 text-amber-200";
    case "RUNNING":
    case "RENDERING":
    case "QUALITY_CONTROL":
    case "QUEUED":
    case "WAITING_FOR_RESOURCES":
      return "border-cyan-600/70 bg-cyan-950/50 text-cyan-200";
    case "FAILED":
    case "BLOCKED":
    case "UNSUPPORTED":
    case "DISPUTED":
    case "MISMATCH":
      return "border-rose-600/70 bg-rose-950/50 text-rose-200";
    default:
      return "border-gray-700 bg-gray-900 text-gray-300";
  }
}
