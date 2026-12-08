/**
 * M2.2 Host-Native Multi-Agent protocol types.
 * Host = Cursor chat Agent (Task tool). Node does not launch Tasks.
 */

import type {
  BridgeExecutionMode,
  IngestedTaskResult,
  TaskEnvelope,
} from "../bridge/bridge-types.js";
import type { SupervisorReport } from "../orchestrator/types.js";

export const HOST_TASK_STATES = [
  "CREATED",
  "READY",
  "SUBMITTED",
  "RUNNING",
  "COMPLETED",
  "PARTIAL",
  "FAILED",
  "CANCELLED",
  "NEEDS_REVIEW",
  "BLOCKED",
] as const;
export type HostTaskState = (typeof HOST_TASK_STATES)[number];

export interface HostStateTransition {
  from: HostTaskState;
  to: HostTaskState;
  at: string;
  evidence: string;
}

export interface HostAgentBrief {
  execution_id: string;
  task_id: string;
  skill_id: string;
  skill_version_hash: string;
  role: string;
  objective: string;
  skill_instructions: string;
  reference_instructions?: string;
  inputs: TaskEnvelope["inputs"];
  dependencies: string[];
  expected_outputs: string[];
  acceptance_criteria: string[];
  timeout_policy: TaskEnvelope["timeout_policy"];
  restrictions: string[];
  /** Prompt text ready for Cursor Task tool */
  cursor_task_prompt: string;
  cursor_task_description: string;
}

export interface HostTaskRecord {
  task_id: string;
  execution_id: string;
  skill_id: string;
  state: HostTaskState;
  transitions: HostStateTransition[];
  envelope: TaskEnvelope;
  brief: HostAgentBrief;
  host_run_id: string | null;
  agent_identifier: string | null;
  submitted_at: string | null;
  running_at: string | null;
  completed_at: string | null;
  result: IngestedTaskResult | null;
  errors: string[];
}

export interface HostWave {
  wave_index: number;
  task_ids: string[];
  parallel_eligible: boolean;
}

export interface HostMultiAgentPlan {
  session_id: string;
  objective: string;
  execution_id: string;
  tasks: HostTaskRecord[];
  waves: HostWave[];
  notes: string[];
}

export interface HostSessionEvidence {
  session_id: string;
  host_identifier: string;
  conversation_id?: string;
  tasks_submitted: number;
  agents_started: number;
  completed: number;
  failed: number;
  needs_review: number;
  mock_executions: number;
  manual_executions: number;
  host_mediated_executions: number;
  parallel_verified: boolean;
  parallel_evidence: string[];
  skill_instructions_loaded: boolean;
  supervisor?: SupervisorReport;
  blocked_reason?: string;
}

export type HostDispatchMode =
  | "host_mediated"
  | "sequential_fallback"
  | "manual_approval"
  | "mock";

export interface HostCapabilitySnapshot {
  task_tool_available_in_chat: boolean;
  node_can_launch_task: false;
  parallel_tasks_in_chat: boolean | "unknown";
  mode: HostDispatchMode;
  notes: string[];
}
