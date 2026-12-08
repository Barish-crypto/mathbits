import type { HostStateTransition, HostTaskRecord, HostTaskState } from "./host-types.js";

const ALLOWED: Record<HostTaskState, HostTaskState[]> = {
  CREATED: ["READY", "BLOCKED", "CANCELLED"],
  READY: ["SUBMITTED", "BLOCKED", "CANCELLED"],
  SUBMITTED: ["RUNNING", "FAILED", "CANCELLED", "NEEDS_REVIEW"],
  RUNNING: ["COMPLETED", "PARTIAL", "FAILED", "CANCELLED", "NEEDS_REVIEW"],
  COMPLETED: [],
  PARTIAL: ["NEEDS_REVIEW", "FAILED"],
  FAILED: ["READY"], // retry → READY
  CANCELLED: [],
  NEEDS_REVIEW: ["READY", "FAILED", "CANCELLED"],
  BLOCKED: ["READY", "CANCELLED"],
};

export class LifecycleError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "LifecycleError";
  }
}

/**
 * Record a state transition with evidence.
 * Forbidden: SUBMITTED→COMPLETED without RUNNING evidence.
 * Forbidden: infer RUNNING without host evidence string.
 */
export function transitionHostTask(
  record: HostTaskRecord,
  to: HostTaskState,
  evidence: string
): HostStateTransition {
  if (!evidence.trim()) {
    throw new LifecycleError(`Transition to ${to} requires non-empty evidence`);
  }
  const from = record.state;
  const allowed = ALLOWED[from] || [];
  if (!allowed.includes(to)) {
    throw new LifecycleError(`Illegal transition ${from} → ${to}`);
  }

  // Hard rules from M2.2
  if (to === "RUNNING" && !/host|task|agent|started|running/i.test(evidence)) {
    throw new LifecycleError(
      "Cannot mark RUNNING without host/agent start evidence"
    );
  }
  if (to === "COMPLETED" && from === "SUBMITTED") {
    throw new LifecycleError(
      "Cannot infer COMPLETED from SUBMITTED — must pass RUNNING with host result"
    );
  }
  if (to === "COMPLETED" && !/result|ingest|validated|completed|artifact/i.test(evidence)) {
    throw new LifecycleError(
      "COMPLETED requires result/validation evidence — ack alone is insufficient"
    );
  }

  const tr: HostStateTransition = {
    from,
    to,
    at: new Date().toISOString(),
    evidence,
  };
  record.state = to;
  record.transitions.push(tr);
  if (to === "SUBMITTED") record.submitted_at = tr.at;
  if (to === "RUNNING") record.running_at = tr.at;
  if (to === "COMPLETED" || to === "PARTIAL" || to === "FAILED" || to === "CANCELLED") {
    record.completed_at = tr.at;
  }
  return tr;
}

export function assertNotInferredComplete(record: HostTaskRecord): void {
  if (record.state !== "COMPLETED") return;
  const hadRunning = record.transitions.some((t) => t.to === "RUNNING");
  if (!hadRunning) {
    throw new LifecycleError("COMPLETED without prior RUNNING transition");
  }
  if (!record.result) {
    throw new LifecycleError("COMPLETED without ingested result");
  }
}
