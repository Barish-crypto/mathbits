/**
 * M6.6 — Multi-Job Autonomous Execution Engine Type Contracts.
 *
 * Integrates with M6.1 (`M6JobControlPlane`), M6.2 (`M62WorkflowEngine`),
 * M6.3 (`M6ResourceScheduler`), M6.4 (`UniversalArtifactRegistry`),
 * and M6.5 (`UniversalKnowledgeTraceabilityEngine`) without duplicating
 * job lifecycles or workflow engines.
 */
import type { M6JobPriority } from "../m6/types.js";

/**
 * Strictly distinguishes queued/scheduled/dispatched/running/waiting/terminal states.
 * A submitted job is NEVER reported as ACTUALLY_RUNNING until a worker acquires a lease
 * and starts executing.
 */
export const M66_EXECUTION_STATES = [
  "QUEUED",
  "SCHEDULED",
  "DISPATCHED",
  "ACTUALLY_RUNNING",
  "WAITING_FOR_RESOURCE",
  "PAUSED",
  "COMPLETED",
  "FAILED",
  "PARTIAL",
  "CANCELLED",
] as const;
export type M66ExecutionState = (typeof M66_EXECUTION_STATES)[number];

export const M66_SCHEDULING_POLICIES = [
  "FIFO",
  "PRIORITY",
  "FAIR_SHARE",
  "RESOURCE_AWARE",
  "DEADLINE_AWARE",
] as const;
export type M66SchedulingPolicy = (typeof M66_SCHEDULING_POLICIES)[number];

export const M66_SESSION_FAILURE_POLICIES = [
  "CONTINUE_OTHER_JOBS",
  "FAIL_FAST_SESSION",
  "PAUSE_SESSION",
  "REQUIRE_APPROVAL",
] as const;
export type M66SessionFailurePolicy = (typeof M66_SESSION_FAILURE_POLICIES)[number];

export const M66_WORKER_CATEGORIES = [
  "active_jobs",
  "active_workflows",
  "workflow_nodes",
  "research_workers",
  "ai_agent_workers",
  "cpu_workers",
  "gpu_workers",
  "render_workers",
  "audio_workers",
  "model_inference_workers",
] as const;
export type M66WorkerCategory = (typeof M66_WORKER_CATEGORIES)[number];

export const M66_FAILURE_CATEGORIES = [
  "RESEARCH_WORKER_CRASH",
  "AGENT_TIMEOUT",
  "RENDER_FAILURE",
  "GPU_UNAVAILABLE",
  "DISK_CAPACITY",
  "ARTIFACT_INTEGRITY",
  "WORKFLOW_VALIDATION",
  "DB_INTERRUPTION",
  "HEARTBEAT_LOST",
  "CANCELLED_DURING_EXECUTION",
  "SCIENTIFIC_BLOCKER",
  "UNKNOWN",
] as const;
export type M66FailureCategory = (typeof M66_FAILURE_CATEGORIES)[number];

export interface GlobalConcurrencyLimits {
  active_jobs: number;
  active_workflows: number;
  workflow_nodes: number;
  research_workers: number;
  ai_agent_workers: number;
  cpu_workers: number;
  gpu_workers: number;
  render_workers: number;
  audio_workers: number;
  model_inference_workers: number;
}

export interface PerJobResourceBudget {
  max_cpu_units: number;
  max_ram_mb: number;
  max_vram_mb: number;
  max_render_workers: number;
  max_parallel_nodes: number;
}

export interface MultiJobPolicy {
  max_active_jobs: number;
  max_queued_jobs: number;
  max_workflows_per_job: number;
  max_parallel_nodes_per_job: number;
  max_global_workers: number;
  per_job_resource_budget: PerJobResourceBudget;
  priority_policy: M66SchedulingPolicy;
  fairness_policy: "EQUAL_SHARE" | "TENANT_FAIR" | "STRICT_PRIORITY_WITH_AGING";
  failure_isolation_policy: M66SessionFailurePolicy;
  aging_seconds_per_boost: number;
}

export interface JobExecutionContext {
  job_id: string;
  session_id: string | null;
  batch_id: string | null;
  tenant_id: string;
  owner_id: string;
  topic: string;
  workflow_template_id: string;
  workflow_execution_id: string | null;
  priority: M6JobPriority;
  deadline_at: string | null;
  execution_state: M66ExecutionState;
  resource_budget: PerJobResourceBudget;
  artifact_namespace: string;
  execution_policy: {
    max_retries: number;
    run_media_render: boolean;
    allow_shared_cache: boolean;
    private_artifacts: boolean;
    config_hash: string;
  };
  idempotency_key: string | null;
  current_attempt: number;
  retry_count: number;
  queue_wait_ms: number;
  execution_duration_ms: number;
  last_error: string | null;
  last_failure_category: M66FailureCategory | null;
  created_at: string;
  scheduled_at: string | null;
  dispatched_at: string | null;
  started_at: string | null;
  completed_at: string | null;
  updated_at: string;
}

export type MultiJobSessionStatus =
  | "CREATED"
  | "RUNNING"
  | "PAUSED"
  | "REQUIRES_APPROVAL"
  | "COMPLETED"
  | "PARTIAL"
  | "FAILED"
  | "CANCELLED";

export interface MultiJobSession {
  session_id: string;
  name: string;
  tenant_id: string;
  owner_id: string;
  submitted_job_ids: string[];
  active_job_ids: string[];
  queued_job_ids: string[];
  completed_job_ids: string[];
  failed_job_ids: string[];
  cancelled_job_ids: string[];
  session_policy: MultiJobPolicy;
  session_status: MultiJobSessionStatus;
  created_at: string;
  updated_at: string;
}

export interface BatchJobSubmissionItem {
  topic: string;
  language?: "vi" | "en";
  orientation?: "vertical_9x16" | "landscape_16x9";
  target_duration_sec?: number;
  priority?: M6JobPriority;
  deadline_at?: string | null;
  workflow_template_id?: string;
  idempotency_key?: string;
  resource_budget?: Partial<PerJobResourceBudget>;
  run_media_render?: boolean;
  private_artifacts?: boolean;
  config_hash?: string;
}

export interface BatchRequest {
  batch_id?: string;
  name?: string;
  tenant_id?: string;
  owner_id?: string;
  session_id?: string;
  jobs: BatchJobSubmissionItem[];
  shared_configuration?: {
    language?: "vi" | "en";
    orientation?: "vertical_9x16" | "landscape_16x9";
    target_duration_sec?: number;
    workflow_template_id?: string;
    run_media_render?: boolean;
    allow_shared_cache?: boolean;
    private_artifacts?: boolean;
  };
  scheduling_policy?: M66SchedulingPolicy;
  concurrency_limit?: number;
  failure_policy?: M66SessionFailurePolicy;
  strict_all_or_nothing?: boolean;
}

export interface BatchItemOutcome {
  index: number;
  topic: string;
  status: "ACCEPTED" | "DEDUPLICATED" | "REJECTED";
  job_id: string | null;
  idempotency_key: string | null;
  reason: string;
}

export interface BatchExecutionRecord {
  batch_id: string;
  session_id: string;
  name: string;
  tenant_id: string;
  owner_id: string;
  scheduling_policy: M66SchedulingPolicy;
  concurrency_limit: number;
  failure_policy: M66SessionFailurePolicy;
  batch_status:
    | "ACCEPTED"
    | "PARTIAL_ACCEPTED"
    | "RUNNING"
    | "PAUSED"
    | "COMPLETED"
    | "PARTIAL"
    | "FAILED"
    | "CANCELLED";
  total_requested: number;
  accepted_count: number;
  deduplicated_count: number;
  rejected_count: number;
  items: BatchItemOutcome[];
  created_at: string;
  updated_at: string;
}

export interface M66DispatchLease {
  lease_id: string;
  job_id: string;
  attempt_number: number;
  dispatcher_id: string;
  acquired_at: string;
  heartbeat_at: string;
  expires_at: string;
  released_at: string | null;
}

export interface M66ResourceAllocation {
  allocation_id: string;
  job_id: string;
  owner_id: string;
  worker_category: M66WorkerCategory;
  units: number;
  estimated_cpu_units: number;
  estimated_ram_mb: number;
  estimated_vram_mb: number;
  measured_cpu_ms: number | null;
  measured_peak_ram_mb: number | null;
  scheduler_lease_id: string | null;
  status: "RESERVED" | "ACTIVE" | "RELEASED" | "RECLAIMED";
  created_at: string;
  released_at: string | null;
}

export interface M66SchedulerDecision {
  decision_id: string;
  job_id: string;
  policy: M66SchedulingPolicy;
  outcome: "SELECTED" | "DEFERRED_RESOURCE" | "DEFERRED_QUOTA" | "DEFERRED_FAIRNESS" | "DEFERRED_PAUSED";
  effective_score: number;
  base_priority_weight: number;
  aging_boost: number;
  fairness_penalty: number;
  queue_wait_ms: number;
  explanation: string;
  decided_at: string;
}

export interface M66NodeAttemptRecord {
  attempt_id: string;
  job_id: string;
  workflow_execution_id: string | null;
  node_id: string;
  attempt_number: number;
  status: "RUNNING" | "COMPLETED" | "FAILED" | "REJECTED_STALE" | "REJECTED_DUPLICATE" | "REJECTED_CANCELLED";
  worker_id: string;
  result_hash: string | null;
  error_category: M66FailureCategory | null;
  error_message: string | null;
  started_at: string;
  ended_at: string | null;
}

export interface M66FailureRecord {
  event_id: string;
  job_id: string;
  session_id: string | null;
  batch_id: string | null;
  category: M66FailureCategory;
  message: string;
  attempt_number: number;
  isolated: boolean;
  session_action: string;
  recorded_at: string;
}

export interface M66SharedCacheLookupInput {
  requesting_job_id: string;
  requesting_owner_id: string;
  requesting_tenant_id: string;
  artifact_id: string;
  expected_version?: number;
  expected_producer_version?: string;
  expected_config_hash?: string;
  related_claim_ids?: string[];
}

export interface M66SharedCacheLookupResult {
  allowed: boolean;
  artifact_id: string;
  reasons: string[];
  checks: {
    compatible_version: boolean;
    valid_content_hash: boolean;
    compatible_producer_version: boolean;
    compatible_configuration: boolean;
    valid_authorization: boolean;
    no_stale_knowledge: boolean;
    scientific_validation_satisfied: boolean;
  };
}

export interface M66CrossJobInvalidationReport {
  claim_id: string;
  previous_version: number;
  new_version: number;
  affected_job_ids: string[];
  stale_artifact_ids: string[];
  auto_rewritten_videos: boolean;
  generated_at: string;
}

export interface M66ObservabilitySnapshot {
  captured_at: string;
  counts: {
    total_submitted: number;
    queued: number;
    scheduled: number;
    dispatched: number;
    actually_running: number;
    waiting_for_resource: number;
    paused: number;
    completed: number;
    failed: number;
    partial: number;
    cancelled: number;
    active_workflows: number;
    active_nodes: number;
  };
  concurrency_limits: GlobalConcurrencyLimits;
  worker_utilization: Record<M66WorkerCategory, { active: number; limit: number }>;
  resource_allocation_by_job: Record<
    string,
    {
      active_allocations: number;
      estimated_cpu_units: number;
      estimated_ram_mb: number;
      measured_cpu_ms: number;
      measured_peak_ram_mb: number;
    }
  >;
  timing: {
    avg_queue_wait_ms: number;
    avg_execution_duration_ms: number;
    total_retries: number;
  };
  failure_categories: Record<string, number>;
  host: {
    cpu_cores: number;
    total_ram_mb: number;
    free_ram_mb: number;
    process_rss_mb: number;
    gpu_available: boolean;
    gpu_note: string;
  };
}
