/**
 * M2 orchestrator types — extends M1 without replacing it.
 */

import type {
  EducationDomain,
  ExecutionMode,
  RoutePlan,
  RouteRequest,
  SkillResult,
  TaskStatus,
  ValidationStatus,
} from "../types.js";

export const AGENT_ROLES = [
  "research",
  "design",
  "simulation",
  "production",
  "orchestrator",
  "supervisor",
  "qa",
] as const;
export type AgentRole = (typeof AGENT_ROLES)[number];

export const ARTIFACT_TYPES = [
  "research_report",
  "scientific_evidence",
  "mathematical_model",
  "simulation_spec",
  "script",
  "storyboard",
  "animation_spec",
  "scene_3d_spec",
  "audio_spec",
  "video",
  "interactive_module",
  "qa_report",
  "skill_ack",
  "prepared_prompt",
  "other",
] as const;
export type ArtifactType = (typeof ARTIFACT_TYPES)[number];

export type FailureClass =
  | "agent_timeout"
  | "agent_failure"
  | "missing_output"
  | "invalid_output"
  | "missing_artifact"
  | "contradiction"
  | "dependency_failure"
  | "parallel_unavailable"
  | "skill_missing"
  | "supervisor_rejection"
  | "unknown";

export interface LoadedSkill {
  skill_id: string;
  name: string;
  folder: string;
  skill_md_path: string;
  skill_md_content: string;
  reference_md_path?: string;
  reference_md_content?: string;
  content_bytes: number;
  loaded_at: string;
  version_hint: string;
  ok: boolean;
  error?: string;
}

/** Full instructions bundle every agent must receive */
export interface AgentTaskBrief {
  objective: string;
  skill_instructions: string;
  reference_instructions?: string;
  input_artifacts: OrchestratorArtifact[];
  output_schema: Record<string, unknown>;
  quality_requirements: string[];
  restrictions: string[];
  completion_criteria: string[];
  expected_response_format: string;
}

export interface OrchestratorTask {
  task_id: string;
  parent_task_id: string | null;
  objective: string;
  assigned_skill: string;
  assigned_agent_role: AgentRole;
  input_artifacts: string[];
  expected_outputs: string[];
  dependencies: string[];
  priority: number;
  estimated_complexity: "low" | "medium" | "high";
  acceptance_criteria: string[];
  status: TaskStatus;
  loaded_skill?: LoadedSkill;
  brief?: AgentTaskBrief;
  retries: number;
  failure_reason?: string;
  failure_class?: FailureClass;
  agent_identity?: string;
  execution_mode?: ExecutionMode | "prepared_only";
  started_at?: string;
  finished_at?: string;
  skill_result?: SkillResult;
}

export interface OrchestratorArtifact {
  artifact_id: string;
  task_id: string;
  artifact_type: ArtifactType;
  filename_or_reference: string;
  description: string;
  content_reference: string;
  /** Inline small content; large files stay as path references only */
  content?: string | Record<string, unknown>;
  created_at: string;
  validation_status: ValidationStatus;
  source_agent: string;
  source_skill: string;
  dependencies: string[];
  version: number;
  stale?: boolean;
  conflict_with?: string[];
}

export interface TaskGraph {
  root_objective: string;
  domain: EducationDomain;
  tasks: OrchestratorTask[];
  edges: Array<{ from: string; to: string }>;
  clarification_needed: boolean;
  clarification_questions: string[];
}

export interface HostCapabilities {
  multi_task_available: boolean;
  concurrency_limit: number | null;
  tool_permissions: string[];
  cursor_task_api_in_node: boolean;
  notes: string[];
}

export interface DispatchResult {
  task_id: string;
  status: TaskStatus;
  mode:
    | "sequential"
    | "cursor_task"
    | "prepared_only"
    | "mock"
    | "real_injected"
    | "real_native"
    | "host_mediated"
    | "manual_host";
  real_host_execution: boolean;
  skill_result?: SkillResult;
  artifacts: OrchestratorArtifact[];
  prepared_payload?: CursorTaskPayload;
  error?: string;
  failure_class?: FailureClass;
  bridge_host_run_id?: string | null;
  execution_receipt_id?: string;
}

export interface CursorTaskPayload {
  description: string;
  prompt: string;
  skill_id: string;
  skill_name: string;
  skill_md_attached: boolean;
  skill_content_bytes: number;
  input_artifact_ids: string[];
  expected_response_format: string;
  model?: string;
  subagent_type?: string;
}

export type HostDispatchFn = (payload: CursorTaskPayload, task: OrchestratorTask) => Promise<DispatchResult>;

export interface QualityGateResult {
  gate: string;
  passed: boolean;
  details: string[];
  evidence_required?: boolean;
  evidence_present?: boolean;
}

export interface SupervisorReport {
  approved: boolean;
  status: TaskStatus;
  gates: QualityGateResult[];
  corrections_requested: string[];
  rejected_outputs: string[];
  notes: string[];
}

export interface RecoveryAction {
  task_id: string;
  action: "retry" | "fallback_sequential" | "request_review" | "escalate" | "block_downstream" | "cancel";
  reason: string;
  retry_count: number;
  max_retries: number;
  /** Skill 16 (universal-debugger) recommended for cross-component root-cause diagnosis on real failures. */
  recommended_debugger_skill?: "universal-debugger";
}

export interface ExecutionState {
  execution_id: string;
  created_at: string;
  updated_at: string;
  objective: string;
  domain: EducationDomain;
  route_plan: RoutePlan | null;
  route_request: RouteRequest;
  task_graph: TaskGraph;
  status: TaskStatus;
  execution_mode: ExecutionMode | "prepared_only";
  host: HostCapabilities;
  artifacts: OrchestratorArtifact[];
  waves: string[][];
  recovery_log: RecoveryAction[];
  supervisor?: SupervisorReport;
  failures: Array<{ task_id: string; class: FailureClass; reason: string; at: string }>;
  real_vs_mock: {
    real_host_dispatches: number;
    mock_dispatches: number;
    prepared_only: number;
    sequential_local: number;
  };
}

export interface OrchestratorReport {
  execution_id: string;
  status: TaskStatus;
  objective: string;
  selected_skills: string[];
  tasks: OrchestratorTask[];
  artifacts: OrchestratorArtifact[];
  supervisor?: SupervisorReport;
  recovery_log: RecoveryAction[];
  host: HostCapabilities;
  real_vs_mock: ExecutionState["real_vs_mock"];
  clarification_questions: string[];
  next_action: string;
  limitations: string[];
}

export interface OrchestratorOptions {
  maxRetries?: number;
  preferParallel?: boolean;
  /** Injected only when host truly supports Cursor Task from this process */
  hostDispatch?: HostDispatchFn;
  /** Unit-test mock — must set real_host_execution:false */
  mockDispatch?: HostDispatchFn;
  /** Local sequential runner (honest local stub / injected handler) */
  sequentialRunner?: HostDispatchFn;
  persistDir?: string;
  forceSequential?: boolean;
  /**
   * M2.1 Execution Bridge — preferred when set.
   * real_host_execution only via bridge receipts (real_injected / real_native).
   */
  executionBridge?: import("../bridge/execution-bridge.js").DefaultExecutionBridge;
}
