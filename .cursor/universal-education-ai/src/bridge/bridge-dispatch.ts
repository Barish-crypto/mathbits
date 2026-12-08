import type { SkillsRegistryFile, SkillResult, TaskStatus } from "../types.js";
import type { DispatchResult, OrchestratorArtifact, OrchestratorTask } from "../orchestrator/types.js";
import type { DefaultExecutionBridge } from "./execution-bridge.js";
import { buildTaskEnvelope } from "./task-envelope.js";
import type { BridgeExecutionMode, IngestedTaskResult } from "./bridge-types.js";

function mapBridgeStatus(s: string): TaskStatus {
  switch (s) {
    case "COMPLETED":
      return "COMPLETED";
    case "PARTIAL":
      return "PARTIAL";
    case "FAILED":
    case "TIMED_OUT":
      return "FAILED";
    case "CANCELLED":
      return "CANCELLED";
    case "WAITING_HOST":
    case "SUBMITTED":
    case "QUEUED":
    case "RUNNING":
      return "NEEDS_REVIEW";
    default:
      return "NEEDS_REVIEW";
  }
}

/**
 * Dispatch one orchestrator task through the M2.1 Execution Bridge.
 */
export async function dispatchViaBridge(opts: {
  bridge: DefaultExecutionBridge;
  execution_id: string;
  task: OrchestratorTask;
  reg: SkillsRegistryFile;
  inputArtifacts: OrchestratorArtifact[];
  completedDependencyIds: string[];
}): Promise<DispatchResult> {
  const envelope = buildTaskEnvelope({
    execution_id: opts.execution_id,
    task: opts.task,
    reg: opts.reg,
    inputArtifacts: opts.inputArtifacts,
    completedDependencyIds: opts.completedDependencyIds,
  });

  const submitted = await opts.bridge.submitTask({ envelope });

  if (submitted.execution_mode === "manual_host" || submitted.waiting_for_host) {
    opts.task.status = "NEEDS_REVIEW";
    opts.task.execution_mode = "prepared_only";
    return {
      task_id: opts.task.task_id,
      status: "NEEDS_REVIEW",
      mode: "manual_host",
      real_host_execution: false,
      artifacts: [],
      bridge_host_run_id: submitted.host_run_id,
      error: submitted.host_action
        ? `Manual host action required: ${submitted.host_action.label}`
        : submitted.error || "Waiting for manual host",
      failure_class: "parallel_unavailable",
    };
  }

  if (submitted.status === "FAILED" || submitted.status === "TIMED_OUT") {
    opts.task.status = "FAILED";
    return {
      task_id: opts.task.task_id,
      status: "FAILED",
      mode: submitted.execution_mode,
      real_host_execution: false,
      artifacts: [],
      bridge_host_run_id: submitted.host_run_id,
      error: submitted.error || `Bridge submit status ${submitted.status}`,
      failure_class: submitted.status === "TIMED_OUT" ? "agent_timeout" : "agent_failure",
    };
  }

  let ingested: IngestedTaskResult;
  try {
    ingested = await opts.bridge.collectTaskResult(opts.task.task_id);
  } catch (e) {
    opts.task.status = "FAILED";
    return {
      task_id: opts.task.task_id,
      status: "FAILED",
      mode: submitted.execution_mode,
      real_host_execution: false,
      artifacts: [],
      bridge_host_run_id: submitted.host_run_id,
      error: (e as Error).message,
      failure_class: /timeout/i.test((e as Error).message) ? "agent_timeout" : "missing_output",
    };
  }

  const skill_result: SkillResult = {
    skill_id: opts.task.assigned_skill,
    status: mapBridgeStatus(ingested.status),
    output: ingested.outputs,
    evidence: ingested.evidence,
    validation_status:
      ingested.status === "COMPLETED"
        ? "PASSED"
        : ingested.status === "PARTIAL"
          ? "PARTIAL"
          : "FAILED",
    errors: ingested.errors,
    artifact_references: ingested.artifacts.map((a) => ({
      id: a.artifact_id,
      kind: a.artifact_type,
      produced_by_skill: a.source_skill,
      path: a.content_reference,
    })),
    unresolved_issues:
      ingested.execution_mode === "sequential"
        ? ["Sequential bridge ack — specialist output not produced"]
        : [],
  };

  const mode = ingested.execution_mode as BridgeExecutionMode;
  const real = ingested.execution_receipt?.real_host_execution === true;

  opts.task.status = mapBridgeStatus(ingested.status);
  opts.task.skill_result = skill_result;
  opts.task.agent_identity = ingested.agent_identifier;

  return {
    task_id: opts.task.task_id,
    status: mapBridgeStatus(ingested.status),
    mode: mode as DispatchResult["mode"],
    real_host_execution: real,
    skill_result,
    artifacts: ingested.artifacts,
    bridge_host_run_id: submitted.host_run_id,
    execution_receipt_id: ingested.execution_receipt?.receipt_id,
    error: ingested.errors[0],
  };
}
