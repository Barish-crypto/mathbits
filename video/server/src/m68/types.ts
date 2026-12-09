/**
 * M6.8 — Universal Observability & Autonomous Recovery Engine Types.
 *
 * Strongly typed contracts covering:
 * - Phase B: Unified TelemetryEvent
 * - Phase C: End-to-end Distributed Tracing
 * - Phase D & E: System, Resource & M4 Production Metrics (with honest MeasurementStatus)
 * - Phase F: Structured Logging (secret-redacted, searchable, bounded)
 * - Phase G: Multi-layer Health Monitoring (M6 + M4 + Infrastructure)
 * - Phase H: Incident Management Lifecycle (P0–P3)
 * - Phase I: Evidence-based Root Cause Analysis (20 failure classes)
 * - Phase J & K: Bounded Autonomous & Checkpoint Recovery
 * - Phase L: Resource Pressure Protection (hysteresis + cooldown)
 */

export type TelemetrySeverity = "DEBUG" | "INFO" | "WARN" | "ERROR" | "CRITICAL";

export type TelemetrySubsystem =
  | "CREATE"
  | "M6_JOB_CONTROL"
  | "M6_WORKFLOW"
  | "M6_SCHEDULER"
  | "M6_ARTIFACT"
  | "M6_KNOWLEDGE"
  | "M6_MULTIJOB"
  | "M6_TEMPLATE"
  | "M4_RESEARCH"
  | "M4_VALIDATION"
  | "M4_SCRIPT"
  | "M4_STORYBOARD"
  | "M4_VISUALIZATION"
  | "M4_ANIMATION"
  | "M4_AUDIO"
  | "M4_SUBTITLES"
  | "M4_TIMELINE"
  | "M4_RENDER"
  | "M4_QC"
  | "INFRASTRUCTURE"
  | "RECOVERY";

export type TelemetryEventType =
  | "STRUCTURED_LOG"
  | "METRIC_SAMPLE"
  | "TRACE_SPAN"
  | "JOB_EVENT"
  | "WORKFLOW_EVENT"
  | "RESOURCE_OBSERVATION"
  | "WORKER_HEARTBEAT"
  | "ARTIFACT_INTEGRITY"
  | "SCIENTIFIC_VALIDATION"
  | "RENDER_EVENT"
  | "QC_EVENT"
  | "INCIDENT_EVENT"
  | "RECOVERY_EVENT"
  | "SECURITY_AUDIT";

export type TelemetryOutcome =
  | "SUCCESS"
  | "FAILURE"
  | "PARTIAL"
  | "BLOCKED"
  | "SKIPPED"
  | "IN_PROGRESS"
  | "CANCELLED"
  | "UNKNOWN";

export interface TelemetryEvent {
  event_id: string;
  timestamp: string;
  event_type: TelemetryEventType;
  severity: TelemetrySeverity;
  source_component: string;
  subsystem: TelemetrySubsystem;
  job_id: string | null;
  batch_id: string | null;
  workflow_execution_id: string | null;
  node_execution_id: string | null;
  worker_id: string | null;
  artifact_id: string | null;
  template_id: string | null;
  correlation_id: string | null;
  trace_id: string | null;
  span_id: string | null;
  parent_span_id: string | null;
  attempt: number;
  duration: number | null;
  outcome: TelemetryOutcome;
  attributes: Record<string, unknown>;
}

// ── Phase C: Distributed Tracing ──────────────────────────────────────────────

export type TraceSpanKind =
  | "CREATE_REQUEST"
  | "JOB_CREATION"
  | "TEMPLATE_SELECTION"
  | "WORKFLOW_INSTANTIATION"
  | "RESOURCE_ALLOCATION"
  | "STAGE_EXECUTION"
  | "M4_SERVICE_CALL"
  | "FFMPEG_SUBPROCESS"
  | "DB_OPERATION"
  | "API_REQUEST"
  | "LOCAL_INFERENCE"
  | "AGENT_HOST"
  | "RECOVERY_ACTION";

export interface TraceSpanRecord {
  span_id: string;
  trace_id: string;
  parent_span_id: string | null;
  correlation_id: string;
  job_id: string | null;
  workflow_id: string | null;
  node_id: string | null;
  stage_name: string;
  kind: TraceSpanKind;
  attempt: number;
  status: "RUNNING" | "SUCCEEDED" | "FAILED" | "BLOCKED" | "SKIPPED" | "CANCELLED";
  started_at: string;
  ended_at: string | null;
  queue_wait_ms: number;
  execution_duration_ms: number | null;
  artifact_refs: string[];
  error_message: string | null;
  attributes: Record<string, unknown>;
}

export interface DistributedTraceSummary {
  trace_id: string;
  correlation_id: string;
  job_id: string | null;
  workflow_id: string | null;
  started_at: string;
  ended_at: string | null;
  total_queue_wait_ms: number;
  total_execution_ms: number;
  span_count: number;
  failed_span_count: number;
  spans: TraceSpanRecord[];
}

// ── Phase D & E: System, Resource & M4 Production Metrics ─────────────────────

export type MeasurementStatus = "MEASURED" | "ESTIMATED" | "UNKNOWN" | "NOT_AVAILABLE";

export interface MetricRecord {
  metric_id: string;
  name: string;
  category:
    | "CPU"
    | "MEMORY"
    | "GPU"
    | "DISK"
    | "PROCESS"
    | "NETWORK"
    | "M4_RESEARCH"
    | "M4_SCRIPT"
    | "M4_VISUALIZATION"
    | "M4_ANIMATION"
    | "M4_AUDIO"
    | "M4_SUBTITLES"
    | "M4_RENDERING"
    | "M4_QC";
  value: number | null;
  unit: string;
  timestamp: string;
  measurement_source: string;
  collection_method: string;
  status: MeasurementStatus;
  sampling_interval_ms: number | null;
  job_id?: string | null;
  labels?: Record<string, string | number | boolean | null>;
}

export interface SystemResourceSnapshot {
  captured_at: string;
  metrics: MetricRecord[];
  summary: {
    cpu_utilization_pct: number | null;
    cpu_status: MeasurementStatus;
    cpu_cores: number;
    ram_total_mb: number;
    ram_used_mb: number;
    ram_available_mb: number;
    ram_used_pct: number;
    process_rss_mb: number;
    gpu_available: boolean;
    gpu_utilization_pct: number | null;
    gpu_status: MeasurementStatus;
    vram_used_mb: number | null;
    vram_available_mb: number | null;
    disk_total_gb: number | null;
    disk_free_gb: number | null;
    disk_used_pct: number | null;
    disk_status: MeasurementStatus;
    artifact_storage_bytes: number;
    active_workers: number;
    ffmpeg_process_count: number | null;
    ffprobe_process_count: number | null;
    inference_process_count: number | null;
    network_error_count: number;
  };
}

export interface M4ProductionMetricsRecord {
  job_id: string;
  recorded_at: string;
  research: {
    duration_ms: number | null;
    source_count: number;
    consulted_source_count: number;
    research_failures: number;
    evidence_validation_failures: number;
  };
  script: {
    duration_ms: number | null;
    validation_failures: number;
    unsupported_claims: number;
    revision_count: number;
    segment_count: number;
  };
  visualization: {
    scene_generation_duration_ms: number | null;
    frame_generation_duration_ms: number | null;
    simulation_failures: number;
    unsupported_domain: boolean;
  };
  animation: {
    duration_ms: number | null;
    frame_count: number | null;
    frame_generation_errors: number;
    motion_validation_failures: number;
  };
  audio: {
    narration_duration_sec: number | null;
    generation_duration_ms: number | null;
    decoding_failures: number;
    silence_detected: boolean | null;
    quality_warnings: number;
  };
  subtitles: {
    generation_duration_ms: number | null;
    cue_count: number;
    out_of_range_cues: number;
    timing_mismatches: number;
  };
  rendering: {
    duration_ms: number | null;
    encoding_profile: string | null;
    frame_rate: number | null;
    resolution: string | null;
    video_bitrate_bps: number | null;
    audio_bitrate_bps: number | null;
    ffmpeg_exit_code: number | null;
    render_failures: number;
  };
  quality_control: {
    technical_qc_verdict: string;
    scientific_qc_verdict: string;
    human_review_status: string;
    integrity_status: string;
    failed_quality_gates: string[];
  };
}

// ── Phase F: Structured Logging ───────────────────────────────────────────────

export interface StructuredLogRecord {
  log_id: string;
  timestamp: string;
  level: TelemetrySeverity;
  component: string;
  message: string;
  job_id: string | null;
  workflow_id: string | null;
  node_id: string | null;
  worker_id: string | null;
  artifact_id: string | null;
  trace_id: string | null;
  error_category: string | null;
  duplicate_count: number;
  is_audit: boolean;
  meta: Record<string, unknown>;
}

export interface LogSearchFilter {
  level?: TelemetrySeverity;
  job_id?: string;
  workflow_id?: string;
  node_id?: string;
  worker_id?: string;
  artifact_id?: string;
  trace_id?: string;
  component?: string;
  error_category?: string;
  since?: string;
  until?: string;
  query?: string;
  limit?: number;
}

// ── Phase G: Multi-Layer Health Monitoring ────────────────────────────────────

export type HealthStatus = "HEALTHY" | "DEGRADED" | "UNHEALTHY" | "UNKNOWN" | "NOT_CONFIGURED";

export interface ComponentHealthResult {
  component_id: string;
  name: string;
  layer: "M6" | "M4" | "INFRASTRUCTURE";
  status: HealthStatus;
  process_alive: boolean | null;
  process_responsive: boolean | null;
  dependency_available: boolean | null;
  production_capability_verified: boolean | null;
  checked_at: string;
  latency_ms: number;
  detail: string;
}

export interface SystemHealthSnapshot {
  overall_status: HealthStatus;
  checked_at: string;
  cached: boolean;
  m6: ComponentHealthResult[];
  m4: ComponentHealthResult[];
  infrastructure: ComponentHealthResult[];
}

// ── Phase H: Incident Management ──────────────────────────────────────────────

export type IncidentStatus =
  | "DETECTED"
  | "TRIAGED"
  | "INVESTIGATING"
  | "MITIGATING"
  | "RECOVERING"
  | "RESOLVED"
  | "CLOSED";

export type IncidentSeverity = "P0" | "P1" | "P2" | "P3";

export interface IncidentRecord {
  incident_id: string;
  fingerprint: string;
  severity: IncidentSeverity;
  status: IncidentStatus;
  category: DiagnosisCauseCategory;
  title: string;
  affected_jobs: string[];
  affected_workflows: string[];
  affected_workers: string[];
  affected_artifacts: string[];
  first_observed: string;
  last_observed: string;
  occurrence_count: number;
  evidence: Array<{ timestamp: string; source: string; detail: string }>;
  suspected_cause: string;
  confirmed_cause: string | null;
  mitigation: string | null;
  recovery_action: string | null;
  resolution_evidence: string | null;
  diagnosis_id: string | null;
  updated_at: string;
}

// ── Phase I: Evidence-Based Root Cause Analysis ───────────────────────────────

export type DiagnosisCauseCategory =
  | "CPU_SATURATION"
  | "RAM_EXHAUSTION"
  | "VRAM_EXHAUSTION"
  | "DISK_FULL"
  | "FFMPEG_FAILURE"
  | "FFPROBE_FAILURE"
  | "AUDIO_GENERATION_FAILURE"
  | "SUBTITLE_TIMING_FAILURE"
  | "WORKER_CRASH"
  | "WORKER_TIMEOUT"
  | "DATABASE_INTERRUPTION"
  | "STORAGE_FAILURE"
  | "INVALID_WORKFLOW"
  | "ARTIFACT_CORRUPTION"
  | "MISSING_EVIDENCE"
  | "SCIENTIFIC_CONTRADICTION"
  | "UNSUPPORTED_DOMAIN"
  | "AUTHENTICATION_FAILURE"
  | "PERMISSION_FAILURE"
  | "LOCAL_MODEL_UNAVAILABLE"
  | "UNKNOWN";

export type DiagnosisStatus = "CONFIRMED" | "STRONGLY_SUSPECTED" | "POSSIBLE" | "UNKNOWN";

export interface DiagnosisReport {
  diagnosis_id: string;
  created_at: string;
  status: DiagnosisStatus;
  category: DiagnosisCauseCategory;
  suspected_cause: string;
  supporting_evidence: string[];
  contradicting_evidence: string[];
  affected_components: string[];
  affected_jobs: string[];
  confidence: number;
  unknown_information: string[];
  recommended_action: string;
  auto_recovery_eligible: boolean;
  refusal_reason: string | null;
}

// ── Phase J & K: Autonomous & Checkpoint Recovery ─────────────────────────────

export type RecoveryActionType =
  | "RETRY_TRANSIENT_OPERATION"
  | "RESTART_ISOLATED_WORKER"
  | "REQUEUE_WORKFLOW_NODE"
  | "RESUME_FROM_CHECKPOINT"
  | "REACQUIRE_RESOURCE_ALLOCATION"
  | "REBUILD_TEMPORARY_ARTIFACT"
  | "SWITCH_TO_CPU_FALLBACK"
  | "REDUCE_CONCURRENCY"
  | "PAUSE_LOW_PRIORITY_JOBS"
  | "MARK_PERMANENTLY_FAILED"
  | "REFUSED_BY_POLICY";

export interface RecoveryPreconditionChecks {
  failure_classified: boolean;
  eligibility_validated: boolean;
  within_retry_budget: boolean;
  idempotency_validated: boolean;
  artifact_integrity_validated: boolean;
  resource_available: boolean;
  audit_event_recorded: boolean;
  post_recovery_verified: boolean;
}

export interface RecoveryRunRecord {
  recovery_id: string;
  incident_id: string | null;
  diagnosis_id: string | null;
  job_id: string;
  workflow_execution_id: string | null;
  node_id: string | null;
  action_type: RecoveryActionType;
  attempt: number;
  max_attempts: number;
  backoff_ms: number;
  cooldown_until: string | null;
  status: "PLANNED" | "EXECUTING" | "VERIFIED_RECOVERED" | "FAILED" | "REFUSED" | "SKIPPED";
  preconditions: RecoveryPreconditionChecks;
  preserved_checkpoints: string[];
  regenerated_stages: string[];
  verification_detail: string;
  reason: string;
  started_at: string;
  completed_at: string | null;
}

export interface CheckpointValidationResult {
  valid: boolean;
  job_state_ok: boolean;
  workflow_checkpoint_ok: boolean;
  artifact_hashes_ok: boolean;
  dependency_versions_ok: boolean;
  knowledge_fresh_ok: boolean;
  template_version_ok: boolean;
  resource_available_ok: boolean;
  idempotency_ok: boolean;
  verified_upstream_nodes: string[];
  corrupted_artifact_ids: string[];
  resume_from_node: string | null;
  reasons: string[];
}

// ── Phase L: Resource Pressure Protection ─────────────────────────────────────

export interface ResourcePressureThresholds {
  cpu_high_pct: number;
  cpu_recover_pct: number;
  ram_high_pct: number;
  ram_recover_pct: number;
  disk_high_pct: number;
  disk_recover_pct: number;
  min_free_ram_mb: number;
  min_free_disk_gb: number;
  max_render_queue: number;
  max_inference_queue: number;
  lease_expiry_ms: number;
  cooldown_ms: number;
}

export type ResourcePressureLevel = "NORMAL" | "ELEVATED" | "HIGH" | "CRITICAL";

export interface ResourcePressureDecision {
  evaluated_at: string;
  level: ResourcePressureLevel;
  admit_new_jobs: boolean;
  effective_max_concurrent_renders: number;
  delay_gpu_operations: boolean;
  use_cpu_fallback: boolean;
  pause_low_priority_jobs: boolean;
  expired_leases_released: number;
  active_actions: string[];
  reasons: string[];
  cooldown_active_until: string | null;
}

// ── Worker Health Registry ────────────────────────────────────────────────────

export interface WorkerRecord {
  worker_id: string;
  worker_type: "api" | "m4_production" | "ffmpeg_render" | "m6_orchestrator" | "test_isolated";
  pid: number | null;
  status: "ALIVE" | "DEGRADED" | "HEARTBEAT_LOST" | "CRASHED" | "RESTARTED" | "STOPPED";
  current_job_id: string | null;
  last_heartbeat_at: string;
  started_at: string;
  restart_count: number;
  meta: Record<string, unknown>;
}

// ── Phase M: Create Job Observability Summary ─────────────────────────────────

export interface M68JobObservabilityView {
  job_id: string;
  trace_id: string | null;
  correlation_id: string | null;
  queue_wait_ms: number;
  execution_duration_ms: number;
  retry_attempts: number;
  recovery_status:
    | "NONE"
    | "RECOVERING"
    | "VERIFIED_RECOVERED"
    | "RECOVERY_FAILED"
    | "RECOVERY_REFUSED";
  worker_state: WorkerRecord | null;
  resource_pressure: ResourcePressureDecision;
  active_incidents: IncidentRecord[];
  diagnoses: DiagnosisReport[];
  recovery_history: RecoveryRunRecord[];
  trace_summary: DistributedTraceSummary | null;
  production_metrics: M4ProductionMetricsRecord | null;
}
