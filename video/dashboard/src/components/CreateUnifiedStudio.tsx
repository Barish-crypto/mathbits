"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { parseFetchJson } from "@/lib/parseFetchJson";
import type { UiLang } from "@/lib/uiLocale";

type CapabilityStatus = "IMPLEMENTED" | "PARTIAL" | "EXPERIMENTAL" | "UNSUPPORTED";

interface DomainCap {
  id: string;
  label_vi: string;
  label_en: string;
  capability_status: CapabilityStatus;
  m42_plugin_supported: boolean;
  m44_dynamic_motion: boolean;
  example_topics: string[];
  note: string;
}

interface CreateCapabilities {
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

interface StageContract {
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

interface UnifiedCreateJob {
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

interface M71UnderstandingPlanView {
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

interface PlanPreviewData {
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

const ACTIVE_JOB_STORAGE_KEY = "mathbits_m671_active_create_job_id";
const TERMINAL_STATUSES = new Set(["COMPLETED", "FAILED", "PARTIAL", "BLOCKED", "CANCELLED"]);

function statusTone(status: string): string {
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

interface CreateUnifiedStudioProps {
  uiLang: UiLang;
  externalTopic?: string;
  externalLanguage?: string;
  externalAudience?: string;
  onSyncTopic?: (topic: string) => void;
}

export function CreateUnifiedStudio({
  uiLang,
  externalTopic,
  externalLanguage,
  externalAudience,
  onSyncTopic,
}: CreateUnifiedStudioProps) {
  const [caps, setCaps] = useState<CreateCapabilities | null>(null);
  const [topic, setTopic] = useState(externalTopic || "");
  const [description, setDescription] = useState("");
  const [domain, setDomain] = useState("auto");
  const [objectivesText, setObjectivesText] = useState("");
  const [audience, setAudience] = useState(externalAudience || "");
  const [language, setLanguage] = useState<"vi" | "en">(externalLanguage === "en" ? "en" : "vi");
  const [duration, setDuration] = useState(52);
  const [aspectRatio, setAspectRatio] = useState<"vertical_9x16" | "landscape_16x9">("vertical_9x16");
  const [resolution, setResolution] = useState<"720p" | "1080p">("1080p");
  const [visualStyle, setVisualStyle] = useState("scientific_precision");
  const [narrationEnabled, setNarrationEnabled] = useState(true);
  const [audioMode, setAudioMode] = useState<"voice_and_music" | "music_only">("voice_and_music");
  const [subtitlesEnabled, setSubtitlesEnabled] = useState(true);
  const [subtitleBurnIn, setSubtitleBurnIn] = useState(true);
  const [qualityTier, setQualityTier] = useState<"standard" | "high" | "strict_scientific">("high");
  const [complexity, setComplexity] = useState<"beginner" | "intermediate" | "advanced">("intermediate");
  const [templateMode, setTemplateMode] = useState<"auto" | "manual">("auto");
  const [manualTemplateId, setManualTemplateId] = useState("");
  const [productionMode, setProductionMode] = useState<"full_video" | "plan_and_evidence_only">("full_video");
  const [priority, setPriority] = useState<"low" | "normal" | "high" | "urgent">("normal");
  const [showAdvanced, setShowAdvanced] = useState(false);

  // M7.4 Adaptive Explanation Controls (auto mode default — never overwhelms user)
  const [m74Mode, setM74Mode] = useState<"auto" | "custom">("auto");
  const [m74ShowControls, setM74ShowControls] = useState(false);
  const [m74AudienceLevel, setM74AudienceLevel] = useState("GENERAL_PUBLIC");
  const [m74Depth, setM74Depth] = useState("STANDARD");
  const [m74Style, setM74Style] = useState("VISUAL");
  const [m74MathDepth, setM74MathDepth] = useState<"NONE" | "INTUITIVE" | "STANDARD" | "RIGOROUS">("STANDARD");
  const [m74ExampleIntensity, setM74ExampleIntensity] = useState<"LIGHT" | "BALANCED" | "RICH">("BALANCED");
  const [m74AnalogyPref, setM74AnalogyPref] = useState<"NONE" | "CAREFUL_BOUNDED" | "PROMINENT_BOUNDED">("CAREFUL_BOUNDED");
  const [m74VisualPref, setM74VisualPref] = useState<"AUTO" | "DIAGRAM_FIRST" | "ANIMATION_FIRST" | "SIMULATION_FIRST">("AUTO");
  const [m74PacingPref, setM74PacingPref] = useState<"RELAXED" | "BALANCED" | "DENSE">("BALANCED");
  const [m74MisconceptionCov, setM74MisconceptionCov] = useState<"ESSENTIAL" | "COMPREHENSIVE">("COMPREHENSIVE");
  const [m74Plan, setM74Plan] = useState<{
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
  } | null>(null);
  const [m74Busy, setM74Busy] = useState(false);

  // M7.5 Autonomous Visual Director Controls (Default AUTO + Optional Custom)
  const [m75ShowControls, setM75ShowControls] = useState(false);
  const [m75Mode, setM75Mode] = useState<"AUTO" | "CUSTOM">("AUTO");
  const [m75Style, setM75Style] = useState("SCIENTIFIC_MINIMALISM");
  const [m75DimPref, setM75DimPref] = useState<"AUTO" | "2D" | "3D">("AUTO");
  const [m75DiagramIntensity, setM75DiagramIntensity] = useState<"LOW" | "MEDIUM" | "HIGH">("MEDIUM");
  const [m75AnimIntensity, setM75AnimIntensity] = useState<"LOW" | "MEDIUM" | "HIGH">("MEDIUM");
  const [m75SciDetail, setM75SciDetail] = useState<"CONCEPTUAL" | "STANDARD" | "RIGOROUS">("STANDARD");
  const [m75CameraMove, setM75CameraMove] = useState<"MINIMAL" | "BALANCED" | "DYNAMIC">("BALANCED");
  const [m75Complexity, setM75Complexity] = useState<"SIMPLE" | "BALANCED" | "RICH">("BALANCED");
  const [m75Cinematic, setM75Cinematic] = useState<"LOW" | "MEDIUM" | "HIGH">("MEDIUM");
  const [m75ColorDir, setM75ColorDir] = useState<"AUTO" | "DARK_HIGH_CONTRAST" | "CLEAN_BRIGHT" | "DOMAIN_NATIVE">("AUTO");
  const [m75Plan, setM75Plan] = useState<{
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
  } | null>(null);
  const [m75Busy, setM75Busy] = useState(false);

  // M7.7 Universal Narrative & Storytelling Intelligence Controls (Default AUTO)
  const [m77ShowControls, setM77ShowControls] = useState(false);
  const [m77Mode, setM77Mode] = useState<"AUTO" | "CUSTOM">("AUTO");
  const [m77Style, setM77Style] = useState("EDUCATIONAL_EXPLAINER");
  const [m77Structure, setM77Structure] = useState("AUTO");
  const [m77HookType, setM77HookType] = useState("AUTO");
  const [m77Persona, setM77Persona] = useState("AUTO");
  const [m77DurationPreset, setM77DurationPreset] = useState<"30s" | "60s" | "3m" | "5m" | "10m" | "long_form">("60s");
  const [m77CompareVariants, setM77CompareVariants] = useState(false);
  const [m77Plan, setM77Plan] = useState<{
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
  } | null>(null);
  const [m77VariantSummary, setM77VariantSummary] = useState<{
    selectedVariantId: string | null;
    selectionEvidence: string;
    variants: Array<{ variantId: string; label: string; narrativeStructure: string; narrativeStyle: string }>;
  } | null>(null);
  const [m77Busy, setM77Busy] = useState(false);

  // M7.8 Adaptive Audio Intelligence controls (strictly mapped to implemented backend capabilities)
  const [m78ShowControls, setM78ShowControls] = useState(false);
  const [m78NarrationEnabled, setM78NarrationEnabled] = useState(true);
  const [m78Provider, setM78Provider] = useState<"auto" | "edge_tts" | "sapi_tts">("auto");
  const [m78DeliveryStyle, setM78DeliveryStyle] = useState("neutral_educational");
  const [m78SpeechPace, setM78SpeechPace] = useState<"slow" | "normal" | "brisk">("normal");
  const [m78MusicEnabled, setM78MusicEnabled] = useState(true);
  const [m78MusicStyle, setM78MusicStyle] = useState("calm_educational");
  const [m78SfxEnabled, setM78SfxEnabled] = useState(true);
  const [m78VoiceOnly, setM78VoiceOnly] = useState(false);
  const [m78AudioDesc, setM78AudioDesc] = useState(false);
  const [m78QualityProfile, setM78QualityProfile] = useState("educational_standard");
  const [m78Busy, setM78Busy] = useState(false);
  const [m78Plan, setM78Plan] = useState<{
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
  } | null>(null);

  // M7.9 Educational Quality Evaluation & Optimization state
  const [m79Busy, setM79Busy] = useState(false);
  const [m79Report, setM79Report] = useState<{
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
  } | null>(null);

  // M7.10 Universal Autonomous Production Intelligence state
  const [m710Mode, setM710Mode] = useState<
    "FAST" | "STANDARD" | "DEEP_RESEARCH" | "SCIENTIFIC_DOCUMENTARY" | "VISUAL_EXPLORATION" | "FULL_AUTONOMOUS"
  >("STANDARD");
  const [m710Busy, setM710Busy] = useState(false);
  const [m710Plan, setM710Plan] = useState<{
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
  } | null>(null);

  const [planPreview, setPlanPreview] = useState<PlanPreviewData | null>(null);
  const [planBusy, setPlanBusy] = useState(false);
  const [understandingPlan, setUnderstandingPlan] = useState<M71UnderstandingPlanView | null>(null);
  const [understandingBusy, setUnderstandingBusy] = useState(false);
  const [editedNormalizedTopic, setEditedNormalizedTopic] = useState("");
  const [submitBusy, setSubmitBusy] = useState(false);
  const [actionBusy, setActionBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");

  const [jobsHistory, setJobsHistory] = useState<UnifiedCreateJob[]>([]);
  const [activeJob, setActiveJob] = useState<UnifiedCreateJob | null>(null);
  const [resultTab, setResultTab] = useState<
    "overview" | "workflow" | "script" | "artifacts" | "traceability" | "logs" | "observability"
  >("overview");

  // Sync external catalog click into unified topic input
  useEffect(() => {
    if (externalTopic && externalTopic !== topic) {
      setTopic(externalTopic);
    }
  }, [externalTopic]);

  useEffect(() => {
    setLanguage(externalLanguage === "en" ? "en" : "vi");
  }, [externalLanguage]);

  const buildRequestBody = useCallback(() => {
    const objectives = objectivesText
      .split(/\r?\n/)
      .map((s) => s.trim())
      .filter(Boolean);
    return {
      topic: topic.trim(),
      description: description.trim() || undefined,
      domain,
      learning_objectives: objectives,
      target_audience: audience.trim() || undefined,
      language,
      duration,
      aspect_ratio: aspectRatio,
      resolution,
      visual_style: visualStyle,
      narration_preferences: {
        enabled: narrationEnabled,
        audio_mode: narrationEnabled ? audioMode : "music_only",
      },
      subtitle_preferences: {
        enabled: subtitlesEnabled,
        format: "both",
        burn_in: subtitleBurnIn,
      },
      complexity,
      template_preference: {
        mode: templateMode,
        template_id: templateMode === "manual" ? manualTemplateId || null : null,
      },
      production_mode: productionMode,
      quality_requirements: {
        tier: qualityTier,
        require_scientific_verification: qualityTier !== "standard",
        require_source_traceability: true,
        min_resolution: resolution,
      },
      resource_preferences: {
        priority,
        allow_cpu_fallback: true,
        execution_mode: "parallel_safe",
      },
    };
  }, [
    topic,
    description,
    domain,
    objectivesText,
    audience,
    language,
    duration,
    aspectRatio,
    resolution,
    visualStyle,
    narrationEnabled,
    audioMode,
    subtitlesEnabled,
    subtitleBurnIn,
    complexity,
    templateMode,
    manualTemplateId,
    productionMode,
    qualityTier,
    priority,
  ]);

  const fetchJobById = useCallback(async (jobId: string) => {
    const res = await fetch(`/api/create/jobs/${encodeURIComponent(jobId)}`, { cache: "no-store" });
    const parsed = await parseFetchJson<{ job?: UnifiedCreateJob; error?: string }>(res);
    if (parsed.ok && parsed.data?.job) {
      setActiveJob(parsed.data.job);
      try {
        window.localStorage.setItem(ACTIVE_JOB_STORAGE_KEY, parsed.data.job.create_job_id);
      } catch {
        /* ignore */
      }
      return parsed.data.job;
    }
    return null;
  }, []);

  const refreshHistory = useCallback(async () => {
    const res = await fetch("/api/create/jobs?limit=25", { cache: "no-store" });
    const parsed = await parseFetchJson<{ jobs?: UnifiedCreateJob[] }>(res);
    if (parsed.ok && Array.isArray(parsed.data?.jobs)) {
      setJobsHistory(parsed.data.jobs);
      return parsed.data.jobs;
    }
    return [];
  }, []);

  // Load capabilities + recover active job across page refresh / browser restart
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [capRes, hist] = await Promise.all([
          fetch("/api/create/capabilities", { cache: "no-store" }),
          refreshHistory(),
        ]);
        if (cancelled) return;
        const capParsed = await parseFetchJson<CreateCapabilities>(capRes);
        if (capParsed.ok && capParsed.data) setCaps(capParsed.data);

        const params = new URLSearchParams(window.location.search);
        const urlJobId = params.get("createJobId");
        const storedId = window.localStorage.getItem(ACTIVE_JOB_STORAGE_KEY);
        const targetId = urlJobId || storedId || hist[0]?.create_job_id || null;
        if (targetId && !cancelled) {
          await fetchJobById(targetId);
        }
      } catch {
        /* ignore */
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [fetchJobById, refreshHistory]);

  // Real-time persistent backend polling while active job is non-terminal (ZERO fake timers!)
  useEffect(() => {
    if (!activeJob || TERMINAL_STATUSES.has(activeJob.status)) return;
    const id = activeJob.create_job_id;
    const timer = window.setInterval(async () => {
      const updated = await fetchJobById(id);
      if (updated && TERMINAL_STATUSES.has(updated.status)) {
        void refreshHistory();
      }
    }, 2000);
    return () => window.clearInterval(timer);
  }, [activeJob, fetchJobById, refreshHistory]);

  const handleAnalyzeUnderstanding = async () => {
    setErrorMsg("");
    if (!topic.trim()) {
      setErrorMsg(
        uiLang === "en"
          ? "Please enter a topic first to run M7.1 Topic Understanding."
          : "Vui lòng nhập chủ đề trước khi phân tích M7.1."
      );
      return;
    }
    setUnderstandingBusy(true);
    try {
      const res = await fetch("/api/v1/understanding/interpret", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          topic: topic.trim(),
          language,
          target_audience: audience.trim() || undefined,
          domain_hint: domain !== "auto" ? domain : undefined,
          persist: false,
        }),
      });
      const parsed = await parseFetchJson<{
        success?: boolean;
        data?: { plan?: M71UnderstandingPlanView };
        error?: { message?: string } | string;
      }>(res);
      const plan = parsed.data?.data?.plan;
      if (!plan) {
        const errVal = parsed.data?.error;
        const msg: string =
          typeof errVal === "string"
            ? errVal
            : (errVal && typeof errVal.message === "string" ? errVal.message : "") ||
              (typeof parsed.error === "string" ? parsed.error : "") ||
              `M7.1 analysis failed (${parsed.status})`;
        setErrorMsg(msg);
        setUnderstandingPlan(null);
      } else {
        setUnderstandingPlan(plan);
        setEditedNormalizedTopic(plan.understanding.normalized_topic);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : String(err));
    } finally {
      setUnderstandingBusy(false);
    }
  };

  const handlePreviewExplanation = async () => {
    setErrorMsg("");
    if (!topic.trim()) {
      setErrorMsg(
        uiLang === "en"
          ? "Please enter a topic first to preview M7.4 Adaptive Explanation."
          : "Vui lòng nhập chủ đề trước khi xem trước giải thích M7.4."
      );
      return;
    }
    setM74Busy(true);
    try {
      const config =
        m74Mode === "auto"
          ? { mode: "auto", custom_audience_description: audience.trim() || undefined }
          : {
              mode: "custom",
              audience_level: m74AudienceLevel,
              explanation_depth: m74Depth,
              custom_audience_description: audience.trim() || undefined,
              primary_style: m74Style,
              math_depth: m74MathDepth,
              example_intensity: m74ExampleIntensity,
              analogy_preference: m74AnalogyPref,
              visual_preference: m74VisualPref,
              pacing_preference: m74PacingPref,
              misconception_coverage: m74MisconceptionCov,
            };
      const res = await fetch("/api/v1/explanations/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          topic: topic.trim(),
          domain: domain !== "auto" ? domain : undefined,
          language,
          duration_sec: duration,
          config,
          persist: false,
        }),
      });
      const parsed = await parseFetchJson<{
        success?: boolean;
        data?: { explanation_plan?: typeof m74Plan };
        error?: { message?: string } | string;
      }>(res);
      const plan = parsed.data?.data?.explanation_plan ?? null;
      if (!plan) {
        const errVal = parsed.data?.error;
        const msg =
          typeof errVal === "string"
            ? errVal
            : (errVal && typeof errVal.message === "string" ? errVal.message : "") ||
              `M7.4 explanation preview failed (${parsed.status})`;
        setErrorMsg(msg);
        setM74Plan(null);
      } else {
        setM74Plan(plan);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : String(err));
    } finally {
      setM74Busy(false);
    }
  };

  const handlePreviewVisualDirection = async () => {
    setErrorMsg("");
    if (!topic.trim()) {
      setErrorMsg(
        uiLang === "en"
          ? "Please enter a topic first to preview M7.5 Autonomous Visual Direction."
          : "Vui lòng nhập chủ đề trước khi xem trước đạo diễn hình ảnh M7.5."
      );
      return;
    }
    setM75Busy(true);
    try {
      const config =
        m75Mode === "AUTO"
          ? { mode: "AUTO", aspect_ratio: aspectRatio, target_duration_sec: duration }
          : {
              mode: "CUSTOM",
              visual_style: m75Style,
              dimension_preference: m75DimPref,
              diagram_intensity: m75DiagramIntensity,
              animation_intensity: m75AnimIntensity,
              scientific_detail: m75SciDetail,
              camera_movement: m75CameraMove,
              visual_complexity: m75Complexity,
              cinematic_intensity: m75Cinematic,
              color_direction: m75ColorDir,
              aspect_ratio: aspectRatio,
              target_duration_sec: duration,
            };
      const res = await fetch("/api/v1/visual-director/plan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          topic: topic.trim(),
          explanation_id: m74Plan?.explanation_id,
          config,
          persist: false,
        }),
      });
      const parsed = await parseFetchJson<{
        success?: boolean;
        data?: { visual_direction_plan?: typeof m75Plan };
        error?: { message?: string } | string;
      }>(res);
      const plan = parsed.data?.data?.visual_direction_plan ?? null;
      if (!plan) {
        const errVal = parsed.data?.error;
        const msg =
          typeof errVal === "string"
            ? errVal
            : (errVal && typeof errVal.message === "string" ? errVal.message : "") ||
              `M7.5 visual direction preview failed (${parsed.status})`;
        setErrorMsg(msg);
        setM75Plan(null);
      } else {
        setM75Plan(plan);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : String(err));
    } finally {
      setM75Busy(false);
    }
  };

  const handlePreviewNarrative = async () => {
    if (!topic.trim()) {
      setErrorMsg(uiLang === "en" ? "Enter a topic before previewing narrative plan." : "Vui lòng nhập chủ đề trước.");
      return;
    }
    setErrorMsg(null);
    setM77Busy(true);
    try {
      const endpoint = m77CompareVariants ? "/api/v1/narrative/variants" : "/api/v1/narrative/plan";
      const payload =
        m77Mode === "AUTO"
          ? { topic: topic.trim(), language, durationPreset: m77DurationPreset, persist: false }
          : {
              topic: topic.trim(),
              language,
              durationPreset: m77DurationPreset,
              narrativeStyle: m77Style,
              narrativeStructure: m77Structure === "AUTO" ? undefined : m77Structure,
              hookType: m77HookType === "AUTO" ? undefined : m77HookType,
              personaId: m77Persona === "AUTO" ? undefined : m77Persona,
              persist: false,
            };
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const parsed = await parseFetchJson<{
        success?: boolean;
        data?: {
          narrative_plan?: typeof m77Plan;
          comparison?: typeof m77VariantSummary;
          plans?: Array<NonNullable<typeof m77Plan>>;
        };
        error?: { message?: string } | string;
      }>(res);
      if (m77CompareVariants) {
        const cmp = parsed.data?.data?.comparison ?? null;
        const firstPlan = parsed.data?.data?.plans?.[0] ?? null;
        if (!cmp || !firstPlan) {
          setErrorMsg(`M7.7 narrative variant preview failed (${parsed.status})`);
          setM77Plan(null);
          setM77VariantSummary(null);
        } else {
          setM77VariantSummary(cmp);
          setM77Plan(firstPlan);
        }
      } else {
        const plan = parsed.data?.data?.narrative_plan ?? null;
        if (!plan) {
          setErrorMsg(`M7.7 narrative preview failed (${parsed.status})`);
          setM77Plan(null);
        } else {
          setM77VariantSummary(null);
          setM77Plan(plan);
        }
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : String(err));
    } finally {
      setM77Busy(false);
    }
  };

  const handlePreviewAudio = async () => {
    if (!topic.trim()) {
      setErrorMsg(uiLang === "en" ? "Enter a topic first to preview M7.8 adaptive audio." : "Nhập chủ đề trước khi xem trước âm thanh M7.8.");
      return;
    }
    setErrorMsg("");
    setM78Busy(true);
    try {
      const res = await fetch("/api/v1/audio-intelligence/plan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          topic: topic.trim(),
          language,
          controls: {
            narrationEnabled: m78NarrationEnabled,
            language,
            preferredProvider: m78Provider,
            narrationStyle: m78DeliveryStyle,
            speechPace: m78SpeechPace,
            backgroundMusicEnabled: m78MusicEnabled,
            musicStyle: m78MusicStyle,
            soundEffectsEnabled: m78SfxEnabled,
            voiceOnlyMode: m78VoiceOnly,
            audioDescriptionEnabled: m78AudioDesc,
            audioQualityProfile: m78QualityProfile,
          },
        }),
      });
      const parsed = await parseFetchJson<{
        data?: { audio_plan?: typeof m78Plan };
        error?: { message?: string };
      }>(res);
      const plan = parsed.data?.data?.audio_plan ?? null;
      if (!plan) {
        setErrorMsg(parsed.data?.error?.message || `M7.8 audio preview failed (${parsed.status})`);
        setM78Plan(null);
      } else {
        setM78Plan(plan);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : String(err));
    } finally {
      setM78Busy(false);
    }
  };

  const handlePreviewQuality = async () => {
    if (!topic.trim()) {
      setErrorMsg(uiLang === "en" ? "Enter a topic first to run M7.9 educational quality check." : "Nhập chủ đề trước khi đánh giá chất lượng giáo dục M7.9.");
      return;
    }
    setErrorMsg("");
    setM79Busy(true);
    try {
      const res = await fetch("/api/v1/educational-quality/evaluate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          topic: topic.trim(),
          targetAudience: "general_learners",
          learningObjectives: [
            {
              objectiveId: "lo-1",
              statement: `Understand the core scientific mechanism of ${topic.trim()}`,
              requiredConcepts: [topic.trim().split(/\s+/)[0] || "concept"],
              essential: true,
            },
          ],
          explanationSegments: [
            {
              segmentId: "seg-preview-1",
              title: `Core Mechanism of ${topic.trim()}`,
              text: `This educational preview explains ${topic.trim()} with explicit assumptions, step-by-step definitions, and verifiable scientific boundaries.`,
              hasExample: true,
              caveats: ["Preview evaluation prior to full render; MP4 technical delivery remains NOT_VERIFIED until rendered."],
            },
          ],
        }),
      });
      const parsed = await parseFetchJson<{
        data?: { quality_report?: typeof m79Report };
        error?: { message?: string };
      }>(res);
      const rep = parsed.data?.data?.quality_report ?? null;
      if (!rep) {
        setErrorMsg(parsed.data?.error?.message || `M7.9 quality check failed (${parsed.status})`);
        setM79Report(null);
      } else {
        setM79Report(rep);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : String(err));
    } finally {
      setM79Busy(false);
    }
  };

  const handlePreviewProductionIntelligence = async () => {
    if (!topic.trim()) {
      setErrorMsg(
        uiLang === "en"
          ? "Enter a topic first to preview M7.10 autonomous production intelligence."
          : "Nhập chủ đề trước khi xem kế hoạch trí tuệ sản xuất M7.10."
      );
      return;
    }
    setErrorMsg("");
    setM710Busy(true);
    try {
      const res = await fetch("/api/v1/production-intelligence/plan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          topic: topic.trim(),
          language,
          productionMode: m710Mode,
        }),
      });
      const parsed = await parseFetchJson<{
        data?: { production_plan?: typeof m710Plan };
        error?: { message?: string };
      }>(res);
      const planObj = parsed.data?.data?.production_plan ?? null;
      if (!planObj) {
        setErrorMsg(parsed.data?.error?.message || `M7.10 intelligence preview failed (${parsed.status})`);
        setM710Plan(null);
      } else {
        setM710Plan(planObj);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : String(err));
    } finally {
      setM710Busy(false);
    }
  };

  const handlePreviewPlan = async () => {
    setErrorMsg("");
    setPlanBusy(true);
    try {
      const reqBody = buildRequestBody();
      const [res, underRes] = await Promise.all([
        fetch("/api/create/plan", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(reqBody),
        }),
        topic.trim()
          ? fetch("/api/v1/understanding/interpret", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                topic: topic.trim(),
                language,
                target_audience: audience.trim() || undefined,
                domain_hint: domain !== "auto" ? domain : undefined,
                persist: false,
              }),
            }).catch(() => null)
          : Promise.resolve(null),
      ]);
      const parsed = await parseFetchJson<PlanPreviewData & { error?: string }>(res);
      if (!parsed.data) {
        setErrorMsg(parsed.error || `Plan preview failed (${parsed.status})`);
        setPlanPreview(null);
      } else {
        setPlanPreview(parsed.data);
        if (!parsed.data.valid && parsed.data.errors?.length) {
          setErrorMsg(parsed.data.errors.map((e) => `${e.category}: ${e.message}`).join(" | "));
        }
      }
      if (underRes && underRes.ok) {
        const uParsed = await parseFetchJson<{ data?: { plan?: M71UnderstandingPlanView } }>(underRes);
        const uPlan = uParsed.data?.data?.plan;
        if (uPlan) {
          setUnderstandingPlan(uPlan);
          setEditedNormalizedTopic(uPlan.understanding.normalized_topic);
        }
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : String(err));
    } finally {
      setPlanBusy(false);
    }
  };

  const handleSubmitUnified = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg("");
    if (!topic.trim()) {
      setErrorMsg(
        uiLang === "en"
          ? "Please enter an educational topic before submitting."
          : "Vui lòng nhập chủ đề giáo dục trước khi bắt đầu sản xuất."
      );
      return;
    }
    setSubmitBusy(true);
    try {
      const res = await fetch("/api/create/jobs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(buildRequestBody()),
      });
      const parsed = await parseFetchJson<{
        job?: UnifiedCreateJob;
        error?: string;
        errors?: Array<{ category: string; message: string }>;
      }>(res);
      if (!parsed.ok || !parsed.data?.job) {
        const msg =
          parsed.data?.errors?.map((er) => `${er.category}: ${er.message}`).join(" | ") ||
          parsed.data?.error ||
          parsed.error ||
          `Create submission failed (${parsed.status})`;
        setErrorMsg(msg);
        return;
      }
      const created = parsed.data.job;
      setActiveJob(created);
      setResultTab("workflow");
      try {
        window.localStorage.setItem(ACTIVE_JOB_STORAGE_KEY, created.create_job_id);
        const url = new URL(window.location.href);
        url.searchParams.set("createJobId", created.create_job_id);
        window.history.replaceState({}, "", url.toString());
      } catch {
        /* ignore */
      }
      await refreshHistory();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : String(err));
    } finally {
      setSubmitBusy(false);
    }
  };

  const handleJobAction = async (
    action: "pause" | "resume" | "cancel" | "retry" | "retry_stage",
    stageId?: string
  ) => {
    if (!activeJob) return;
    setActionBusy(true);
    setErrorMsg("");
    try {
      const res = await fetch(
        `/api/create/jobs/${encodeURIComponent(activeJob.create_job_id)}/action`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action, stageId }),
        }
      );
      const parsed = await parseFetchJson<{ job?: UnifiedCreateJob; error?: string }>(res);
      if (!parsed.ok || !parsed.data?.job) {
        setErrorMsg(parsed.data?.error || parsed.error || `Action ${action} failed`);
      } else {
        setActiveJob(parsed.data.job);
        await refreshHistory();
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : String(err));
    } finally {
      setActionBusy(false);
    }
  };

  const selectedDomainInfo = caps?.domains.find((d) => d.id === domain) ?? null;

  return (
    <div className="space-y-6">
      {/* ── M7.11 One-Click Universal Video Creator Hero ── */}
      <section
        data-testid="m711-one-click-hero"
        className="rounded-xl border border-emerald-500/70 bg-gradient-to-br from-slate-950 via-slate-900 to-emerald-950/30 p-5 space-y-4"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <span className="rounded bg-emerald-500/20 border border-emerald-400/50 px-2 py-0.5 text-[11px] font-mono text-emerald-200">
                M7.11 ONE-CLICK CREATE
              </span>
              <h2 className="text-lg font-bold text-white">
                {uiLang === "en"
                  ? "Universal Educational Video Creator"
                  : "Trình Tạo Video Giáo Dục Tự Động Một Chạm"}
              </h2>
            </div>
            <p className="text-xs text-gray-300 mt-1">
              {uiLang === "en"
                ? "Enter a topic and click CREATE VIDEO once — M7 Production Brain, M6 Operating System, M4 Video Engine, and M7.9 Quality Gate run automatically with intelligent defaults."
                : "Nhập chủ đề và bấm CREATE VIDEO đúng một lần — M7, M6, M4 và kiểm định chất lượng M7.9 tự động phối hợp trọn gói."}
            </p>
          </div>
          {caps && (
            <div className="flex flex-wrap gap-2 text-[11px]">
              <span className="rounded border border-emerald-700/60 bg-emerald-950/50 px-2 py-1 text-emerald-200">
                CPU: {caps.host.cpu_cores}c · {caps.host.free_ram_mb}MB free ({caps.host.gpu_available ? "GPU" : "CPU-only"})
              </span>
              <span className="rounded border border-cyan-700/60 bg-cyan-950/50 px-2 py-1 text-cyan-200">
                M6.7: {caps.templates.total} templates
              </span>
              <span className="rounded border border-indigo-700/60 bg-indigo-950/50 px-2 py-1 text-indigo-200">
                M6.4 Artifacts: {caps.artifact_registry.total_artifacts}
              </span>
              <span className="rounded border border-purple-700/60 bg-purple-950/50 px-2 py-1 text-purple-200">
                Queue: {caps.scheduler.active_jobs}/{caps.scheduler.max_concurrent_jobs} active
              </span>
            </div>
          )}
        </div>

        <div className="flex flex-col sm:flex-row gap-3">
          <input
            data-testid="m711-topic-input"
            type="text"
            value={topic}
            onChange={(e) => {
              setTopic(e.target.value);
              onSyncTopic?.(e.target.value);
            }}
            placeholder={
              uiLang === "en"
                ? "Enter any educational topic (e.g. Fourier Series and Signal Reconstruction, Photosynthesis, Merge Sort)"
                : "Nhập chủ đề giáo dục (VD: Giải thích thuyết tương đối rộng, Quang hợp, Merge Sort)"
            }
            className="flex-1 rounded-lg border border-emerald-700/70 bg-slate-950 px-4 py-3 text-sm text-white focus:border-emerald-400 focus:outline-none"
          />
          <button
            data-testid="m711-one-click-submit"
            type="button"
            disabled={submitBusy || !topic.trim()}
            onClick={(e) => void handleSubmitUnified(e as unknown as React.FormEvent)}
            className="rounded-lg bg-emerald-500 hover:bg-emerald-400 px-6 py-3 text-sm font-bold text-slate-950 disabled:opacity-50 whitespace-nowrap"
          >
            {submitBusy
              ? uiLang === "en" ? "Creating Video…" : "Đang tạo video…"
              : "CREATE VIDEO"}
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-gray-400">
          <span>{uiLang === "en" ? "Quick topics:" : "Gợi ý nhanh:"}</span>
          {[
            "Fourier Series and Signal Reconstruction",
            "Electromagnetic Induction",
            "Photosynthesis",
            "Neural Network Backpropagation",
            "Molecular Orbitals and Chemical Bonding",
            "Merge Sort Algorithm Visualization",
          ].map((sample) => (
            <button
              key={sample}
              type="button"
              onClick={() => {
                setTopic(sample);
                onSyncTopic?.(sample);
              }}
              className="rounded border border-emerald-800/60 bg-emerald-950/30 px-2 py-0.5 text-[11px] text-emerald-200 hover:border-emerald-400"
            >
              {sample}
            </button>
          ))}
        </div>
      </section>

      {/* ── Unified Pipeline Architecture Banner + Live M6 Telemetry ── */}
      <section className="rounded-xl border border-cyan-700/60 bg-gradient-to-br from-slate-900 via-gray-900 to-cyan-950/30 p-5 space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <span className="rounded bg-cyan-500/20 border border-cyan-400/50 px-2 py-0.5 text-[11px] font-mono text-cyan-200">
                M6.7.1 UNIFIED CREATE
              </span>
              <h2 className="text-lg font-bold text-white">
                {uiLang === "en"
                  ? "Unified M4 × M6 Educational Video Production Pipeline"
                  : "Luồng Sản Xuất Video Giáo Dục Thống Nhất M4 × M6"}
              </h2>
            </div>
            <p className="text-xs text-gray-300 mt-1">
              CREATE → M7.10 Production Brain (M7.1–M7.8) → M6.1 Job Control Plane → M6.7 Template Selection → M6.2 Executable DAG → M6.3/M6.6 Scheduler → M4 Production Engine → M7.9 Educational Quality Gate → M6.4 SHA256 Artifacts → M6.5 Traceability → Final Video Result.
            </p>
          </div>
        </div>
      </section>

      {/* ── Unified Create Request Form (15 Real Controls) ── */}
      <form
        onSubmit={handleSubmitUnified}
        className="rounded-xl border border-gray-700 bg-gray-900/90 p-5 space-y-5"
      >
        {/* Row 1: Topic + Domain */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <div className="lg:col-span-2">
            <label className="block text-sm font-medium text-gray-200 mb-1.5" htmlFor="unified-topic">
              {uiLang === "en" ? "1. Educational Topic *" : "1. Chủ đề giáo dục *"}
            </label>
            <input
              id="unified-topic"
              type="text"
              value={topic}
              onChange={(e) => {
                setTopic(e.target.value);
                onSyncTopic?.(e.target.value);
              }}
              placeholder={
                uiLang === "en"
                  ? "e.g. Fourier series, Electromagnetic induction, Photosynthesis, Neural network backpropagation"
                  : "VD: Fourier series, Electromagnetic induction, Photosynthesis, Neural network backpropagation"
              }
              className="w-full rounded-lg border border-gray-700 bg-gray-950 px-4 py-2.5 text-sm text-white focus:border-cyan-400 focus:outline-none"
              required
            />
            <div className="mt-2 flex flex-wrap gap-1.5">
              {[
                "Fourier series",
                "Electromagnetic induction",
                "Photosynthesis",
                "Neural network backpropagation",
              ].map((sample) => (
                <button
                  key={sample}
                  type="button"
                  onClick={() => {
                    setTopic(sample);
                    onSyncTopic?.(sample);
                  }}
                  className="rounded border border-cyan-800/60 bg-cyan-950/30 px-2 py-0.5 text-[11px] text-cyan-200 hover:border-cyan-400"
                >
                  {sample}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-200 mb-1.5" htmlFor="unified-domain">
              {uiLang === "en" ? "2. Domain (Auto or 12 Categories)" : "2. Lĩnh vực (Tự nhận diện / 12 ngành)"}
            </label>
            <select
              id="unified-domain"
              value={domain}
              onChange={(e) => setDomain(e.target.value)}
              className="w-full rounded-lg border border-gray-700 bg-gray-950 px-3 py-2.5 text-sm text-white"
            >
              <option value="auto">
                {uiLang === "en" ? "Auto-detect domain (Recommended)" : "Tự động nhận diện (Khuyến nghị)"}
              </option>
              {(caps?.domains ?? []).map((d) => (
                <option key={d.id} value={d.id}>
                  {uiLang === "en" ? d.label_en : d.label_vi} [{d.capability_status}]
                </option>
              ))}
            </select>
            {selectedDomainInfo && (
              <p className="mt-1 text-[11px] text-gray-400">
                <span className={`inline-block rounded border px-1.5 py-0.5 mr-1 text-[10px] font-mono ${statusTone(selectedDomainInfo.capability_status)}`}>
                  {selectedDomainInfo.capability_status}
                </span>
                {selectedDomainInfo.note}
              </p>
            )}
          </div>
        </div>

        {/* Row 2: Description & Learning Objectives */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-gray-300 mb-1" htmlFor="unified-desc">
              {uiLang === "en" ? "3. Topic Description (Optional)" : "3. Mô tả bổ sung (Tùy chọn)"}
            </label>
            <textarea
              id="unified-desc"
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder={
                uiLang === "en"
                  ? "Specific angle, assumptions, or phenomenon to highlight..."
                  : "Góc nhìn, giả định hoặc hiện tượng cần nhấn mạnh..."
              }
              className="w-full rounded-lg border border-gray-700 bg-gray-950 px-3 py-2 text-xs text-white"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-gray-300 mb-1" htmlFor="unified-obj">
              {uiLang === "en" ? "4. Learning Objectives (1 per line)" : "4. Mục tiêu học tập (Mỗi dòng 1 ý)"}
            </label>
            <textarea
              id="unified-obj"
              rows={2}
              value={objectivesText}
              onChange={(e) => setObjectivesText(e.target.value)}
              placeholder={
                uiLang === "en"
                  ? "Understand core mechanism\nInterpret mathematical equation visually"
                  : "Hiểu cơ chế cốt lõi\nLiên hệ công thức với hình ảnh trực quan"
              }
              className="w-full rounded-lg border border-gray-700 bg-gray-950 px-3 py-2 text-xs text-white"
            />
          </div>
        </div>

        {/* Row 3: Audience, Language, Duration, Aspect Ratio, Visual Style */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 text-xs">
          <div>
            <label className="block text-gray-300 mb-1" htmlFor="unified-audience">
              {uiLang === "en" ? "5. Target Audience" : "5. Đối tượng"}
            </label>
            <input
              id="unified-audience"
              type="text"
              value={audience}
              onChange={(e) => setAudience(e.target.value)}
              placeholder={uiLang === "en" ? "High school / STEM" : "Học sinh THPT / STEM"}
              className="w-full rounded-lg border border-gray-700 bg-gray-950 px-2.5 py-2 text-white"
            />
          </div>
          <div>
            <label className="block text-gray-300 mb-1" htmlFor="unified-lang">
              {uiLang === "en" ? "6. Language" : "6. Ngôn ngữ"}
            </label>
            <select
              id="unified-lang"
              value={language}
              onChange={(e) => setLanguage(e.target.value as "vi" | "en")}
              className="w-full rounded-lg border border-gray-700 bg-gray-950 px-2.5 py-2 text-white"
            >
              <option value="vi">Tiếng Việt</option>
              <option value="en">English</option>
            </select>
          </div>
          <div>
            <label className="block text-gray-300 mb-1" htmlFor="unified-duration">
              {uiLang === "en" ? "7. Duration (20–120s)" : "7. Thời lượng (20–120s)"}
            </label>
            <input
              id="unified-duration"
              type="number"
              min={20}
              max={120}
              value={duration}
              onChange={(e) => setDuration(Math.min(120, Math.max(20, Number(e.target.value) || 52)))}
              className="w-full rounded-lg border border-gray-700 bg-gray-950 px-2.5 py-2 text-white"
            />
          </div>
          <div>
            <label className="block text-gray-300 mb-1" htmlFor="unified-aspect">
              {uiLang === "en" ? "8. Aspect Ratio" : "8. Khung hình"}
            </label>
            <select
              id="unified-aspect"
              value={aspectRatio}
              onChange={(e) => setAspectRatio(e.target.value as "vertical_9x16" | "landscape_16x9")}
              className="w-full rounded-lg border border-gray-700 bg-gray-950 px-2.5 py-2 text-white"
            >
              <option value="vertical_9x16">9:16 Vertical</option>
              <option value="landscape_16x9">16:9 Landscape</option>
            </select>
          </div>
          <div>
            <label className="block text-gray-300 mb-1" htmlFor="unified-style">
              {uiLang === "en" ? "9. Visual Style" : "9. Phong cách hình ảnh"}
            </label>
            <select
              id="unified-style"
              value={visualStyle}
              onChange={(e) => setVisualStyle(e.target.value)}
              className="w-full rounded-lg border border-gray-700 bg-gray-950 px-2.5 py-2 text-white"
            >
              <option value="scientific_precision">Scientific Precision</option>
              <option value="cinematic_explainer">Cinematic Explainer</option>
              <option value="conceptual_board">Conceptual Board</option>
              <option value="technical_diagram">Technical Diagram</option>
              <option value="documentary_clean">Documentary Clean</option>
            </select>
          </div>
        </div>

        {/* Row 4: Narration, Subtitles, Quality, Template Mode */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs border-t border-gray-800 pt-4">
          <div className="space-y-1.5">
            <span className="block font-medium text-gray-300">
              {uiLang === "en" ? "10. Narration & Audio" : "10. Giọng đọc & Âm thanh"}
            </span>
            <label className="flex items-center gap-2 text-gray-300">
              <input
                type="checkbox"
                checked={narrationEnabled}
                onChange={(e) => setNarrationEnabled(e.target.checked)}
              />
              {uiLang === "en" ? "Enable Narration" : "Bật thuyết minh"}
            </label>
            <select
              value={audioMode}
              onChange={(e) => setAudioMode(e.target.value as "voice_and_music" | "music_only")}
              disabled={!narrationEnabled}
              className="w-full rounded border border-gray-700 bg-gray-950 px-2 py-1.5 text-white disabled:opacity-50"
            >
              <option value="voice_and_music">Voice + Music</option>
              <option value="music_only">Music Only</option>
            </select>
          </div>

          <div className="space-y-1.5">
            <span className="block font-medium text-gray-300">
              {uiLang === "en" ? "11. Subtitles (SRT/ASS)" : "11. Phụ đề (SRT/ASS)"}
            </span>
            <label className="flex items-center gap-2 text-gray-300">
              <input
                type="checkbox"
                checked={subtitlesEnabled}
                onChange={(e) => setSubtitlesEnabled(e.target.checked)}
              />
              {uiLang === "en" ? "Generate Subtitles" : "Tạo phụ đề đồng bộ"}
            </label>
            <label className="flex items-center gap-2 text-gray-400">
              <input
                type="checkbox"
                checked={subtitleBurnIn}
                onChange={(e) => setSubtitleBurnIn(e.target.checked)}
                disabled={!subtitlesEnabled}
              />
              {uiLang === "en" ? "Burn subtitles into MP4" : "Gắn phụ đề vào video"}
            </label>
          </div>

          <div className="space-y-1.5">
            <span className="block font-medium text-gray-300">
              {uiLang === "en" ? "12. Quality & Complexity" : "12. Chất lượng & Độ sâu"}
            </span>
            <select
              value={qualityTier}
              onChange={(e) => setQualityTier(e.target.value as "standard" | "high" | "strict_scientific")}
              className="w-full rounded border border-gray-700 bg-gray-950 px-2 py-1.5 text-white"
            >
              <option value="high">High (Scientific + Tech QC)</option>
              <option value="strict_scientific">Strict Scientific Gate</option>
              <option value="standard">Standard</option>
            </select>
            <select
              value={complexity}
              onChange={(e) => setComplexity(e.target.value as "beginner" | "intermediate" | "advanced")}
              className="w-full rounded border border-gray-700 bg-gray-950 px-2 py-1.5 text-white"
            >
              <option value="beginner">Beginner</option>
              <option value="intermediate">Intermediate</option>
              <option value="advanced">Advanced</option>
            </select>
          </div>

          <div className="space-y-1.5">
            <span className="block font-medium text-gray-300">
              {uiLang === "en" ? "13. M6.7 Template Selection" : "13. Chọn Template M6.7"}
            </span>
            <select
              value={templateMode}
              onChange={(e) => setTemplateMode(e.target.value as "auto" | "manual")}
              className="w-full rounded border border-gray-700 bg-gray-950 px-2 py-1.5 text-white"
            >
              <option value="auto">{uiLang === "en" ? "Automatic (M6.7 Planner)" : "Tự động chọn (M6.7 Planner)"}</option>
              <option value="manual">{uiLang === "en" ? "Manual Template" : "Chọn Template thủ công"}</option>
            </select>
            {templateMode === "manual" && (
              <select
                value={manualTemplateId}
                onChange={(e) => setManualTemplateId(e.target.value)}
                className="w-full rounded border border-gray-700 bg-gray-950 px-2 py-1.5 text-white"
              >
                <option value="">-- Select M6.7 template --</option>
                {(caps?.templates.items ?? []).map((t) => (
                  <option key={t.template_id} value={t.template_id}>
                    {t.name} ({t.category} · {t.capability_status})
                  </option>
                ))}
              </select>
            )}
          </div>
        </div>

        {/* M7.4 Adaptive Explanation Intelligence Controls (Auto Default + Optional Custom) */}
        <div className="border-t border-gray-800 pt-3 space-y-2" data-testid="m74-explanation-controls">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setM74ShowControls((v) => !v)}
              className="text-xs text-emerald-300 hover:underline"
            >
              {m74ShowControls
                ? uiLang === "en" ? "▾ Hide M7.4 Adaptive Explanation Settings" : "▾ Ẩn tùy chọn giải thích M7.4"
                : uiLang === "en" ? "▸ M7.4 Adaptive Explanation Settings (Audience, Depth, Style, Analogies, Pacing)" : "▸ Tùy chọn Giải thích Thích ứng M7.4 (Đối tượng, Độ sâu, Phong cách)"}
            </button>
            <div className="flex items-center gap-2 text-xs">
              <label className="text-gray-400">Mode:</label>
              <select
                value={m74Mode}
                onChange={(e) => setM74Mode(e.target.value as "auto" | "custom")}
                className="rounded border border-gray-700 bg-gray-950 px-2 py-1 text-white"
              >
                <option value="auto">Automatic (M7.4 selects best depth &amp; strategy)</option>
                <option value="custom">Custom Explanation Controls</option>
              </select>
            </div>
          </div>
          {m74ShowControls && m74Mode === "custom" && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs pt-1">
              <div>
                <label className="block text-gray-400 mb-1">Audience Level</label>
                <select value={m74AudienceLevel} onChange={(e) => setM74AudienceLevel(e.target.value)} className="w-full rounded border border-gray-700 bg-gray-950 px-2 py-1.5 text-white">
                  <option value="CHILD">Child</option>
                  <option value="BEGINNER">Beginner</option>
                  <option value="GENERAL_PUBLIC">General Public</option>
                  <option value="HIGH_SCHOOL">High School</option>
                  <option value="UNIVERSITY">University</option>
                  <option value="PROFESSIONAL">Professional</option>
                  <option value="RESEARCHER">Researcher</option>
                  <option value="EXPERT">Expert</option>
                </select>
              </div>
              <div>
                <label className="block text-gray-400 mb-1">Explanation Depth</label>
                <select value={m74Depth} onChange={(e) => setM74Depth(e.target.value)} className="w-full rounded border border-gray-700 bg-gray-950 px-2 py-1.5 text-white">
                  <option value="VERY_SIMPLE">Very Simple</option>
                  <option value="SIMPLE">Simple</option>
                  <option value="STANDARD">Standard</option>
                  <option value="DETAILED">Detailed</option>
                  <option value="ADVANCED">Advanced</option>
                  <option value="EXPERT_LEVEL">Expert-Level</option>
                </select>
              </div>
              <div>
                <label className="block text-gray-400 mb-1">Explanation Style</label>
                <select value={m74Style} onChange={(e) => setM74Style(e.target.value)} className="w-full rounded border border-gray-700 bg-gray-950 px-2 py-1.5 text-white">
                  <option value="SIMPLE">Simple</option>
                  <option value="VISUAL">Visual</option>
                  <option value="INTUITIVE">Intuitive</option>
                  <option value="MATHEMATICAL">Mathematical</option>
                  <option value="SCIENTIFIC">Scientific</option>
                  <option value="DOCUMENTARY">Documentary</option>
                  <option value="EXPERIMENTAL">Experimental</option>
                  <option value="CINEMATIC">Cinematic</option>
                  <option value="TECHNICAL">Technical</option>
                  <option value="DEEP_DIVE">Deep Dive</option>
                </select>
              </div>
              <div>
                <label className="block text-gray-400 mb-1">Mathematical Depth</label>
                <select value={m74MathDepth} onChange={(e) => setM74MathDepth(e.target.value as any)} className="w-full rounded border border-gray-700 bg-gray-950 px-2 py-1.5 text-white">
                  <option value="NONE">Conceptual Only (No Equations)</option>
                  <option value="INTUITIVE">Intuitive (Qualified Formulas)</option>
                  <option value="STANDARD">Standard Equations</option>
                  <option value="RIGOROUS">Rigorous Formalism</option>
                </select>
              </div>
              <div>
                <label className="block text-gray-400 mb-1">Example Intensity</label>
                <select value={m74ExampleIntensity} onChange={(e) => setM74ExampleIntensity(e.target.value as any)} className="w-full rounded border border-gray-700 bg-gray-950 px-2 py-1.5 text-white">
                  <option value="LIGHT">Light</option>
                  <option value="BALANCED">Balanced</option>
                  <option value="RICH">Rich</option>
                </select>
              </div>
              <div>
                <label className="block text-gray-400 mb-1">Analogy Preference</label>
                <select value={m74AnalogyPref} onChange={(e) => setM74AnalogyPref(e.target.value as any)} className="w-full rounded border border-gray-700 bg-gray-950 px-2 py-1.5 text-white">
                  <option value="CAREFUL_BOUNDED">Careful (Explicit Limits)</option>
                  <option value="PROMINENT_BOUNDED">Prominent (Explicit Limits)</option>
                  <option value="NONE">No Analogies</option>
                </select>
              </div>
              <div>
                <label className="block text-gray-400 mb-1">Visual Preference</label>
                <select value={m74VisualPref} onChange={(e) => setM74VisualPref(e.target.value as any)} className="w-full rounded border border-gray-700 bg-gray-950 px-2 py-1.5 text-white">
                  <option value="AUTO">Auto (M4.2 Capability-Aware)</option>
                  <option value="DIAGRAM_FIRST">Diagram First</option>
                  <option value="ANIMATION_FIRST">Animation First</option>
                  <option value="SIMULATION_FIRST">Simulation First</option>
                </select>
              </div>
              <div>
                <label className="block text-gray-400 mb-1">Pacing Preference</label>
                <select value={m74PacingPref} onChange={(e) => setM74PacingPref(e.target.value as any)} className="w-full rounded border border-gray-700 bg-gray-950 px-2 py-1.5 text-white">
                  <option value="RELAXED">Relaxed</option>
                  <option value="BALANCED">Balanced</option>
                  <option value="DENSE">Dense</option>
                </select>
              </div>
              <div>
                <label className="block text-gray-400 mb-1">Misconception Coverage</label>
                <select value={m74MisconceptionCov} onChange={(e) => setM74MisconceptionCov(e.target.value as any)} className="w-full rounded border border-gray-700 bg-gray-950 px-2 py-1.5 text-white">
                  <option value="COMPREHENSIVE">Comprehensive</option>
                  <option value="ESSENTIAL">Essential Only</option>
                </select>
              </div>
            </div>
          )}
        </div>

        {/* Optional Advanced Settings */}
        <div className="border-t border-gray-800 pt-3">
          <button
            type="button"
            onClick={() => setShowAdvanced((v) => !v)}
            className="text-xs text-cyan-300 hover:underline"
          >
            {showAdvanced
              ? uiLang === "en" ? "▾ Hide optional M6 scheduling & output settings" : "▾ Ẩn tùy chọn nâng cao M6"
              : uiLang === "en" ? "▸ Optional M6 scheduling, resolution & output mode" : "▸ Tùy chọn nâng cao (độ phân giải, độ ưu tiên M6, chế độ xuất)"}
          </button>
          {showAdvanced && (
            <div className="mt-3 grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              <div>
                <label className="block text-gray-400 mb-1">Resolution (CPU verified)</label>
                <select
                  value={resolution}
                  onChange={(e) => setResolution(e.target.value as "720p" | "1080p")}
                  className="w-full rounded border border-gray-700 bg-gray-950 px-2.5 py-2 text-white"
                >
                  <option value="1080p">1080p (Full HD)</option>
                  <option value="720p">720p (Faster CPU render)</option>
                </select>
              </div>
              <div>
                <label className="block text-gray-400 mb-1">M6.3 / M6.6 Priority</label>
                <select
                  value={priority}
                  onChange={(e) => setPriority(e.target.value as "low" | "normal" | "high" | "urgent")}
                  className="w-full rounded border border-gray-700 bg-gray-950 px-2.5 py-2 text-white"
                >
                  <option value="low">Low</option>
                  <option value="normal">Normal</option>
                  <option value="high">High</option>
                  <option value="urgent">Urgent</option>
                </select>
              </div>
              <div>
                <label className="block text-gray-400 mb-1">Production Mode</label>
                <select
                  value={productionMode}
                  onChange={(e) => setProductionMode(e.target.value as "full_video" | "plan_and_evidence_only")}
                  className="w-full rounded border border-gray-700 bg-gray-950 px-2.5 py-2 text-white"
                >
                  <option value="full_video">Full Educational Video (MP4 + QC)</option>
                  <option value="plan_and_evidence_only">Plan & Scientific Evidence Only (No MP4)</option>
                </select>
              </div>
            </div>
          )}
        </div>

        {/* M7.5 Autonomous Visual Director Controls (Default AUTO + Optional Custom) */}
        <div className="border-t border-gray-800 pt-3 space-y-2" data-testid="m75-visual-controls">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setM75ShowControls((v) => !v)}
              className="text-xs text-violet-300 hover:underline"
            >
              {m75ShowControls
                ? uiLang === "en" ? "▾ Hide M7.5 Visual Direction Controls" : "▾ Ẩn tùy chọn đạo diễn hình ảnh M7.5"
                : uiLang === "en" ? "▸ M7.5 Visual Direction Controls (Style, 2D/3D, Camera, Animation, Color)" : "▸ Tùy chọn Đạo diễn Hình ảnh M7.5 (Phong cách, 2D/3D, Camera, Chuyển động)"}
            </button>
            <div className="flex items-center gap-2 text-xs">
              <label className="text-gray-400">Visual Mode:</label>
              <select
                value={m75Mode}
                onChange={(e) => setM75Mode(e.target.value as "AUTO" | "CUSTOM")}
                className="rounded border border-gray-700 bg-gray-950 px-2 py-1 text-white"
              >
                <option value="AUTO">AUTO (M7.5 matches runtime capabilities &amp; domain)</option>
                <option value="CUSTOM">Custom Visual Direction</option>
              </select>
            </div>
          </div>
          {m75ShowControls && m75Mode === "CUSTOM" && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs pt-1">
              <div>
                <label className="block text-gray-400 mb-1">Visual Style</label>
                <select value={m75Style} onChange={(e) => setM75Style(e.target.value)} className="w-full rounded border border-gray-700 bg-gray-950 px-2 py-1.5 text-white">
                  <option value="SCIENTIFIC_MINIMALISM">Scientific Minimalism</option>
                  <option value="CINEMATIC_DOCUMENTARY">Cinematic Documentary</option>
                  <option value="TECHNICAL_VISUALIZATION">Technical Visualization</option>
                  <option value="MATHEMATICAL_CLARITY">Mathematical Clarity</option>
                  <option value="MOLECULAR_VISUALIZATION">Molecular Visualization</option>
                  <option value="FUTURISTIC_EDUCATIONAL">Futuristic Educational</option>
                  <option value="NATURALISTIC_SCIENTIFIC">Naturalistic Scientific</option>
                  <option value="HIGH_CONTRAST_DARK">High-Contrast Dark</option>
                  <option value="CLEAN_BRIGHT">Clean Bright</option>
                  <option value="EDITORIAL_MOTION_GRAPHICS">Editorial Motion Graphics</option>
                </select>
              </div>
              <div>
                <label className="block text-gray-400 mb-1">2D / 3D / Auto</label>
                <select value={m75DimPref} onChange={(e) => setM75DimPref(e.target.value as any)} className="w-full rounded border border-gray-700 bg-gray-950 px-2 py-1.5 text-white">
                  <option value="AUTO">Automatic (Simplest Accurate Form)</option>
                  <option value="2D">2D Diagrams &amp; Motion</option>
                  <option value="3D">3D (M4.4 CPU Z-Buffer Where Supported)</option>
                </select>
              </div>
              <div>
                <label className="block text-gray-400 mb-1">Camera Movement</label>
                <select value={m75CameraMove} onChange={(e) => setM75CameraMove(e.target.value as any)} className="w-full rounded border border-gray-700 bg-gray-950 px-2 py-1.5 text-white">
                  <option value="MINIMAL">Minimal (Static Clarity)</option>
                  <option value="BALANCED">Balanced (Purposeful Moves)</option>
                  <option value="DYNAMIC">Dynamic (Bounded Zoom/Orbit)</option>
                </select>
              </div>
              <div>
                <label className="block text-gray-400 mb-1">Diagram Intensity</label>
                <select value={m75DiagramIntensity} onChange={(e) => setM75DiagramIntensity(e.target.value as any)} className="w-full rounded border border-gray-700 bg-gray-950 px-2 py-1.5 text-white">
                  <option value="LOW">Low</option>
                  <option value="MEDIUM">Medium</option>
                  <option value="HIGH">High</option>
                </select>
              </div>
              <div>
                <label className="block text-gray-400 mb-1">Animation Intensity</label>
                <select value={m75AnimIntensity} onChange={(e) => setM75AnimIntensity(e.target.value as any)} className="w-full rounded border border-gray-700 bg-gray-950 px-2 py-1.5 text-white">
                  <option value="LOW">Measured</option>
                  <option value="MEDIUM">Balanced</option>
                  <option value="HIGH">Dynamic</option>
                </select>
              </div>
              <div>
                <label className="block text-gray-400 mb-1">Scientific Detail</label>
                <select value={m75SciDetail} onChange={(e) => setM75SciDetail(e.target.value as any)} className="w-full rounded border border-gray-700 bg-gray-950 px-2 py-1.5 text-white">
                  <option value="CONCEPTUAL">Conceptual</option>
                  <option value="STANDARD">Standard</option>
                  <option value="RIGOROUS">Rigorous</option>
                </select>
              </div>
              <div>
                <label className="block text-gray-400 mb-1">Visual Complexity</label>
                <select value={m75Complexity} onChange={(e) => setM75Complexity(e.target.value as any)} className="w-full rounded border border-gray-700 bg-gray-950 px-2 py-1.5 text-white">
                  <option value="SIMPLE">Simple</option>
                  <option value="BALANCED">Balanced</option>
                  <option value="RICH">Rich</option>
                </select>
              </div>
              <div>
                <label className="block text-gray-400 mb-1">Cinematic Intensity</label>
                <select value={m75Cinematic} onChange={(e) => setM75Cinematic(e.target.value as any)} className="w-full rounded border border-gray-700 bg-gray-950 px-2 py-1.5 text-white">
                  <option value="LOW">Low</option>
                  <option value="MEDIUM">Medium</option>
                  <option value="HIGH">High</option>
                </select>
              </div>
              <div>
                <label className="block text-gray-400 mb-1">Color Direction</label>
                <select value={m75ColorDir} onChange={(e) => setM75ColorDir(e.target.value as any)} className="w-full rounded border border-gray-700 bg-gray-950 px-2 py-1.5 text-white">
                  <option value="AUTO">Auto (Domain-Native)</option>
                  <option value="DARK_HIGH_CONTRAST">High-Contrast Dark</option>
                  <option value="CLEAN_BRIGHT">Clean Bright</option>
                  <option value="DOMAIN_NATIVE">Domain Native</option>
                </select>
              </div>
            </div>
          )}
        </div>

        {/* Actions: M7.1 Understand Topic + 14. Preview Plan + 15. Submit Video Job */}
        <div className="flex flex-wrap items-center gap-3 pt-1">
          <button
            type="button"
            onClick={() => void handleAnalyzeUnderstanding()}
            disabled={understandingBusy || m74Busy || planBusy || submitBusy}
            className="rounded-lg border border-indigo-500/70 bg-indigo-950/50 px-4 py-2.5 text-sm font-medium text-indigo-200 hover:bg-indigo-900/60 disabled:opacity-50"
          >
            {understandingBusy
              ? uiLang === "en" ? "Understanding Topic…" : "Đang phân tích chủ đề…"
              : uiLang === "en" ? "Understand Topic (M7.1)" : "Phân tích Chủ đề (M7.1)"}
          </button>
          <button
            type="button"
            onClick={() => void handlePreviewExplanation()}
            disabled={m74Busy || m75Busy || understandingBusy || planBusy || submitBusy}
            className="rounded-lg border border-emerald-500/70 bg-emerald-950/50 px-4 py-2.5 text-sm font-medium text-emerald-200 hover:bg-emerald-900/60 disabled:opacity-50"
          >
            {m74Busy
              ? uiLang === "en" ? "Building Explanation…" : "Đang lập kế hoạch giải thích…"
              : uiLang === "en" ? "Preview Explanation (M7.4)" : "Xem trước Giải thích (M7.4)"}
          </button>
          <button
            type="button"
            onClick={() => void handlePreviewVisualDirection()}
            disabled={m75Busy || m74Busy || understandingBusy || planBusy || submitBusy}
            className="rounded-lg border border-violet-500/70 bg-violet-950/50 px-4 py-2.5 text-sm font-medium text-violet-200 hover:bg-violet-900/60 disabled:opacity-50"
          >
            {m75Busy
              ? uiLang === "en" ? "Directing Visuals…" : "Đang lập đạo diễn hình ảnh…"
              : uiLang === "en" ? "Preview Visual Direction (M7.5)" : "Xem trước Đạo diễn Hình ảnh (M7.5)"}
          </button>
          <button
            type="button"
            onClick={() => void handlePreviewNarrative()}
            disabled={m78Busy || m77Busy || m75Busy || m74Busy || understandingBusy || planBusy || submitBusy}
            className="rounded-lg border border-amber-500/70 bg-amber-950/50 px-4 py-2.5 text-sm font-medium text-amber-200 hover:bg-amber-900/60 disabled:opacity-50"
          >
            {m77Busy
              ? uiLang === "en" ? "Planning Narrative…" : "Đang lập cấu trúc kể chuyện…"
              : uiLang === "en" ? "Preview Narrative (M7.7)" : "Xem trước Kể chuyện (M7.7)"}
          </button>
          <button
            type="button"
            onClick={() => void handlePreviewAudio()}
            disabled={m79Busy || m78Busy || m77Busy || m75Busy || m74Busy || understandingBusy || planBusy || submitBusy}
            className="rounded-lg border border-emerald-500/70 bg-emerald-950/50 px-4 py-2.5 text-sm font-medium text-emerald-200 hover:bg-emerald-900/60 disabled:opacity-50"
          >
            {m78Busy
              ? uiLang === "en" ? "Planning Audio…" : "Đang lập âm thanh M7.8…"
              : uiLang === "en" ? "Preview Adaptive Audio (M7.8)" : "Xem trước Âm thanh Thích ứng (M7.8)"}
          </button>
          <button
            type="button"
            onClick={() => void handlePreviewQuality()}
            disabled={m710Busy || m79Busy || m78Busy || m77Busy || m75Busy || m74Busy || understandingBusy || planBusy || submitBusy}
            className="rounded-lg border border-sky-500/70 bg-sky-950/50 px-4 py-2.5 text-sm font-medium text-sky-200 hover:bg-sky-900/60 disabled:opacity-50"
          >
            {m79Busy
              ? uiLang === "en" ? "Evaluating Quality…" : "Đang đánh giá chất lượng M7.9…"
              : uiLang === "en" ? "Evaluate Educational Quality (M7.9)" : "Đánh giá Chất lượng Giáo dục (M7.9)"}
          </button>
          <select
            data-testid="m710-mode-select"
            aria-label="M7.10 Production Mode"
            value={m710Mode}
            onChange={(e) => setM710Mode(e.target.value as typeof m710Mode)}
            className="rounded-lg border border-violet-500/70 bg-slate-950 px-3 py-2.5 text-xs font-medium text-violet-200"
          >
            <option value="FAST">M7.10 Mode: FAST</option>
            <option value="STANDARD">M7.10 Mode: STANDARD</option>
            <option value="DEEP_RESEARCH">M7.10 Mode: DEEP_RESEARCH</option>
            <option value="SCIENTIFIC_DOCUMENTARY">M7.10 Mode: SCIENTIFIC_DOCUMENTARY</option>
            <option value="VISUAL_EXPLORATION">M7.10 Mode: VISUAL_EXPLORATION</option>
            <option value="FULL_AUTONOMOUS">M7.10 Mode: FULL_AUTONOMOUS</option>
          </select>
          <button
            type="button"
            onClick={() => void handlePreviewProductionIntelligence()}
            disabled={m710Busy || m79Busy || m78Busy || m77Busy || m75Busy || m74Busy || understandingBusy || planBusy || submitBusy}
            className="rounded-lg border border-violet-500/70 bg-violet-950/50 px-4 py-2.5 text-sm font-medium text-violet-200 hover:bg-violet-900/60 disabled:opacity-50"
          >
            {m710Busy
              ? uiLang === "en" ? "Planning M7.10 Intelligence…" : "Đang lập trí tuệ M7.10…"
              : uiLang === "en" ? "Preview Production Intelligence (M7.10)" : "Xem trước Trí tuệ Sản xuất (M7.10)"}
          </button>
          <button
            type="button"
            onClick={() => void handlePreviewPlan()}
            disabled={planBusy || submitBusy}
            className="rounded-lg border border-cyan-500/70 bg-cyan-950/50 px-4 py-2.5 text-sm font-medium text-cyan-200 hover:bg-cyan-900/60 disabled:opacity-50"
          >
            {planBusy
              ? uiLang === "en" ? "Analyzing Plan…" : "Đang lập kế hoạch…"
              : uiLang === "en" ? "14. Preview Production Plan (M6.7 + M4.5)" : "14. Xem trước Kế hoạch Sản xuất (M6.7 + M4.5)"}
          </button>
          <button
            type="submit"
            disabled={submitBusy}
            className="flex-1 min-w-[240px] rounded-lg bg-cyan-500 hover:bg-cyan-400 px-5 py-2.5 text-sm font-bold text-slate-950 disabled:opacity-50"
          >
            {submitBusy
              ? uiLang === "en" ? "Submitting to M6 Control Plane…" : "Đang khởi tạo Job trên M6…"
              : uiLang === "en" ? "15. Create Educational Video (Unified M4 × M6)" : "15. Tạo Video Giáo Dục (Luồng Thống Nhất M4 × M6)"}
          </button>
        </div>

        {errorMsg && (
          <div className="rounded-lg border border-rose-600 bg-rose-950/40 p-3 text-xs text-rose-200" role="alert">
            {errorMsg}
          </div>
        )}

        {/* M7.4 Adaptive Explanation Concise Preview */}
        {m74Plan && (
          <div
            data-testid="m74-explanation-panel"
            className="rounded-lg border border-emerald-700/80 bg-slate-950/90 p-4 text-xs space-y-2"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-emerald-900/70 pb-2">
              <strong className="text-emerald-200">
                M7.4 Adaptive Explanation Preview ({m74Plan.audience_profile.audience_level} · {m74Plan.audience_profile.explanation_depth})
              </strong>
              <span className="rounded border border-emerald-600/60 bg-emerald-950/60 px-2 py-0.5 font-mono text-[10px] text-emerald-200">
                {m74Plan.status} · Hard Gate: {m74Plan.quality_report.scientific_accuracy_hard_gate_passed ? "PASS" : "BLOCKED"}
              </span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2 text-gray-300">
              <div>
                <strong>Strategy &amp; Style:</strong> {m74Plan.explanation_strategy.primary_strategy} ({m74Plan.explanation_strategy.selected_styles.join(", ")})
              </div>
              <div>
                <strong>Estimated Structural Complexity:</strong> {m74Plan.difficulty_profile.overall_band} ({Math.round(m74Plan.difficulty_profile.composite_estimate_0_to_1 * 100)}/100)
              </div>
            </div>
            <div className="text-gray-300">
              <strong>Main Concepts:</strong> {m74Plan.core_concepts.map((c) => c.name).join(" → ")}
            </div>
            <div className="text-gray-300">
              <strong>Explanation Sequence:</strong>
              <ol className="list-decimal pl-5 mt-1 space-y-0.5">
                {m74Plan.explanation_segments.map((s) => (
                  <li key={s.segment_id}>
                    <span className="font-mono text-emerald-300">[{s.explanation_level} · {s.estimated_duration}s]</span> {s.key_message}
                  </li>
                ))}
              </ol>
            </div>
            {m74Plan.limitations.length > 0 && (
              <div className="text-amber-300">
                <strong>Important Assumptions &amp; Limitations:</strong> {m74Plan.limitations.join(" | ")}
              </div>
            )}
          </div>
        )}

        {/* M7.5 Autonomous Visual Direction Concise Preview */}
        {m75Plan && (
          <div
            data-testid="m75-visual-panel"
            className="rounded-lg border border-violet-700/80 bg-slate-950/90 p-4 text-xs space-y-2"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-violet-900/70 pb-2">
              <strong className="text-violet-200">
                M7.5 Autonomous Visual Direction ({m75Plan.visual_style} · {m75Plan.rendering_requirements.primary_3d_classification})
              </strong>
              <span className="rounded border border-violet-600/60 bg-violet-950/60 px-2 py-0.5 font-mono text-[10px] text-violet-200">
                {m75Plan.status} · Visual Gate: {m75Plan.quality_report.scientific_visual_hard_gate_passed ? "PASS" : "BLOCKED"} ({Math.round(m75Plan.quality_report.weighted_score_0_to_1 * 100)}/100)
              </span>
            </div>
            <div className="text-gray-300">
              <strong>Representation per Concept &amp; 2D/3D Decisions:</strong>
              <ul className="list-disc pl-5 mt-1 space-y-0.5">
                {m75Plan.representation_decisions.map((r) => (
                  <li key={r.decision_id}>
                    <span className="font-mono text-violet-300">[{r.selected_representation} · {r.render_3d_classification}]</span> {r.concept_name}
                  </li>
                ))}
              </ul>
            </div>
            <div className="text-gray-300">
              <strong>Major Animation Sequences:</strong>{" "}
              {m75Plan.motion_direction.events
                .slice(0, 4)
                .map((m) => `${m.motion_type} (${m.start_sec}s, ${m.duration_sec}s)`)
                .join(" → ")}
            </div>
            <div className="text-amber-300">
              <strong>Visual &amp; Renderer Limitations:</strong>{" "}
              {m75Plan.rendering_requirements.runtime_capabilities.honest_3d_note}
            </div>
          </div>
        )}

        {/* M7.7 Universal Narrative & Storytelling Controls */}
        <div className="border-t border-gray-800 pt-3 space-y-2" data-testid="m77-narrative-controls">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setM77ShowControls((v) => !v)}
              className="text-xs text-amber-300 hover:underline"
            >
              {m77ShowControls
                ? uiLang === "en" ? "▾ Hide M7.7 Narrative & Storytelling Controls" : "▾ Ẩn tùy chọn kể chuyện M7.7"
                : uiLang === "en" ? "▸ M7.7 Narrative & Storytelling Controls (Style, Structure, Hook, Persona, Duration, Variants)" : "▸ Tùy chọn Kể chuyện M7.7 (Phong cách, Cấu trúc, Hook, Thời lượng)"}
            </button>
            <div className="flex items-center gap-2 text-xs">
              <label className="text-gray-400">Narrative Mode:</label>
              <select
                value={m77Mode}
                onChange={(e) => setM77Mode(e.target.value as "AUTO" | "CUSTOM")}
                className="rounded border border-gray-700 bg-gray-950 px-2 py-1 text-white"
              >
                <option value="AUTO">AUTO (Domain-adaptive structure &amp; verified hooks)</option>
                <option value="CUSTOM">Custom Narrative Controls</option>
              </select>
            </div>
          </div>
          {m77ShowControls && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs pt-1">
              <div>
                <label className="block text-gray-400 mb-1">Narrative Style</label>
                <select value={m77Style} onChange={(e) => setM77Style(e.target.value)} disabled={m77Mode === "AUTO"} className="w-full rounded border border-gray-700 bg-gray-950 px-2 py-1.5 text-white disabled:opacity-50">
                  <option value="EDUCATIONAL_EXPLAINER">Educational Explainer</option>
                  <option value="SCIENTIFIC_DOCUMENTARY">Scientific Documentary</option>
                  <option value="CINEMATIC_SCIENCE">Cinematic Science</option>
                  <option value="MYSTERY_AND_DISCOVERY">Mystery and Discovery</option>
                  <option value="INVESTIGATIVE">Investigative</option>
                  <option value="HISTORICAL_SCIENCE">Historical Science</option>
                  <option value="EXPERIMENTAL">Experimental</option>
                  <option value="MATHEMATICAL_JOURNEY">Mathematical Journey</option>
                  <option value="ENGINEERING_CASE_STUDY">Engineering Case Study</option>
                  <option value="TECHNICAL_DEEP_DIVE">Technical Deep Dive</option>
                  <option value="CONCEPTUAL_VISUALIZATION">Conceptual Visualization</option>
                  <option value="NARRATIVE_SCIENCE">Narrative Science</option>
                </select>
              </div>
              <div>
                <label className="block text-gray-400 mb-1">Story Structure</label>
                <select value={m77Structure} onChange={(e) => setM77Structure(e.target.value)} disabled={m77Mode === "AUTO"} className="w-full rounded border border-gray-700 bg-gray-950 px-2 py-1.5 text-white disabled:opacity-50">
                  <option value="AUTO">Auto-select (15 Structures)</option>
                  <option value="MYSTERY_INVESTIGATION_DISCOVERY">Mystery → Investigation → Discovery</option>
                  <option value="QUESTION_EXPLORATION_ANSWER">Question → Exploration → Answer</option>
                  <option value="PROBLEM_MECHANISM_SOLUTION">Problem → Mechanism → Solution</option>
                  <option value="OBSERVATION_HYPOTHESIS_EXPERIMENT_RESULT">Observation → Hypothesis → Experiment → Result</option>
                  <option value="HISTORICAL_DISCOVERY_JOURNEY">Historical Discovery Journey</option>
                  <option value="MYTH_EVIDENCE_CORRECTION">Myth → Evidence → Correction</option>
                  <option value="JOURNEY_THROUGH_SYSTEM">Journey Through a System</option>
                  <option value="FAILURE_DEBUGGING_UNDERSTANDING">Failure → Debugging → Understanding</option>
                  <option value="PREDICTION_SIMULATION_VERIFICATION">Prediction → Simulation → Verification</option>
                  <option value="MATHEMATICAL_DERIVATION_NARRATIVE">Mathematical Derivation Narrative</option>
                </select>
              </div>
              <div>
                <label className="block text-gray-400 mb-1">Duration Adaptation</label>
                <select value={m77DurationPreset} onChange={(e) => setM77DurationPreset(e.target.value as any)} className="w-full rounded border border-gray-700 bg-gray-950 px-2 py-1.5 text-white">
                  <option value="30s">30 seconds (Compact + Caveats Preserved)</option>
                  <option value="60s">60 seconds (Short-Form Explainer)</option>
                  <option value="3m">3 minutes</option>
                  <option value="5m">5 minutes</option>
                  <option value="10m">10 minutes</option>
                  <option value="long_form">Long-form (15m+)</option>
                </select>
              </div>
              <div>
                <label className="block text-gray-400 mb-1">Hook Style</label>
                <select value={m77HookType} onChange={(e) => setM77HookType(e.target.value)} disabled={m77Mode === "AUTO"} className="w-full rounded border border-gray-700 bg-gray-950 px-2 py-1.5 text-white disabled:opacity-50">
                  <option value="AUTO">Auto Truthful Hook</option>
                  <option value="INTRIGUING_QUESTION">Intriguing Question</option>
                  <option value="COUNTERINTUITIVE_FACT">Counterintuitive Fact</option>
                  <option value="VISUAL_MYSTERY">Visual Mystery</option>
                  <option value="REAL_WORLD_PROBLEM">Real-World Problem</option>
                  <option value="SCIENTIFIC_PREDICTION">Scientific Prediction</option>
                  <option value="MATHEMATICAL_PARADOX">Mathematical Paradox</option>
                </select>
              </div>
              <div>
                <label className="block text-gray-400 mb-1">Narrator Persona</label>
                <select value={m77Persona} onChange={(e) => setM77Persona(e.target.value)} disabled={m77Mode === "AUTO"} className="w-full rounded border border-gray-700 bg-gray-950 px-2 py-1.5 text-white disabled:opacity-50">
                  <option value="AUTO">Auto Persona</option>
                  <option value="NEUTRAL_SCIENTIFIC_NARRATOR">Neutral Scientific Narrator</option>
                  <option value="CURIOUS_INVESTIGATOR">Curious Investigator</option>
                  <option value="DOCUMENTARY_NARRATOR">Documentary Narrator</option>
                  <option value="EXPERIMENTAL_GUIDE">Experimental Guide</option>
                  <option value="HISTORICAL_GUIDE">Historical Guide</option>
                  <option value="TECHNICAL_INSTRUCTOR">Technical Instructor</option>
                </select>
              </div>
              <div className="flex items-end">
                <label className="inline-flex items-center gap-2 text-gray-300">
                  <input type="checkbox" checked={m77CompareVariants} onChange={(e) => setM77CompareVariants(e.target.checked)} />
                  <span>Compare Narrative Variants</span>
                </label>
              </div>
            </div>
          )}
        </div>

        {/* M7.7 Narrative Preview Panel */}
        {m77Plan && (
          <div
            data-testid="m77-narrative-panel"
            className="rounded-lg border border-amber-700/80 bg-slate-950/90 p-4 text-xs space-y-2"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-amber-900/60 pb-2">
              <strong className="text-amber-200">
                M7.7 Universal Narrative Plan ({m77Plan.narrativeStructure} · {m77Plan.narrativeStyle})
              </strong>
              <span className="font-mono text-[11px] text-amber-300">
                {m77Plan.validationStatus} · Hard Gates: {m77Plan.evaluation.hardGatesPassed ? "PASS" : "BLOCKED"} ({m77Plan.evaluation.passCount}/16)
              </span>
            </div>
            <div className="text-gray-200">
              <strong>Central Question:</strong> {m77Plan.centralQuestion}
            </div>
            <div className="text-gray-300">
              <strong>Validated Hook ({m77Plan.openingHook.hookType}):</strong> {m77Plan.openingHook.text}
            </div>
            <div className="text-gray-300">
              <strong>Narrative Beats ({m77Plan.estimatedDuration}s · {m77Plan.persona.label}):</strong>{" "}
              {m77Plan.narrativeBeats.map((b) => `${b.role}: ${b.title} (${b.estimatedDurationSec}s)`).join(" → ")}
            </div>
            {m77VariantSummary && (
              <div className="text-emerald-300">
                <strong>Variant Comparison ({m77VariantSummary.variants.length} variants):</strong> {m77VariantSummary.selectionEvidence}
              </div>
            )}
            <div className="text-amber-300">
              <strong>Factual Integrity &amp; Limitations:</strong>{" "}
              {m77Plan.factualIntegrity.checkedStatementCount} statements verified · {m77Plan.limitations[0]}
            </div>
          </div>
        )}

        {/* M7.8 Universal Adaptive Audio Intelligence Controls */}
        <div className="border-t border-gray-800 pt-3 space-y-2" data-testid="m78-audio-controls">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setM78ShowControls((v) => !v)}
              className="text-xs font-medium text-emerald-300 hover:text-emerald-200"
            >
              {m78ShowControls
                ? "▾ M7.8 Adaptive Audio Controls (Voice · Pacing · Music · SFX · Quality)"
                : "▸ M7.8 Adaptive Audio Controls (Probed TTS · Speech-First Mixing · Accessibility)"}
            </button>
          </div>
          {m78ShowControls && (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 rounded-lg border border-emerald-900/60 bg-slate-950/70 p-3 text-xs">
              <div>
                <label className="block text-gray-300 mb-1">TTS Provider (Live Probed)</label>
                <select value={m78Provider} onChange={(e) => setM78Provider(e.target.value as any)} className="w-full rounded border border-gray-700 bg-gray-950 px-2 py-1.5 text-white">
                  <option value="auto">Auto (edge_tts → local SAPI fallback)</option>
                  <option value="edge_tts">edge_tts (Neural, online)</option>
                  <option value="sapi_tts">sapi_tts (Windows SAPI offline en-US)</option>
                </select>
              </div>
              <div>
                <label className="block text-gray-300 mb-1">Narration Style</label>
                <select value={m78DeliveryStyle} onChange={(e) => setM78DeliveryStyle(e.target.value)} className="w-full rounded border border-gray-700 bg-gray-950 px-2 py-1.5 text-white">
                  <option value="neutral_educational">Neutral Educational</option>
                  <option value="scientific_documentary">Scientific Documentary</option>
                  <option value="mathematical_explanation">Mathematical Explanation</option>
                  <option value="technical_lecture">Technical Lecture</option>
                  <option value="experimental_guide">Experimental Guide</option>
                  <option value="calm_instructional">Calm Instructional</option>
                  <option value="conversational_explanation">Conversational Explanation</option>
                  <option value="curious_discovery">Curious Discovery</option>
                  <option value="childrens_educational">Children&apos;s Educational</option>
                </select>
              </div>
              <div>
                <label className="block text-gray-300 mb-1">Speech Pace</label>
                <select value={m78SpeechPace} onChange={(e) => setM78SpeechPace(e.target.value as any)} className="w-full rounded border border-gray-700 bg-gray-950 px-2 py-1.5 text-white">
                  <option value="slow">Slow (125 WPM · high technical density)</option>
                  <option value="normal">Normal (132–142 WPM)</option>
                  <option value="brisk">Brisk (160 WPM)</option>
                </select>
              </div>
              <div>
                <label className="block text-gray-300 mb-1">Background Music Style</label>
                <select value={m78MusicStyle} onChange={(e) => setM78MusicStyle(e.target.value)} disabled={m78VoiceOnly || !m78MusicEnabled} className="w-full rounded border border-gray-700 bg-gray-950 px-2 py-1.5 text-white disabled:opacity-50">
                  <option value="calm_educational">Calm Educational (FFmpeg local)</option>
                  <option value="minimal_ambient">Minimal Ambient</option>
                  <option value="documentary">Documentary</option>
                  <option value="scientific_technology">Scientific Technology</option>
                  <option value="experimental">Experimental</option>
                  <option value="curious_exploration">Curious Exploration</option>
                  <option value="no_music">No Music (Deliberate NO_MUSIC)</option>
                </select>
              </div>
              <div>
                <label className="block text-gray-300 mb-1">Audio Quality Profile</label>
                <select value={m78QualityProfile} onChange={(e) => setM78QualityProfile(e.target.value)} className="w-full rounded border border-gray-700 bg-gray-950 px-2 py-1.5 text-white">
                  <option value="educational_standard">Educational Standard (-16 LUFS)</option>
                  <option value="documentary">Documentary (-16 LUFS)</option>
                  <option value="technical_lecture">Technical Lecture (-16 LUFS, -22dB duck)</option>
                  <option value="short_form">Short-form (-14 LUFS)</option>
                  <option value="voice_only">Voice-Only (-16 LUFS)</option>
                  <option value="accessibility_focused">Accessibility-Focused (-24dB duck)</option>
                </select>
              </div>
              <div className="flex flex-wrap items-center gap-3 pt-4 text-gray-200">
                <label className="flex items-center gap-1.5"><input type="checkbox" checked={m78NarrationEnabled} onChange={(e) => setM78NarrationEnabled(e.target.checked)} /> Narration</label>
                <label className="flex items-center gap-1.5"><input type="checkbox" checked={m78MusicEnabled} onChange={(e) => setM78MusicEnabled(e.target.checked)} /> Music</label>
                <label className="flex items-center gap-1.5"><input type="checkbox" checked={m78SfxEnabled} onChange={(e) => setM78SfxEnabled(e.target.checked)} /> SFX</label>
                <label className="flex items-center gap-1.5"><input type="checkbox" checked={m78VoiceOnly} onChange={(e) => setM78VoiceOnly(e.target.checked)} /> Voice-only</label>
                <label className="flex items-center gap-1.5"><input type="checkbox" checked={m78AudioDesc} onChange={(e) => setM78AudioDesc(e.target.checked)} /> Audio Desc</label>
              </div>
            </div>
          )}
        </div>

        {/* M7.8 Adaptive Audio Preview Panel */}
        {m78Plan && (
          <div
            data-testid="m78-audio-panel"
            className="rounded-lg border border-emerald-700/80 bg-slate-950/90 p-4 text-xs space-y-2"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-emerald-900/60 pb-2">
              <strong className="text-emerald-200">
                M7.8 Adaptive Audio Direction Plan ({m78Plan.narrationStyle} · {m78Plan.language})
              </strong>
              <span className="font-mono text-[11px] text-emerald-300">
                {m78Plan.status} · Provider: {m78Plan.providerSelection.selectedProvider} ({m78Plan.providerSelection.selectedVoice?.voiceId || "none"})
              </span>
            </div>
            <div className="text-gray-200">
              <strong>Delivery &amp; Mixing:</strong> {m78Plan.deliveryStyle} · Mix {m78Plan.mixingProfile.profileId} ({m78Plan.mixingProfile.targetIntegratedLufs} LUFS, TP ≤ {m78Plan.mixingProfile.maxTruePeakDbtp} dBTP)
            </div>
            <div className="text-gray-300">
              <strong>Music &amp; Sound Design:</strong> {m78Plan.musicDirection.profile} ({m78Plan.musicDirection.licenseStatus}) · Sonification cues: {m78Plan.soundDesignDirection.sonificationCount} · Illustrative cues: {m78Plan.soundDesignDirection.illustrativeCount}
            </div>
            <div className="text-gray-300">
              <strong>Pronunciation Rules:</strong> {m78Plan.pronunciationProfile.appliedEntries.length} scientific rules matched · Human review required: {m78Plan.pronunciationProfile.reviewRequired ? "YES" : "NO"}
            </div>
            <div className="text-amber-300">
              <strong>Audio Limitations &amp; Fallback:</strong> Fallback chain [{m78Plan.providerSelection.fallbackChain.join(" → ") || "none"}] · {m78Plan.limitations[0]}
            </div>
          </div>
        )}

        {/* M7.9 Educational Quality Evaluation & Optimization Panel */}
        {m79Report && (
          <div
            data-testid="m79-quality-panel"
            className="rounded-lg border border-sky-700/80 bg-slate-950/90 p-4 text-xs space-y-2"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-sky-900/60 pb-2">
              <strong className="text-sky-200">
                M7.9 Educational Quality Evaluation (v{m79Report.version} · 10 Dimensions)
              </strong>
              <span className="font-mono text-[11px] text-sky-300">
                Status: {m79Report.overallStatus} · Human Review: {m79Report.humanReview.status}
              </span>
            </div>
            <div className="text-gray-200">
              <strong>Verdict Rationale:</strong> {m79Report.statusRationale}
            </div>
            <div className="text-gray-300">
              <strong>Dimensions:</strong>{" "}
              {Object.entries(m79Report.evaluationDimensions)
                .map(([k, v]) => `${k}: ${v.status}${v.score !== null ? ` (${v.score})` : ""}`)
                .join(" · ")}
            </div>
            <div className="text-gray-300">
              <strong>Learning Objective Coverage:</strong>{" "}
              {m79Report.objectiveCoverageMatrix.map((o) => `${o.objectiveId}: ${o.status}`).join(" · ")}
            </div>
            {(m79Report.criticalFindings.length > 0 || m79Report.majorDefects.length > 0) && (
              <div className="text-rose-300">
                <strong>Blockers &amp; Major Defects:</strong>{" "}
                {[...m79Report.criticalFindings, ...m79Report.majorDefects]
                  .map((f) => `[${f.code} @ ${f.affectedSegmentOrTimestamp}] ${f.description}`)
                  .join(" | ")}
              </div>
            )}
            <div className="text-amber-300">
              <strong>Unresolved Risks &amp; Honesty:</strong> {m79Report.unresolvedRisks[0]}
            </div>
          </div>
        )}

        {/* M7.10 Universal Autonomous Production Intelligence Panel */}
        {m710Plan && (
          <div
            data-testid="m710-intelligence-panel"
            className="rounded-lg border border-violet-700/80 bg-slate-950/90 p-4 text-xs space-y-2"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-violet-900/60 pb-2">
              <strong className="text-violet-200">
                M7.10 Universal Production Intelligence ({m710Plan.productionMode} · {m710Plan.domain})
              </strong>
              <span className="font-mono text-[11px] text-violet-300">
                Status: {m710Plan.status} · Template: {m710Plan.productionTemplate.templateId}
              </span>
            </div>
            <div className="text-gray-200">
              <strong>Rationale:</strong> {m710Plan.decisionRationale}
            </div>
            <div className="text-gray-300">
              <strong>Strategy:</strong> Research={m710Plan.researchPlan.depth} ({m710Plan.researchPlan.readiness}) · Explanation={m710Plan.explanationPlan.strategy} · Narrative={m710Plan.narrativePlan.structure} · Audio={m710Plan.audioDirectionPlan.providerSelected}/{m710Plan.audioDirectionPlan.musicProfile}
            </div>
            <div className="text-gray-300">
              <strong>Visual &amp; Simulation:</strong> {m710Plan.visualDirectionPlan.representations.join(", ")} ({m710Plan.visualDirectionPlan.resolution}) · Simulation Required={String(m710Plan.simulationPlan.required)} ({m710Plan.simulationPlan.status})
            </div>
            <div className="text-gray-300">
              <strong>Auditable Decisions:</strong>{" "}
              {m710Plan.decisions.map((d) => `${d.category}: ${d.selectedOption}`).join(" · ")}
            </div>
            <div className="text-amber-300">
              <strong>Capability Honesty:</strong> {m710Plan.simulationPlan.honestyNote}
            </div>
          </div>
        )}

        {/* M7.1 Universal Topic Understanding Panel (Optional Inspect & Edit Before Production) */}
        {understandingPlan && (
          <div
            data-testid="m71-understanding-panel"
            className="rounded-lg border border-indigo-700/80 bg-slate-950/90 p-4 text-xs space-y-3"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-indigo-900/70 pb-2">
              <div className="flex flex-wrap items-center gap-2">
                <strong className="text-indigo-200">
                  M7.1 Universal Topic Understanding
                </strong>
                <span className="rounded border border-indigo-600/60 bg-indigo-950/70 px-2 py-0.5 font-mono text-[10px] text-indigo-200">
                  {understandingPlan.understanding.topic_type}
                </span>
                <span className="rounded border border-slate-700 bg-slate-900 px-2 py-0.5 font-mono text-[10px] text-gray-300">
                  {understandingPlan.understanding.understanding_status}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <span
                  className={`rounded border px-2 py-0.5 font-mono text-[10px] ${statusTone(
                    understandingPlan.domain_classification.primary_domain.capability_status
                  )}`}
                >
                  Primary: {understandingPlan.domain_classification.primary_domain.name} (
                  {understandingPlan.domain_classification.primary_domain.capability_status})
                </span>
                {understandingPlan.domain_classification.supporting_domains.map((sd) => (
                  <span
                    key={sd.domain_id}
                    className="rounded border border-gray-700 bg-gray-900 px-2 py-0.5 font-mono text-[10px] text-gray-300"
                  >
                    +{sd.name} ({sd.capability_status})
                  </span>
                ))}
              </div>
            </div>

            {/* Editable Interpreted Topic */}
            <div className="flex flex-wrap items-center gap-2">
              <label className="text-gray-400 font-medium">
                {uiLang === "en" ? "Interpreted Topic:" : "Chủ đề đã chuẩn hóa:"}
              </label>
              <input
                type="text"
                value={editedNormalizedTopic}
                onChange={(e) => setEditedNormalizedTopic(e.target.value)}
                className="flex-1 min-w-[200px] rounded border border-gray-700 bg-gray-900 px-2.5 py-1 text-xs text-white"
              />
              <button
                type="button"
                onClick={() => {
                  const trimmed = editedNormalizedTopic.trim();
                  if (trimmed) {
                    setTopic(trimmed);
                    onSyncTopic?.(trimmed);
                  }
                }}
                className="rounded border border-indigo-500/70 bg-indigo-900/40 px-2.5 py-1 text-[11px] text-indigo-200 hover:bg-indigo-800/60"
              >
                {uiLang === "en" ? "Apply to Topic" : "Áp dụng vào Chủ đề"}
              </button>
            </div>

            {/* Intent, Complexity, Scope & Prerequisites Summary */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5 text-gray-300">
              <div className="rounded border border-gray-800 bg-gray-900/60 p-2.5 space-y-1">
                <div className="text-[11px] font-semibold text-indigo-300">Intent &amp; Scope</div>
                <div>
                  <strong>Intent:</strong> {understandingPlan.understanding.user_intent.primary_intent}
                </div>
                <div>
                  <strong>Scope:</strong> {understandingPlan.understanding.scope.level} ·{" "}
                  <strong>Audience:</strong> {understandingPlan.understanding.target_audience}
                </div>
              </div>
              <div className="rounded border border-gray-800 bg-gray-900/60 p-2.5 space-y-1">
                <div className="text-[11px] font-semibold text-indigo-300">Complexity &amp; Abstraction</div>
                <div>
                  <strong>Complexity:</strong> {understandingPlan.complexity_analysis.category} (
                  {Math.round(understandingPlan.complexity_analysis.composite_structural_score * 100)}/100)
                </div>
                <div>
                  <strong>Abstraction:</strong> {understandingPlan.complexity_analysis.abstraction_level}
                </div>
              </div>
              <div className="rounded border border-gray-800 bg-gray-900/60 p-2.5 space-y-1">
                <div className="text-[11px] font-semibold text-indigo-300">Prerequisite Graph</div>
                <div>
                  <strong>Max Depth:</strong> {understandingPlan.prerequisite_graph.max_depth} ·{" "}
                  <strong>Cycle:</strong> {understandingPlan.prerequisite_graph.has_cycle ? "DETECTED" : "None (DAG)"}
                </div>
                <div className="truncate" title={understandingPlan.prerequisite_graph.topological_order.join(" → ")}>
                  <strong>Order:</strong>{" "}
                  {understandingPlan.prerequisite_graph.topological_order.slice(0, 5).join(" → ") || "—"}
                </div>
              </div>
            </div>

            {/* Learning Objectives + Concepts + Recommended Visualizations */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5 text-gray-300">
              <div className="rounded border border-gray-800 bg-gray-900/50 p-2.5 space-y-1">
                <div className="text-[11px] font-semibold text-cyan-300">
                  Learning Objectives ({understandingPlan.understanding.learning_objectives.length})
                </div>
                <ul className="list-disc pl-4 space-y-0.5 text-[11px]">
                  {understandingPlan.understanding.learning_objectives.slice(0, 4).map((obj, idx) => (
                    <li key={idx}>{obj}</li>
                  ))}
                </ul>
              </div>
              <div className="rounded border border-gray-800 bg-gray-900/50 p-2.5 space-y-1">
                <div className="text-[11px] font-semibold text-cyan-300">
                  Core Concepts ({understandingPlan.concept_decomposition.concepts.length})
                </div>
                <div className="flex flex-wrap gap-1">
                  {understandingPlan.concept_decomposition.concepts.slice(0, 8).map((c) => (
                    <span
                      key={c.concept_id}
                      className="rounded border border-gray-700 bg-gray-950 px-1.5 py-0.5 text-[10px] text-gray-200"
                    >
                      {c.canonical_name}
                    </span>
                  ))}
                </div>
              </div>
              <div className="rounded border border-gray-800 bg-gray-900/50 p-2.5 space-y-1">
                <div className="text-[11px] font-semibold text-cyan-300">
                  Recommended Visuals ({understandingPlan.recommended_visualizations.length})
                </div>
                <div className="space-y-1">
                  {understandingPlan.recommended_visualizations.slice(0, 4).map((v, idx) => (
                    <div key={idx} className="flex items-center justify-between gap-1 text-[10px]">
                      <span className="text-gray-200">{v.representation_type}</span>
                      <span className={`rounded border px-1.5 py-0.2 font-mono ${statusTone(v.support_status)}`}>
                        {v.support_status}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Unresolved Questions / Clarification / Gaps */}
            {(understandingPlan.understanding.ambiguity.clarification_required ||
              understandingPlan.understanding.unresolved_questions.length > 0 ||
              understandingPlan.production_constraints.blocking_reasons.length > 0) && (
              <div className="rounded border border-amber-700/70 bg-amber-950/30 p-2.5 text-[11px] text-amber-200 space-y-1">
                {understandingPlan.production_constraints.blocking_reasons.map((r, i) => (
                  <div key={`blk-${i}`}>⚠ {r}</div>
                ))}
                {understandingPlan.understanding.ambiguity.clarification_questions.map((q, i) => (
                  <div key={`clr-${i}`}>? Clarification suggested: {q}</div>
                ))}
                {understandingPlan.understanding.unresolved_questions.slice(0, 2).map((q, i) => (
                  <div key={`unr-${i}`}>• Open question (M7.2 research): {q}</div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Live Plan Preview Card */}
        {planPreview && (
          <div className="rounded-lg border border-cyan-800/80 bg-slate-950/80 p-4 text-xs space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <strong className="text-cyan-200">
                Production Plan Preview — {planPreview.workflow.workflow_id} v{planPreview.workflow.version}
              </strong>
              <span className={`rounded border px-2 py-0.5 font-mono text-[10px] ${statusTone(planPreview.domain_capability_status)}`}>
                Domain: {planPreview.detected_domain ?? "none"} ({planPreview.domain_capability_status})
              </span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-2 text-gray-300">
              <div>
                <strong>M6.7 Template:</strong>{" "}
                {planPreview.template
                  ? `${planPreview.template.name} v${planPreview.template.version} [${planPreview.template.match_tier}]`
                  : "None"}
              </div>
              <div>
                <strong>M4.5 Director:</strong>{" "}
                {planPreview.director_preview.available
                  ? `${planPreview.director_preview.visual_method} (${planPreview.director_preview.uses_3d ? "3D+2D" : "2D"}) · ${planPreview.director_preview.scene_count} scenes`
                  : "Not available for unsupported domain"}
              </div>
              <div>
                <strong>DAG Branches:</strong>{" "}
                {planPreview.workflow.conditional_branches.length > 0
                  ? planPreview.workflow.conditional_branches.join(", ")
                  : "Standard (no domain branch)"}
              </div>
            </div>
            {planPreview.warnings.length > 0 && (
              <ul className="list-disc pl-4 text-amber-200">
                {planPreview.warnings.map((w, i) => <li key={i}>{w}</li>)}
              </ul>
            )}
          </div>
        )}
      </form>

      {/* ── Real-Time Progress, Controls & Complete Create Result Experience ── */}
      {activeJob && (
        <section className="rounded-xl border border-gray-700 bg-gray-900/95 p-5 space-y-5">
          {/* Header + Status + Controls (Phase K) */}
          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-gray-800 pb-4">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className={`rounded border px-2.5 py-0.5 text-xs font-mono font-bold ${statusTone(activeJob.status)}`}>
                  {activeJob.status}
                </span>
                <h3 className="text-base font-bold text-white">{activeJob.request.topic}</h3>
              </div>
              <p className="text-[11px] text-gray-400 font-mono">
                Create: {activeJob.create_job_id} · M6 Job: {activeJob.m6_job_id} · Workflow: {activeJob.workflow_execution_id ?? "pending"} · Template: {activeJob.template_id ?? "auto"} v{activeJob.template_version ?? "—"}
              </p>
            </div>
            <div className="flex flex-wrap gap-2 text-xs">
              {!TERMINAL_STATUSES.has(activeJob.status) && activeJob.status !== "PAUSED" && (
                <button
                  type="button"
                  disabled={actionBusy}
                  onClick={() => void handleJobAction("pause")}
                  className="rounded border border-amber-600/70 px-3 py-1.5 text-amber-200 hover:bg-amber-950/50"
                >
                  Pause
                </button>
              )}
              {activeJob.status === "PAUSED" && (
                <button
                  type="button"
                  disabled={actionBusy}
                  onClick={() => void handleJobAction("resume")}
                  className="rounded border border-emerald-600/70 px-3 py-1.5 text-emerald-200 hover:bg-emerald-950/50"
                >
                  Resume
                </button>
              )}
              {activeJob.status !== "COMPLETED" && activeJob.status !== "CANCELLED" && (
                <button
                  type="button"
                  disabled={actionBusy}
                  onClick={() => void handleJobAction("cancel")}
                  className="rounded border border-rose-600/70 px-3 py-1.5 text-rose-200 hover:bg-rose-950/50"
                >
                  Cancel
                </button>
              )}
              {(activeJob.status === "FAILED" || activeJob.status === "CANCELLED" || activeJob.status === "PARTIAL") && (
                <button
                  type="button"
                  disabled={actionBusy}
                  onClick={() => void handleJobAction("retry")}
                  className="rounded border border-cyan-500/70 px-3 py-1.5 text-cyan-200 hover:bg-cyan-950/50"
                >
                  Retry (Idempotent)
                </button>
              )}
              <button
                type="button"
                onClick={() => void fetchJobById(activeJob.create_job_id)}
                className="rounded border border-gray-600 px-3 py-1.5 text-gray-300 hover:border-gray-400"
              >
                Refresh
              </button>
            </div>
          </div>

          {/* M7.11 Real Backend-Driven 9-Milestone Progress Tracker (Zero Fake Timers) */}
          {activeJob.progress_milestones && activeJob.progress_milestones.length > 0 && (
            <div
              data-testid="m711-one-click-progress"
              className="rounded-lg border border-gray-800 bg-slate-950/90 p-3.5 space-y-2"
            >
              <div className="flex items-center justify-between text-xs">
                <strong className="text-emerald-300">
                  M7.11 Live Production Progress (Persisted Backend State)
                </strong>
                <a
                  href={`/jobs/${encodeURIComponent(activeJob.create_job_id)}`}
                  className="text-cyan-300 hover:underline font-mono text-[11px]"
                >
                  Open Unified Result Page →
                </a>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
                {activeJob.progress_milestones.map((m) => (
                  <div
                    key={m.key}
                    className="flex items-center justify-between rounded border border-gray-800 bg-gray-900/70 px-2.5 py-1.5"
                  >
                    <span className="text-gray-200">{m.label}</span>
                    <span className={`font-mono text-[10px] px-1.5 py-0.5 rounded border ${statusTone(m.status)}`}>
                      {m.status}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* M7.11 Unified Final Intelligence, M1 Skills & M7.9 Verification Summary */}
          {activeJob.m7_intelligence && (
            <div
              data-testid="m711-final-result"
              className="rounded-lg border border-violet-700/70 bg-slate-950/90 p-3.5 text-xs space-y-2"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-violet-900/60 pb-1.5">
                <strong className="text-violet-200">
                  M7.10 Production Brain × M7.9 Educational Quality × M1 Skills
                </strong>
                <span className="font-mono text-[11px] text-violet-300">
                  Mode: {activeJob.m7_intelligence.production_mode} · Template: {activeJob.m7_intelligence.selected_template}
                </span>
              </div>
              <div className="text-gray-300">
                <strong>Skills Routed (Disk-Verified):</strong>{" "}
                {activeJob.m7_intelligence.selected_skills
                  .map((s) => `${s.skillId}${s.skillFileExists ? "" : " (missing)"}`)
                  .join(", ")}
              </div>
              <div className="text-gray-300">
                <strong>Strategy:</strong> Research={activeJob.m7_intelligence.research_depth} · Explanation={activeJob.m7_intelligence.explanation_strategy} · Narrative={activeJob.m7_intelligence.narrative_structure} · Simulation={String(activeJob.m7_intelligence.simulation_required)} ({activeJob.m7_intelligence.simulation_status}) · Audio={activeJob.m7_intelligence.audio_provider}
              </div>
              {activeJob.m7_intelligence.m79_evaluation && (
                <div className="space-y-1 border-t border-gray-800 pt-2">
                  <div className="text-sky-200">
                    <strong>M7.9 Educational Quality:</strong> {activeJob.m7_intelligence.m79_evaluation.before_status} → <strong>{activeJob.m7_intelligence.m79_evaluation.after_status}</strong> · Human Review: {activeJob.m7_intelligence.m79_evaluation.human_review_status}
                    {activeJob.m7_intelligence.m79_evaluation.resolved_defect_codes.length > 0 && (
                      <> · Auto-Repaired: {activeJob.m7_intelligence.m79_evaluation.resolved_defect_codes.join(", ")}</>
                    )}
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-[11px] text-gray-400">
                    <div><strong className="text-emerald-300">Automatically verified:</strong> {activeJob.m7_intelligence.m79_evaluation.verification_taxonomy.automatically_verified.join("; ")}</div>
                    <div><strong className="text-amber-300">Not verified:</strong> {activeJob.m7_intelligence.m79_evaluation.verification_taxonomy.not_verified.join("; ")}</div>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Real Backend Stage Progress Bar (Derived strictly from persisted M6.2 stages) */}
          <div className="space-y-1.5">
            <div className="flex justify-between text-xs text-gray-300">
              <span>
                Stage: <strong className="font-mono text-cyan-300">{activeJob.current_stage ?? "—"}</strong>
              </span>
              <span>
                {activeJob.completed_stage_count}/{activeJob.total_stage_count} stages ({activeJob.progress_pct}%)
              </span>
            </div>
            <div className="h-2.5 w-full overflow-hidden rounded-full bg-gray-800">
              <div
                className="h-full bg-gradient-to-r from-cyan-500 to-emerald-400 transition-all duration-300"
                style={{ width: `${activeJob.progress_pct}%` }}
              />
            </div>
          </div>

          {activeJob.error && (
            <div className="rounded-lg border border-rose-600/80 bg-rose-950/30 p-3 text-xs text-rose-200 space-y-1">
              <div className="font-bold">
                {activeJob.error.category} @ {activeJob.error.stage}
              </div>
              <div>{activeJob.error.message}</div>
              <div className="text-rose-300/80">
                Recovery: {activeJob.error.recovery_recommendation} · Retry eligible: {String(activeJob.error.retry_eligible)}
              </div>
            </div>
          )}

          {activeJob.warnings.length > 0 && (
            <div className="rounded-lg border border-amber-700/70 bg-amber-950/25 p-3 text-xs text-amber-200">
              {activeJob.warnings.map((w, i) => <div key={i}>⚠ {w}</div>)}
            </div>
          )}

          {/* M6.8 Real-Time Observability, Resource Pressure & Recovery Telemetry Bar */}
          {activeJob.observability && (
            <div className="rounded-lg border border-cyan-900/70 bg-slate-950/90 p-3 text-[11px] space-y-1.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2 font-mono">
                  <span className="text-cyan-300 font-semibold">M6.8 Telemetry</span>
                  <span className="text-slate-400">
                    queueWait={activeJob.observability.queue_wait_ms}ms · exec={activeJob.observability.execution_duration_ms}ms
                  </span>
                  <span className="text-slate-400">retries={activeJob.observability.retry_attempts}</span>
                  {activeJob.observability.worker_state && (
                    <span className="text-slate-400">
                      worker={activeJob.observability.worker_state.worker_id} ({activeJob.observability.worker_state.status})
                    </span>
                  )}
                  {activeJob.observability.resource_pressure && (
                    <span className="text-slate-300">
                      pressure={activeJob.observability.resource_pressure.level}
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-2 font-mono">
                  <span
                    className={`rounded border px-1.5 py-0.5 text-[10px] ${
                      activeJob.observability.recovery_status === "VERIFIED_RECOVERED"
                        ? "border-emerald-700 bg-emerald-950/60 text-emerald-300"
                        : activeJob.observability.recovery_status === "RECOVERY_REFUSED" ||
                            activeJob.observability.recovery_status === "RECOVERY_FAILED"
                          ? "border-rose-700 bg-rose-950/60 text-rose-300"
                          : activeJob.observability.recovery_status === "RECOVERING"
                            ? "border-amber-700 bg-amber-950/60 text-amber-300"
                            : "border-slate-700 bg-slate-900 text-slate-300"
                    }`}
                  >
                    RECOVERY: {activeJob.observability.recovery_status}
                  </span>
                  <Link href="/m6#m68-observability" className="text-cyan-300 hover:underline font-sans">
                    Ops Console ↗
                  </Link>
                </div>
              </div>
              {activeJob.observability.active_incidents.length > 0 && (
                <div className="rounded border border-amber-800/70 bg-amber-950/30 px-2.5 py-1.5 text-amber-200">
                  <strong>Incidents ({activeJob.observability.active_incidents.length}):</strong>{" "}
                  {activeJob.observability.active_incidents
                    .map((i) => `[${i.severity}/${i.status}] ${i.title}`)
                    .join(" · ")}
                </div>
              )}
            </div>
          )}

          {/* Result & Inspector Tabs */}
          <div className="flex flex-wrap gap-2 border-b border-gray-800 pb-3 text-xs">
            {(
              [
                ["overview", "1. Video & QC Result"],
                ["workflow", `2. Workflow DAG (${activeJob.stages.length})`],
                ["script", `3. Script · Storyboard · Subtitles`],
                ["artifacts", `4. M6.4 Artifacts (${activeJob.artifacts.length})`],
                ["traceability", "5. M6.5 Traceability & Sources"],
                ["logs", `6. Logs & Audit (${activeJob.logs.length})`],
                [
                  "observability",
                  `7. M6.8 Trace & Recovery (${activeJob.observability?.recovery_history.length ?? 0})`,
                ],
              ] as const
            ).map(([tabId, label]) => (
              <button
                key={tabId}
                type="button"
                onClick={() => setResultTab(tabId)}
                className={`rounded-lg border px-3 py-1.5 ${
                  resultTab === tabId
                    ? "border-cyan-400 bg-cyan-950/60 text-cyan-100 font-medium"
                    : "border-gray-700 text-gray-400 hover:border-gray-500"
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {/* TAB 1: Final Video Preview, Metadata, Download, Scientific vs Technical QC */}
          {resultTab === "overview" && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 text-xs">
              <div className="space-y-3">
                <h4 className="text-sm font-semibold text-cyan-200">Final Educational Video</h4>
                {activeJob.video.exists && activeJob.video.integrity_verified && activeJob.video.preview_url ? (
                  <>
                    <video
                      controls
                      className="w-full max-h-[460px] rounded-lg border border-gray-700 bg-black"
                      src={activeJob.video.preview_url}
                    />
                    <div className="flex flex-wrap gap-2">
                      {activeJob.video.download_url && (
                        <a
                          href={activeJob.video.download_url}
                          download
                          className="rounded-lg bg-emerald-600 hover:bg-emerald-500 px-4 py-2 font-semibold text-white"
                        >
                          Download Verified MP4
                        </a>
                      )}
                      <Link
                        href="/m6"
                        className="rounded-lg border border-cyan-700 px-3 py-2 text-cyan-200 hover:bg-cyan-950/50"
                      >
                        Inspect in M6 OS Console
                      </Link>
                    </div>
                  </>
                ) : (
                  <div className="rounded-lg border border-gray-800 bg-gray-950 p-4 text-gray-400">
                    {TERMINAL_STATUSES.has(activeJob.status)
                      ? "No integrity-verified MP4 available for this job."
                      : "Video is currently being produced by the M4 × M6 pipeline…"}
                  </div>
                )}

                <div className="rounded-lg border border-gray-800 bg-gray-950 p-3 grid grid-cols-2 gap-2 text-[11px]">
                  <div>Duration: <strong>{activeJob.video.duration_sec != null ? `${activeJob.video.duration_sec.toFixed(2)}s` : "—"}</strong></div>
                  <div>Resolution: <strong>{activeJob.video.width && activeJob.video.height ? `${activeJob.video.width}×${activeJob.video.height}` : "—"}</strong></div>
                  <div>FPS: <strong>{activeJob.video.fps ?? "—"}</strong></div>
                  <div>Size: <strong>{activeJob.video.size_bytes != null ? `${(activeJob.video.size_bytes / 1024).toFixed(1)} KB` : "—"}</strong></div>
                  <div>Codecs: <strong>{activeJob.video.video_codec ?? "—"} / {activeJob.video.audio_codec ?? "—"}</strong></div>
                  <div>Integrity: <strong className={activeJob.video.integrity_verified ? "text-emerald-300" : "text-amber-300"}>{activeJob.video.integrity_verified ? "SHA256 VERIFIED" : "NOT VERIFIED"}</strong></div>
                  <div className="col-span-2 font-mono text-[10px] text-gray-400 break-all">
                    SHA256: {activeJob.video.sha256 ?? "—"}
                  </div>
                </div>
              </div>

              <div className="space-y-4">
                {/* Scientific Verification Card (Strictly separate from Technical QC) */}
                <div className="rounded-lg border border-gray-800 bg-gray-950 p-4 space-y-2">
                  <div className="flex items-center justify-between">
                    <h4 className="text-sm font-semibold text-white">Scientific Verification Report</h4>
                    <span className={`rounded border px-2 py-0.5 font-mono text-[10px] ${statusTone(activeJob.scientific_qc.status)}`}>
                      {activeJob.scientific_qc.status}
                    </span>
                  </div>
                  <div className="text-gray-300">
                    Claims verified: <strong>{activeJob.scientific_qc.verified_claims}/{activeJob.scientific_qc.total_claims}</strong> · Disputed: <strong>{activeJob.scientific_qc.disputed_claims}</strong> · Consulted sources: <strong>{activeJob.scientific_qc.consulted_sources_count}/{activeJob.scientific_qc.sources_count}</strong>
                  </div>
                  <p className="text-[11px] text-gray-500">
                    Technical video rendering never implies scientific verification — scientific status is evaluated strictly from verified M4.2/M6.5 claims & sources.
                  </p>
                </div>

                {/* Technical QC Card */}
                <div className="rounded-lg border border-gray-800 bg-gray-950 p-4 space-y-2">
                  <div className="flex items-center justify-between">
                    <h4 className="text-sm font-semibold text-white">Technical Quality Control Report</h4>
                    <span className={`rounded border px-2 py-0.5 font-mono text-[10px] ${statusTone(activeJob.technical_qc.status)}`}>
                      {activeJob.technical_qc.status}
                      {activeJob.technical_qc.overall_score != null ? ` (${activeJob.technical_qc.overall_score}%)` : ""}
                    </span>
                  </div>
                  <div className="space-y-1 max-h-48 overflow-y-auto">
                    {activeJob.technical_qc.checks.map((ck) => (
                      <div key={ck.id} className="flex items-start justify-between gap-2 border-b border-gray-800/80 pb-1 text-[11px]">
                        <span className={ck.passed ? "text-emerald-300" : "text-amber-300"}>
                          {ck.passed ? "✓" : "⚠"} {ck.label}
                        </span>
                        <span className="text-gray-400 text-right">{ck.detail}</span>
                      </div>
                    ))}
                    {activeJob.technical_qc.checks.length === 0 && (
                      <p className="text-gray-500">Technical QC checks not yet recorded.</p>
                    )}
                  </div>
                </div>

                {/* Production Metadata Summary */}
                <div className="rounded-lg border border-gray-800 bg-gray-950 p-4 space-y-1 text-[11px] text-gray-300">
                  <h4 className="text-sm font-semibold text-white mb-1">Production Summary</h4>
                  <div>Domain / Concept: <strong>{activeJob.detected_domain ?? "—"} / {activeJob.detected_concept ?? "—"}</strong></div>
                  <div>M6.7 Template: <strong>{activeJob.template_name ?? activeJob.template_id ?? "—"} (v{activeJob.template_version ?? "—"})</strong></div>
                  <div>M6.2 Workflow: <strong>{activeJob.workflow_id} v{activeJob.workflow_version}</strong></div>
                  <div>M6.3 Leases: <strong className="font-mono">{activeJob.resource_allocation_ids.join(", ") || "—"}</strong></div>
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: Real M6.2 Workflow DAG Stages */}
          {resultTab === "workflow" && (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5 text-xs">
              {activeJob.stages.map((st) => (
                <div key={st.stage_id} className="rounded-lg border border-gray-800 bg-gray-950 p-3 space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-white">{st.stage_name}</span>
                    <span className={`rounded border px-1.5 py-0.5 text-[10px] font-mono ${statusTone(st.status)}`}>
                      {st.status}
                    </span>
                  </div>
                  <div className="flex justify-between text-[11px] text-gray-400">
                    <span>Owner: {st.service_owner}</span>
                    <span>{st.duration_ms} ms {st.reused_from_checkpoint ? "· checkpoint" : ""}</span>
                  </div>
                  {st.error && <p className="text-[11px] text-rose-300">{st.error.message}</p>}
                  {st.status === "FAILED" && st.retry_eligible && (
                    <button
                      type="button"
                      disabled={actionBusy}
                      onClick={() => void handleJobAction("retry_stage", st.stage_id)}
                      className="mt-1 rounded border border-cyan-700 px-2 py-0.5 text-[10px] text-cyan-200 hover:bg-cyan-950"
                    >
                      Retry stage
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}

          {/* TAB 3: Script, Storyboard & Subtitles */}
          {resultTab === "script" && (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 text-xs">
              <div className="rounded-lg border border-gray-800 bg-gray-950 p-3 space-y-2">
                <h4 className="font-semibold text-cyan-200">Script ({activeJob.script_segments.length} segments)</h4>
                {activeJob.script_segments.map((seg) => (
                  <div key={seg.segment_id} className="border-b border-gray-800 pb-1.5">
                    <span className="font-mono text-[10px] text-gray-400">{seg.start_sec}s–{seg.end_sec}s</span>
                    <p className="text-gray-200">{seg.text}</p>
                  </div>
                ))}
                {activeJob.script_segments.length === 0 && <p className="text-gray-500">No script generated yet.</p>}
              </div>
              <div className="rounded-lg border border-gray-800 bg-gray-950 p-3 space-y-2">
                <h4 className="font-semibold text-cyan-200">Storyboard ({activeJob.storyboard_scenes.length} scenes)</h4>
                {activeJob.storyboard_scenes.map((sc) => (
                  <div key={sc.scene_id} className="border-b border-gray-800 pb-1.5">
                    <div className="font-medium text-white">{sc.title} ({sc.duration_sec}s)</div>
                    <p className="text-gray-400">{sc.visual_goal}</p>
                  </div>
                ))}
                {activeJob.storyboard_scenes.length === 0 && <p className="text-gray-500">No storyboard generated yet.</p>}
              </div>
              <div className="rounded-lg border border-gray-800 bg-gray-950 p-3 space-y-2 max-h-96 overflow-y-auto">
                <h4 className="font-semibold text-cyan-200">Subtitles ({activeJob.subtitles.length} cues)</h4>
                {activeJob.subtitles.map((cue) => (
                  <div key={cue.index} className="border-b border-gray-800 pb-1">
                    <div className="font-mono text-[10px] text-gray-400">{cue.start} → {cue.end}</div>
                    <div className="text-gray-200">{cue.text}</div>
                  </div>
                ))}
                {activeJob.subtitles.length === 0 && <p className="text-gray-500">No subtitles generated yet.</p>}
              </div>
            </div>
          )}

          {/* TAB 4: M6.4 Artifact Registry */}
          {resultTab === "artifacts" && (
            <div className="space-y-2 text-xs">
              {activeJob.artifacts.map((art) => (
                <div key={art.artifact_id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-gray-800 bg-gray-950 px-3 py-2">
                  <div>
                    <strong className="text-white">{art.name}</strong>{" "}
                    <span className="font-mono text-[11px] text-cyan-300">[{art.type}]</span>{" "}
                    <span className="text-gray-400">v{art.version} · {art.producer}</span>
                  </div>
                  <div className="flex items-center gap-2 font-mono text-[11px]">
                    <span className="text-gray-400">{art.content_hash.slice(0, 14)}… ({art.size_bytes} B)</span>
                    <span className={`rounded border px-1.5 py-0.5 text-[10px] ${statusTone(art.integrity_status)}`}>
                      {art.integrity_status}
                    </span>
                  </div>
                </div>
              ))}
              {activeJob.artifacts.length === 0 && <p className="text-gray-500">No M6.4 artifacts registered yet.</p>}
            </div>
          )}

          {/* TAB 5: M6.5 Knowledge Traceability & Sources */}
          {resultTab === "traceability" && (
            <div className="space-y-4 text-xs">
              {activeJob.traceability ? (
                <>
                  <div className="rounded-lg border border-gray-800 bg-gray-950 p-3 space-y-1">
                    <div className="font-mono text-[11px] text-cyan-300">
                      {activeJob.traceability.chain_stages.join(" → ")}
                    </div>
                    <div>
                      All Scenes Grounded: <strong>{String(activeJob.traceability.all_scenes_grounded)}</strong> · Flagged: <strong>{activeJob.traceability.flagged_scene_count}</strong> · Scientific Status: <strong>{activeJob.traceability.scientific_status}</strong>
                    </div>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <div className="rounded-lg border border-gray-800 bg-gray-950 p-3 space-y-1.5">
                      <h5 className="font-semibold text-white">Sources ({activeJob.sources.length})</h5>
                      {activeJob.sources.map((src) => (
                        <div key={src.source_id} className="border-b border-gray-800 pb-1">
                          <div className="text-gray-200">{src.title}</div>
                          <div className="text-[10px] text-gray-400">{src.kind} · consulted={String(src.consulted)}</div>
                        </div>
                      ))}
                    </div>
                    <div className="rounded-lg border border-gray-800 bg-gray-950 p-3 space-y-1.5">
                      <h5 className="font-semibold text-white">Scene-to-Claim Trace ({activeJob.traceability.scenes.length})</h5>
                      {activeJob.traceability.scenes.map((sc) => (
                        <div key={sc.scene_id} className="border-b border-gray-800 pb-1">
                          <strong className="text-white">{sc.title}</strong> ({sc.timecode_range}) · [{sc.validation_status}] · claims={sc.claim_ids.length}
                        </div>
                      ))}
                    </div>
                  </div>
                </>
              ) : (
                <p className="text-gray-500">Knowledge traceability will populate upon stage completion.</p>
              )}
            </div>
          )}

          {/* TAB 6: Production Logs & M6.1 Audit Trail */}
          {resultTab === "logs" && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 text-[11px]">
              <div className="rounded-lg border border-gray-800 bg-gray-950 p-3 max-h-72 overflow-y-auto space-y-1 font-mono">
                <h5 className="font-sans text-xs font-semibold text-cyan-200 mb-1">Production Logs</h5>
                {activeJob.logs.map((l, idx) => (
                  <div key={idx} className={l.level === "error" ? "text-rose-300" : l.level === "warn" ? "text-amber-200" : "text-gray-300"}>
                    [{l.stage}] {l.message}
                  </div>
                ))}
              </div>
              <div className="rounded-lg border border-gray-800 bg-gray-950 p-3 max-h-72 overflow-y-auto space-y-1 font-mono">
                <h5 className="font-sans text-xs font-semibold text-cyan-200 mb-1">M6.1 Audit Trail</h5>
                {activeJob.audit_events.map((ev, idx) => (
                  <div key={idx} className="text-gray-300">
                    {ev.action} ({ev.from_status ?? "—"} → {ev.to_status ?? "—"}): {ev.detail}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* TAB 7: M6.8 Distributed Trace, Incidents, RCA & Recovery History */}
          {resultTab === "observability" && (
            <div className="space-y-4 text-xs">
              {activeJob.observability ? (
                <>
                  <div className="rounded-lg border border-gray-800 bg-gray-950 p-3 font-mono text-[11px] flex flex-wrap justify-between gap-2">
                    <span>trace_id={activeJob.observability.trace_id ?? "—"}</span>
                    <span>correlation_id={activeJob.observability.correlation_id ?? "—"}</span>
                    <span>queue_wait={activeJob.observability.queue_wait_ms}ms · exec={activeJob.observability.execution_duration_ms}ms</span>
                  </div>

                  {activeJob.observability.trace_summary && (
                    <div className="rounded-lg border border-gray-800 bg-gray-950 p-3 space-y-1.5">
                      <h5 className="font-semibold text-cyan-200">
                        Distributed Trace Spans ({activeJob.observability.trace_summary.spans.length})
                      </h5>
                      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-1.5 font-mono text-[10px]">
                        {activeJob.observability.trace_summary.spans.map((sp) => (
                          <div key={sp.span_id} className="rounded border border-gray-800 bg-gray-900/70 p-2">
                            <div className="flex justify-between">
                              <strong className="text-white">{sp.stage_name}</strong>
                              <span className={sp.status === "FAILED" ? "text-rose-400" : "text-emerald-400"}>
                                {sp.status}
                              </span>
                            </div>
                            <div className="text-gray-400">
                              wait={sp.queue_wait_ms}ms · exec={sp.execution_duration_ms}ms · att={sp.attempt}
                            </div>
                            {sp.error_message && <div className="text-rose-300 truncate">{sp.error_message}</div>}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                    <div className="rounded-lg border border-gray-800 bg-gray-950 p-3 space-y-2">
                      <h5 className="font-semibold text-cyan-200">
                        Recovery History ({activeJob.observability.recovery_history.length})
                      </h5>
                      {activeJob.observability.recovery_history.length === 0 ? (
                        <div className="text-gray-500">No recovery actions were required for this job.</div>
                      ) : (
                        activeJob.observability.recovery_history.map((rec) => (
                          <div key={rec.recovery_id} className="rounded border border-gray-800 bg-gray-900/60 p-2 space-y-1">
                            <div className="flex justify-between font-mono text-[11px]">
                              <strong className="text-white">{rec.action_type} (att {rec.attempt}/{rec.max_attempts})</strong>
                              <span className={rec.status === "VERIFIED_RECOVERED" ? "text-emerald-300" : "text-rose-300"}>
                                {rec.status}
                              </span>
                            </div>
                            <div className="text-gray-300">{rec.reason}</div>
                            <div className="text-cyan-300 text-[11px]">Verification: {rec.verification_detail}</div>
                            <div className="text-[10px] font-mono text-gray-400">
                              preserved=[{rec.preserved_checkpoints.join(", ") || "none"}] · regenerated=[{rec.regenerated_stages.join(", ") || "none"}]
                            </div>
                          </div>
                        ))
                      )}
                    </div>

                    <div className="rounded-lg border border-gray-800 bg-gray-950 p-3 space-y-2">
                      <h5 className="font-semibold text-cyan-200">
                        Incidents & RCA ({activeJob.observability.active_incidents.length})
                      </h5>
                      {activeJob.observability.active_incidents.length === 0 ? (
                        <div className="text-gray-500">No incidents recorded for this job.</div>
                      ) : (
                        activeJob.observability.active_incidents.map((inc) => (
                          <div key={inc.incident_id} className="rounded border border-gray-800 bg-gray-900/60 p-2 space-y-1">
                            <div className="flex justify-between font-mono text-[11px]">
                              <strong className="text-amber-200">[{inc.severity}] {inc.title}</strong>
                              <span className="text-gray-400">{inc.status}</span>
                            </div>
                            <div className="text-gray-300">Cause: {inc.confirmed_cause ?? inc.suspected_cause}</div>
                            {inc.resolution_evidence && (
                              <div className="text-emerald-300 text-[11px]">Resolution: {inc.resolution_evidence}</div>
                            )}
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                </>
              ) : (
                <div className="text-gray-500">M6.8 telemetry is loading from the backend…</div>
              )}
            </div>
          )}
        </section>
      )}

      {/* ── Persistent Create Job History (Survives Refresh / Restart) ── */}
      {jobsHistory.length > 0 && (
        <section className="rounded-xl border border-gray-800 bg-gray-900/70 p-4 space-y-2">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-gray-200">
              {uiLang === "en" ? `Unified Create Job History (${jobsHistory.length})` : `Lịch sử Sản xuất Create (${jobsHistory.length})`}
            </h3>
            <button
              type="button"
              onClick={() => void refreshHistory()}
              className="text-xs text-cyan-300 hover:underline"
            >
              Refresh
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
            {jobsHistory.slice(0, 9).map((j) => (
              <button
                key={j.create_job_id}
                type="button"
                onClick={() => void fetchJobById(j.create_job_id)}
                className={`rounded-lg border p-2.5 text-left text-xs ${
                  activeJob?.create_job_id === j.create_job_id
                    ? "border-cyan-400 bg-cyan-950/40"
                    : "border-gray-800 bg-gray-950/70 hover:border-gray-600"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-medium text-white truncate">{j.request.topic}</span>
                  <span className={`rounded border px-1.5 py-0.5 text-[10px] font-mono ${statusTone(j.status)}`}>
                    {j.status}
                  </span>
                </div>
                <div className="mt-1 text-[10px] text-gray-400 font-mono truncate">
                  {j.create_job_id} · {j.progress_pct}% · {j.detected_domain ?? "auto"}
                </div>
              </button>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
