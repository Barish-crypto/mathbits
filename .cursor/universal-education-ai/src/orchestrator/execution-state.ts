import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import type { EducationDomain, ExecutionMode, RoutePlan, RouteRequest, TaskStatus } from "../types.js";
import type {
  ExecutionState,
  FailureClass,
  HostCapabilities,
  OrchestratorArtifact,
  RecoveryAction,
  SupervisorReport,
  TaskGraph,
} from "./types.js";

export function createExecutionId(): string {
  return `exec-${Date.now()}-${crypto.randomBytes(3).toString("hex")}`;
}

export function createExecutionState(opts: {
  request: RouteRequest;
  plan: RoutePlan | null;
  graph: TaskGraph;
  host: HostCapabilities;
  mode: ExecutionMode | "prepared_only";
}): ExecutionState {
  const now = new Date().toISOString();
  return {
    execution_id: createExecutionId(),
    created_at: now,
    updated_at: now,
    objective: opts.request.objective,
    domain: (opts.plan?.domain || opts.graph.domain || "unknown") as EducationDomain,
    route_plan: opts.plan,
    route_request: opts.request,
    task_graph: opts.graph,
    status: opts.graph.clarification_needed ? "NEEDS_REVIEW" : "READY",
    execution_mode: opts.mode,
    host: opts.host,
    artifacts: [],
    waves: [],
    recovery_log: [],
    failures: [],
    real_vs_mock: {
      real_host_dispatches: 0,
      mock_dispatches: 0,
      prepared_only: 0,
      sequential_local: 0,
    },
  };
}

export function touch(state: ExecutionState): void {
  state.updated_at = new Date().toISOString();
}

export function recordFailure(
  state: ExecutionState,
  task_id: string,
  failureClass: FailureClass,
  reason: string
): void {
  state.failures.push({
    task_id,
    class: failureClass,
    reason,
    at: new Date().toISOString(),
  });
  touch(state);
}

export function recordRecovery(state: ExecutionState, action: RecoveryAction): void {
  state.recovery_log.push(action);
  touch(state);
}

export function setSupervisor(state: ExecutionState, report: SupervisorReport): void {
  state.supervisor = report;
  state.status = report.approved ? "COMPLETED" : report.status;
  touch(state);
}

export function syncArtifacts(state: ExecutionState, artifacts: OrchestratorArtifact[]): void {
  state.artifacts = artifacts.slice();
  touch(state);
}

/** File-based persistence — no new database. */
export function persistExecutionState(state: ExecutionState, dir: string): string {
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, `${state.execution_id}.json`);
  fs.writeFileSync(file, JSON.stringify(state, null, 2), "utf8");
  return file;
}

export function loadExecutionState(filePath: string): ExecutionState {
  const raw = fs.readFileSync(filePath, "utf8");
  return JSON.parse(raw) as ExecutionState;
}

export function bumpDispatchCounter(
  state: ExecutionState,
  kind: "real" | "mock" | "prepared" | "sequential"
): void {
  if (kind === "real") state.real_vs_mock.real_host_dispatches += 1;
  else if (kind === "mock") state.real_vs_mock.mock_dispatches += 1;
  else if (kind === "prepared") state.real_vs_mock.prepared_only += 1;
  else state.real_vs_mock.sequential_local += 1;
  touch(state);
}

export function deriveOverallStatus(tasks: { status: TaskStatus }[]): TaskStatus {
  if (tasks.length === 0) return "NEEDS_REVIEW";
  if (tasks.every((t) => t.status === "COMPLETED")) return "COMPLETED";
  if (tasks.some((t) => t.status === "RUNNING" || t.status === "DISPATCHED" || t.status === "RETRYING")) {
    return "RUNNING";
  }
  if (tasks.some((t) => t.status === "FAILED")) return "FAILED";
  if (tasks.some((t) => t.status === "BLOCKED")) return "BLOCKED";
  if (tasks.some((t) => t.status === "NEEDS_REVIEW")) return "NEEDS_REVIEW";
  if (tasks.some((t) => t.status === "CANCELLED") && tasks.every((t) => t.status === "CANCELLED" || t.status === "COMPLETED")) {
    return "PARTIAL";
  }
  return "READY";
}
