/**
 * M2.1 Real Execution Bridge — typed contracts.
 * Unknown capabilities stay unknown; never default to true.
 */

import type { TaskStatus, ValidationStatus } from "../types.js";
import type { AgentRole, ArtifactType, FailureClass, OrchestratorArtifact } from "../orchestrator/types.js";

export const ENVELOPE_VERSION = "1.0.0" as const;

export const BRIDGE_EXECUTION_MODES = [
  "real_native",
  "real_injected",
  "host_mediated",
  "manual_host",
  "prepared_only",
  "sequential",
  "mock",
] as const;
export type BridgeExecutionMode = (typeof BRIDGE_EXECUTION_MODES)[number];

export const CAPABILITY_STATES = [
  "VERIFIED_NATIVE",
  "VERIFIED_SUPPORTED_INTEGRATION",
  "MANUAL_HOST_ACTION",
  "UNSUPPORTED",
  "UNKNOWN",
] as const;
export type CapabilityState = (typeof CAPABILITY_STATES)[number];

export const CONCURRENCY_STATES = [
  "NOT_SUPPORTED",
  "UNKNOWN",
  "VERIFIED",
  "ACTIVE",
  "SATURATED",
] as const;
export type ConcurrencyState = (typeof CONCURRENCY_STATES)[number];

export const BRIDGE_TASK_STATUSES = [
  "QUEUED",
  "SUBMITTED",
  "RUNNING",
  "COMPLETED",
  "PARTIAL",
  "FAILED",
  "CANCELLED",
  "TIMED_OUT",
  "WAITING_HOST",
  "UNKNOWN",
] as const;
export type BridgeTaskStatus = (typeof BRIDGE_TASK_STATUSES)[number];

export type TriState = true | false | "unknown";

export interface BridgeHostCapabilities {
  hostIdentifier: string;
  integrationVersion: string;
  canLaunchTask: TriState;
  canReceiveResult: TriState;
  canCollectArtifacts: TriState;
  canCancelTask: TriState;
  supportsParallelExecution: TriState;
  maxConcurrency: number | null | "unknown";
  supportsStreaming: TriState;
  capabilityClassification: Record<string, CapabilityState>;
  notes: string[];
}

export interface TimeoutPolicy {
  submission_ms: number;
  execution_ms: number;
  result_collection_ms: number;
}

export interface ExecutionPolicy {
  mode_preference: BridgeExecutionMode[];
  allow_sequential_fallback: boolean;
  max_retries: number;
  idempotency_key: string;
  require_receipt_for_real: boolean;
}

export interface TaskEnvelope {
  envelope_version: typeof ENVELOPE_VERSION | string;
  execution_id: string;
  task_id: string;
  parent_task_id: string | null;
  objective: string;
  skill_id: string;
  skill_version_hash: string;
  skill_instructions: string;
  reference_instructions?: string;
  role: AgentRole;
  inputs: Array<{
    artifact_id: string;
    artifact_type: ArtifactType | string;
    content_reference: string;
    validation_status: ValidationStatus;
  }>;
  expected_outputs: string[];
  dependencies: string[];
  acceptance_criteria: string[];
  timeout_policy: TimeoutPolicy;
  execution_policy: ExecutionPolicy;
  created_at: string;
  /** Redacted — never include secrets */
  restrictions: string[];
}

export interface ExecutionReceipt {
  receipt_id: string;
  execution_id: string;
  task_id: string;
  host_identifier: string;
  host_run_id: string;
  execution_mode: BridgeExecutionMode;
  confirmed_at: string;
  /** Host-provided token; package must not forge for real_* modes */
  host_confirmation: string;
  real_host_execution: boolean;
  notes?: string[];
}

export interface IngestedTaskResult {
  execution_id: string;
  task_id: string;
  agent_identifier: string;
  execution_mode: BridgeExecutionMode;
  status: BridgeTaskStatus;
  started_at: string;
  completed_at: string;
  summary: string;
  outputs: Record<string, unknown> | null;
  artifacts: OrchestratorArtifact[];
  evidence: string[];
  errors: string[];
  execution_receipt: ExecutionReceipt | null;
  skill_id_reported?: string;
}

export interface SubmitTaskRequest {
  envelope: TaskEnvelope;
}

export interface SubmitTaskResponse {
  task_id: string;
  execution_id: string;
  host_run_id: string | null;
  status: BridgeTaskStatus;
  execution_mode: BridgeExecutionMode;
  submitted_at: string;
  waiting_for_host?: boolean;
  host_action?: ManualHostAction;
  error?: string;
}

export interface ManualHostAction {
  action: "LAUNCH_CURSOR_TASK" | "INJECT_RESULT" | "CANCEL_IF_SUPPORTED";
  label: string;
  envelope_path?: string;
  result_path?: string;
  instructions: string[];
  autonomous: false;
}

export interface BridgeTaskRecord {
  envelope: TaskEnvelope;
  host_run_id: string | null;
  status: BridgeTaskStatus;
  execution_mode: BridgeExecutionMode;
  queued_at: string;
  submitted_at?: string;
  started_at?: string;
  completed_at?: string;
  retries: number;
  result?: IngestedTaskResult;
  receipt?: ExecutionReceipt;
  errors: string[];
  failure_class?: FailureClass;
  cancel_requested: boolean;
}

export interface ObservabilityRecord {
  execution_id: string;
  task_id: string;
  host: string;
  agent: string;
  skill: string;
  execution_mode: BridgeExecutionMode;
  queued_at: string;
  submitted_at?: string;
  started_at?: string;
  completed_at?: string;
  queue_duration_ms?: number;
  execution_duration_ms?: number;
  retries: number;
  result_status: BridgeTaskStatus | TaskStatus;
  artifact_count: number;
  error_classification?: FailureClass | string;
  real_vs_mock: "real_native" | "real_injected" | "manual" | "prepared" | "sequential" | "mock" | "failed";
}

export interface HostExecutor {
  capabilities(): BridgeHostCapabilities | Promise<BridgeHostCapabilities>;
  submit(envelope: TaskEnvelope): Promise<{ host_run_id: string; started_at?: string }>;
  status(host_run_id: string): Promise<BridgeTaskStatus>;
  collect(host_run_id: string): Promise<IngestedTaskResult>;
  cancel?(host_run_id: string): Promise<{ ok: boolean; reason?: string }>;
}

export interface ExecutionBridge {
  getCapabilities(): BridgeHostCapabilities;
  submitTask(req: SubmitTaskRequest): Promise<SubmitTaskResponse>;
  getTaskStatus(task_id: string): BridgeTaskStatus;
  collectTaskResult(task_id: string): Promise<IngestedTaskResult>;
  cancelTask(task_id: string): Promise<{ ok: boolean; reason?: string; cancellation_supported: boolean }>;
  dispose(): void;
}
