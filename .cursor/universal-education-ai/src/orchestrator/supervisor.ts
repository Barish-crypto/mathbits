import type { TaskStatus } from "../types.js";
import { runQualityGates } from "../validation/quality-gates.js";
import { detectContradictions } from "../validation/agent-output-validator.js";
import type {
  OrchestratorArtifact,
  OrchestratorTask,
  SupervisorReport,
} from "./types.js";

export function supervise(opts: {
  tasks: OrchestratorTask[];
  artifacts: OrchestratorArtifact[];
  requireScience?: boolean;
}): SupervisorReport {
  const gates = runQualityGates({
    tasks: opts.tasks,
    artifacts: opts.artifacts,
    requireScience: opts.requireScience,
  });

  const corrections: string[] = [];
  const rejected: string[] = [];
  const notes: string[] = [];

  for (const g of gates) {
    if (!g.passed) {
      corrections.push(`Gate ${g.gate} failed: ${g.details.join("; ")}`);
    }
  }

  for (const t of opts.tasks) {
    if (t.status === "FAILED" || t.status === "NEEDS_REVIEW") {
      rejected.push(`${t.task_id}:${t.status}`);
      if (t.failure_reason) corrections.push(`Correct ${t.task_id}: ${t.failure_reason}`);
    }
  }

  const contradictions = detectContradictions(opts.artifacts);
  if (contradictions.length) {
    corrections.push(...contradictions.map((c) => `Resolve contradiction: ${c}`));
    notes.push("Scientific contradictions detected — do not approve");
  }

  const approved = gates.every((g) => g.passed) && corrections.length === 0;

  let status: TaskStatus = "COMPLETED";
  if (!approved) {
    if (opts.tasks.some((t) => t.status === "FAILED" || t.status === "BLOCKED")) status = "FAILED";
    else if (contradictions.length) status = "NEEDS_REVIEW";
    else status = "NEEDS_REVIEW";
  }

  return {
    approved,
    status,
    gates,
    corrections_requested: corrections,
    rejected_outputs: rejected,
    notes: approved
      ? ["Supervisor approved all quality gates"]
      : notes.length
        ? notes
        : ["Supervisor rejected — corrections required before delivery"],
  };
}

/** Request correction on a task without marking overall COMPLETED. */
export function requestCorrection(task: OrchestratorTask, reason: string): void {
  task.status = "NEEDS_REVIEW";
  task.failure_class = "supervisor_rejection";
  task.failure_reason = reason;
}
