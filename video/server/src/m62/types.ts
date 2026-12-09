/**
 * M6.2 — Universal Workflow Engine Domain Model (Phase B).
 *
 * Strongly typed contracts for versioned workflow definitions, DAG nodes & edges,
 * safe typed condition expressions, categorized error/retry/failure policies,
 * subworkflows, persistent checkpoints, observability events, and diagnostics.
 *
 * IMPORTANT: Job lifecycle and job persistence remain exclusively owned by M6.1
 * (`M6JobControlPlane`). M6.2 binds to `job_id` without duplicating job models.
 */

export type CapabilityStatus =
  | "IMPLEMENTED"
  | "PARTIAL"
  | "EXPERIMENTAL"
  | "UNSUPPORTED"
  | "NOT_VERIFIED"
  | "BLOCKED";

export type WorkflowNodeType =
  | "TASK"
  | "CONDITION"
  | "PARALLEL"
  | "JOIN"
  | "VALIDATION"
  | "APPROVAL"
  | "CHECKPOINT"
  | "SUBWORKFLOW";

export type WorkflowExecutionMode =
  | "LOCAL"
  | "HOST_AGENT"
  | "EXTERNAL_FREE_SERVICE"
  | "MANUAL_APPROVAL"
  | "SEQUENTIAL_FALLBACK";

export type WorkflowStatus =
  | "CREATED"
  | "VALIDATING"
  | "READY"
  | "RUNNING"
  | "WAITING"
  | "PAUSED"
  | "CANCELLING"
  | "CANCELLED"
  | "COMPLETED"
  | "FAILED"
  | "BLOCKED"
  | "PARTIAL";

export type WorkflowNodeStatus =
  | "PENDING"
  | "READY"
  | "RUNNING"
  | "WAITING"
  | "SUCCEEDED"
  | "FAILED"
  | "SKIPPED"
  | "RETRYING"
  | "CANCELLED"
  | "BLOCKED";

export type ErrorCategory =
  | "TRANSIENT"
  | "RESOURCE"
  | "VALIDATION"
  | "SCIENTIFIC"
  | "SECURITY"
  | "PERMANENT"
  | "CANCELLED"
  | "UNKNOWN";

export type BackoffStrategy = "FIXED" | "LINEAR" | "EXPONENTIAL";

export type FailurePolicy =
  | "FAIL_FAST"
  | "CONTINUE_INDEPENDENT_BRANCHES"
  | "SKIP_OPTIONAL_NODE"
  | "REQUIRE_APPROVAL"
  | "MARK_PARTIAL";

export type DependencyType = "DATA" | "CONTROL" | "OPTIONAL" | "CONDITIONAL";

// ── Phase F: Safe Typed Condition Expressions (NO arbitrary JS eval) ────────

export type ConditionExpression =
  | { op: "EQUALS"; path: string; value: unknown }
  | { op: "NOT_EQUALS"; path: string; value: unknown }
  | { op: "GREATER_THAN"; path: string; value: number }
  | { op: "LESS_THAN"; path: string; value: number }
  | { op: "IN"; path: string; values: unknown[] }
  | { op: "EXISTS"; path: string }
  | { op: "AND"; conditions: ConditionExpression[] }
  | { op: "OR"; conditions: ConditionExpression[] }
  | { op: "NOT"; condition: ConditionExpression };

// ── Phase B: Contracts, Policies & Definition ───────────────────────────────

export interface ContractSchema {
  contract_type: string;
  required_fields: string[];
  optional_fields?: string[];
  description?: string;
}

export interface NodeRetryPolicy {
  max_attempts: number;
  initial_delay_ms: number;
  maximum_delay_ms: number;
  backoff_strategy: BackoffStrategy;
  retryable_error_categories: ErrorCategory[];
}

export interface NodeResourceRequirements {
  cpu_units: number;
  ram_mb: number;
  requires_render_slot?: boolean;
  gpu_required?: boolean;
}

export interface NodeValidationPolicy {
  required_output_fields: string[];
  require_artifacts?: boolean;
  scientific_hard_gate?: boolean;
}

export interface SubworkflowSpec {
  subworkflow_id: string;
  subworkflow_version: string;
  input_mapping: Record<string, string>;
  output_mapping: Record<string, string>;
}

export interface WorkflowNode {
  id: string;
  name: string;
  type: WorkflowNodeType;
  description: string;
  handler_key?: string;
  input_contract: ContractSchema;
  output_contract: ContractSchema;
  dependencies: string[];
  execution_mode: WorkflowExecutionMode;
  timeout_ms: number;
  retry_policy: NodeRetryPolicy;
  condition?: ConditionExpression;
  resource_requirements: NodeResourceRequirements;
  failure_policy: FailurePolicy;
  validation_policy: NodeValidationPolicy;
  optional?: boolean;
  subworkflow?: SubworkflowSpec;
}

export interface WorkflowEdge {
  id?: string;
  from: string;
  to: string;
  dependency_type: DependencyType;
  condition?: ConditionExpression;
}

export interface WorkflowExecutionPolicy {
  max_concurrency: number;
  allow_parallel: boolean;
  fallback_to_sequential: boolean;
  max_subworkflow_depth: number;
  fail_fast_on_scientific_error: boolean;
}

export interface WorkflowTimeoutPolicy {
  workflow_timeout_ms: number;
  default_node_timeout_ms: number;
}

export interface WorkflowDefinition {
  id: string;
  name: string;
  description: string;
  version: string;
  nodes: WorkflowNode[];
  edges: WorkflowEdge[];
  input_schema: ContractSchema;
  output_schema: ContractSchema;
  execution_policy: WorkflowExecutionPolicy;
  resource_requirements: NodeResourceRequirements;
  timeout_policy: WorkflowTimeoutPolicy;
  retry_policy: NodeRetryPolicy;
  validation_rules: string[];
  created_at: string;
  updated_at: string;
}

// ── Phase C: Structured DAG Validation Diagnostics ──────────────────────────

export interface WorkflowValidationDiagnostic {
  severity: "ERROR" | "WARNING";
  error_code: string;
  node_id: string | null;
  edge_ref: string | null;
  explanation: string;
  suggested_correction: string;
}

export interface WorkflowValidationResult {
  valid: boolean;
  workflow_id: string;
  workflow_version: string;
  diagnostics: WorkflowValidationDiagnostic[];
  topological_order: string[];
  parallel_waves: string[][];
  terminal_nodes: string[];
  entry_nodes: string[];
}

// ── Phase D, G, I, L: Persistent Execution State, Attempts & Checkpoints ────

export interface NodeAttemptRecord {
  attempt_number: number;
  started_at: string;
  ended_at: string;
  duration_ms: number;
  status: "SUCCEEDED" | "FAILED" | "CANCELLED";
  error_category: ErrorCategory | null;
  error_message: string | null;
  retry_decision: "NONE" | "SCHEDULED_RETRY" | "MAX_ATTEMPTS_EXCEEDED" | "NON_RETRYABLE_CATEGORY";
  artifact_ids: string[];
}

export interface NodeExecutionState {
  node_id: string;
  node_type: WorkflowNodeType;
  execution_mode_used: WorkflowExecutionMode;
  status: WorkflowNodeStatus;
  attempts: NodeAttemptRecord[];
  current_attempt: number;
  started_at: string | null;
  ended_at: string | null;
  duration_ms: number;
  input_artifact_ids: string[];
  output_artifact_ids: string[];
  output_summary: Record<string, unknown> | null;
  error_category: ErrorCategory | null;
  error_message: string | null;
  child_execution_id: string | null;
  skipped_reason: string | null;
}

export interface WorkflowCheckpointRecord {
  checkpoint_id: string;
  workflow_id: string;
  workflow_version: string;
  execution_id: string;
  job_id: string;
  node_id: string;
  node_status: WorkflowNodeStatus;
  input_artifact_refs: string[];
  output_artifact_refs: string[];
  config_hash: string;
  attempt_number: number;
  completed_at: string;
}

export interface WorkflowEventRecord {
  event_id: string;
  timestamp: string;
  execution_id: string;
  job_id: string;
  workflow_id: string;
  workflow_version: string;
  node_id: string | null;
  event_type:
    | "WORKFLOW_CREATED"
    | "WORKFLOW_VALIDATED"
    | "WORKFLOW_STARTED"
    | "WORKFLOW_PAUSED"
    | "WORKFLOW_RESUMED"
    | "WORKFLOW_CANCELLING"
    | "WORKFLOW_CANCELLED"
    | "WORKFLOW_COMPLETED"
    | "WORKFLOW_FAILED"
    | "WORKFLOW_BLOCKED"
    | "WORKFLOW_PARTIAL"
    | "WORKFLOW_WAITING"
    | "NODE_READY"
    | "NODE_STARTED"
    | "NODE_SUCCEEDED"
    | "NODE_FAILED"
    | "NODE_RETRYING"
    | "NODE_SKIPPED"
    | "NODE_BLOCKED"
    | "NODE_CANCELLED"
    | "NODE_WAITING"
    | "LATE_RESULT_IGNORED"
    | "CHECKPOINT_SAVED"
    | "SUBWORKFLOW_STARTED"
    | "SUBWORKFLOW_FINISHED"
    | "SEQUENTIAL_FALLBACK_ACTIVATED";
  detail: string;
  error_category?: ErrorCategory | null;
  metadata?: Record<string, unknown>;
}

export interface WorkflowExecutionRecord {
  version: "m6.2";
  execution_id: string;
  job_id: string;
  owner_id: string;
  workflow_id: string;
  workflow_version: string;
  config_hash: string;
  parent_execution_id: string | null;
  depth: number;
  status: WorkflowStatus;
  effective_execution_mode: "PARALLEL_BOUNDED" | "SEQUENTIAL_FALLBACK";
  max_concurrency: number;
  inputs: Record<string, unknown>;
  context_outputs: Record<string, Record<string, unknown>>;
  node_states: Record<string, NodeExecutionState>;
  topological_order: string[];
  parallel_waves: string[][];
  artifact_ids: string[];
  created_at: string;
  updated_at: string;
  started_at: string | null;
  ended_at: string | null;
  duration_ms: number;
  error_category: ErrorCategory | null;
  error_message: string | null;
  cancel_requested: boolean;
  pause_requested: boolean;
}

// ── Phase K: Versioned Workflow Templates ───────────────────────────────────

export interface WorkflowTemplateDescriptor {
  template_id: string;
  name: string;
  category: string;
  domain_id: string | null;
  capability_status: CapabilityStatus;
  workflow_version: string;
  required_inputs: string[];
  required_nodes: string[];
  optional_nodes: string[];
  domain_dependencies: string[];
  known_limitations: string[];
  definition: WorkflowDefinition;
}

// ── Error wrapper with explicit category ────────────────────────────────────

export class WorkflowExecutionError extends Error {
  public readonly category: ErrorCategory;
  public readonly artifactIds: string[];

  constructor(message: string, category: ErrorCategory = "UNKNOWN", artifactIds: string[] = []) {
    super(message);
    this.name = "WorkflowExecutionError";
    this.category = category;
    this.artifactIds = artifactIds;
  }
}
