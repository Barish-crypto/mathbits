import type { OrchestratorTask, RecoveryAction, FailureClass } from "./types.js";

export interface RecoveryConfig {
  maxRetries: number;
}

export function classifyFailure(opts: {
  error?: string;
  missingArtifacts?: string[];
  invalidOutput?: boolean;
  dependencyFailed?: boolean;
  parallelUnavailable?: boolean;
  skillMissing?: boolean;
  contradiction?: boolean;
  supervisorRejected?: boolean;
  timeout?: boolean;
}): FailureClass {
  if (opts.skillMissing) return "skill_missing";
  if (opts.timeout) return "agent_timeout";
  if (opts.dependencyFailed) return "dependency_failure";
  if (opts.parallelUnavailable) return "parallel_unavailable";
  if (opts.contradiction) return "contradiction";
  if (opts.supervisorRejected) return "supervisor_rejection";
  if (opts.missingArtifacts?.length) return "missing_artifact";
  if (opts.invalidOutput) return "invalid_output";
  if (opts.error) return "agent_failure";
  return "unknown";
}

function isRetrySafe(failureClass: FailureClass): boolean {
  return (
    failureClass === "agent_timeout" ||
    failureClass === "agent_failure" ||
    failureClass === "missing_output" ||
    failureClass === "invalid_output" ||
    failureClass === "parallel_unavailable"
  );
}

function shouldRecommendDebugger(failureClass: FailureClass): boolean {
  return (
    failureClass === "agent_failure" ||
    failureClass === "invalid_output" ||
    failureClass === "missing_artifact" ||
    failureClass === "missing_output" ||
    failureClass === "dependency_failure" ||
    failureClass === "supervisor_rejection" ||
    failureClass === "contradiction" ||
    failureClass === "agent_timeout"
  );
}

/**
 * Bounded recovery: never retry indefinitely; never mark failures COMPLETED.
 * Recommends Skill 16 (universal-debugger) when a real failure occurs.
 */
export function planRecovery(
  task: OrchestratorTask,
  failureClass: FailureClass,
  reason: string,
  config: RecoveryConfig
): RecoveryAction {
  const max = Math.max(0, config.maxRetries);
  const debuggerRec = shouldRecommendDebugger(failureClass)
    ? ({ recommended_debugger_skill: "universal-debugger" } as const)
    : {};

  if (failureClass === "dependency_failure") {
    return {
      task_id: task.task_id,
      action: "block_downstream",
      reason,
      retry_count: task.retries,
      max_retries: max,
      ...debuggerRec,
    };
  }

  if (failureClass === "skill_missing" || failureClass === "contradiction") {
    return {
      task_id: task.task_id,
      action: "request_review",
      reason,
      retry_count: task.retries,
      max_retries: max,
      ...debuggerRec,
    };
  }

  if (failureClass === "supervisor_rejection") {
    if (task.retries < max && isRetrySafe("invalid_output")) {
      return {
        task_id: task.task_id,
        action: "retry",
        reason: `Supervisor rejected; retry ${task.retries + 1}/${max}`,
        retry_count: task.retries,
        max_retries: max,
        ...debuggerRec,
      };
    }
    return {
      task_id: task.task_id,
      action: "escalate",
      reason: "Supervisor rejection after retries exhausted",
      retry_count: task.retries,
      max_retries: max,
      ...debuggerRec,
    };
  }

  if (failureClass === "parallel_unavailable") {
    return {
      task_id: task.task_id,
      action: "fallback_sequential",
      reason: reason || "Parallel host unavailable — sequential fallback",
      retry_count: task.retries,
      max_retries: max,
    };
  }

  if (isRetrySafe(failureClass) && task.retries < max) {
    return {
      task_id: task.task_id,
      action: "retry",
      reason: `${reason} (retry ${task.retries + 1}/${max})`,
      retry_count: task.retries,
      max_retries: max,
      ...debuggerRec,
    };
  }

  if (task.retries >= max) {
    return {
      task_id: task.task_id,
      action: "escalate",
      reason: `Retry exhausted (${task.retries}/${max}): ${reason}`,
      retry_count: task.retries,
      max_retries: max,
      ...debuggerRec,
    };
  }

  return {
    task_id: task.task_id,
    action: "request_review",
    reason,
    retry_count: task.retries,
    max_retries: max,
    ...debuggerRec,
  };
}

export function applyRecoveryAction(task: OrchestratorTask, action: RecoveryAction): void {
  switch (action.action) {
    case "retry":
      task.retries += 1;
      task.status = "RETRYING";
      task.failure_reason = action.reason;
      break;
    case "fallback_sequential":
      task.execution_mode = "sequential";
      task.status = "READY";
      task.failure_class = "parallel_unavailable";
      task.failure_reason = action.reason;
      break;
    case "request_review":
      task.status = "NEEDS_REVIEW";
      task.failure_reason = action.reason;
      break;
    case "escalate":
      task.status = "FAILED";
      task.failure_reason = action.reason;
      break;
    case "block_downstream":
      task.status = "BLOCKED";
      task.failure_reason = action.reason;
      break;
    case "cancel":
      task.status = "CANCELLED";
      task.failure_reason = action.reason;
      break;
  }
}
