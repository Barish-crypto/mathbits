import type { RouteRequest, SkillsRegistryFile } from "../types.js";
import { loadRegistry } from "../registry.js";
import { routeObjective } from "../router.js";
import { detectHostCapabilities } from "../adapters/host-adapter.js";
import { ArtifactManager } from "./artifact-manager.js";
import { runDependencyWaves } from "./agent-dispatcher.js";
import { detectTaskCycles, decomposeTasks } from "./task-decomposer.js";
import {
  createExecutionState,
  deriveOverallStatus,
  persistExecutionState,
  setSupervisor,
  syncArtifacts,
  touch,
} from "./execution-state.js";
import { supervise } from "./supervisor.js";
import type {
  ExecutionState,
  OrchestratorOptions,
  OrchestratorReport,
} from "./types.js";

function scienceRequired(objective: string, domain: string): boolean {
  const o = `${objective} ${domain}`.toLowerCase();
  return /physics|black.?hole|gravity|neural|gradient|science|research|algorithm|math|simulation/.test(
    o
  );
}

/**
 * M2 Live Orchestrator Integration
 * understand → M1 route → task graph → load skills → dispatch → artifacts → validate → recover → gates → report
 */
export async function runOrchestrator(
  request: RouteRequest,
  options: OrchestratorOptions = {},
  reg?: SkillsRegistryFile
): Promise<{ state: ExecutionState; report: OrchestratorReport }> {
  const registry = reg || loadRegistry();
  const plan = routeObjective(request, registry);

  const host = detectHostCapabilities({
    multi_task_available: request.constraints?.hostSupportsParallelSubagents === true,
    cursor_task_api_in_node: Boolean(options.hostDispatch),
    concurrency_limit: null,
    tool_permissions: options.hostDispatch ? ["hostDispatch"] : [],
    notes: options.hostDispatch
      ? ["hostDispatch injected — real host execution possible"]
      : undefined,
  });

  const graph = decomposeTasks(request, plan, registry);
  const cycles = detectTaskCycles(graph);
  if (cycles.length) {
    graph.clarification_needed = true;
    graph.clarification_questions.push(`Circular task dependencies: ${cycles.join("; ")}`);
  }

  const forceSequential =
    options.forceSequential !== false &&
    !(options.preferParallel && host.multi_task_available && options.hostDispatch);

  const state = createExecutionState({
    request,
    plan,
    graph,
    host,
    mode: forceSequential
      ? "sequential"
      : host.multi_task_available && options.hostDispatch
        ? "parallel_subagents"
        : "sequential",
  });

  if (graph.clarification_needed) {
    state.status = "NEEDS_REVIEW";
    const report = buildReport(state, plan.selected_skills, [
      "Clarification required before execution",
      ...graph.clarification_questions,
    ]);
    return { state, report };
  }

  const artifacts = new ArtifactManager();
  const opts: OrchestratorOptions = {
    maxRetries: options.maxRetries ?? 2,
    forceSequential: options.forceSequential ?? forceSequential,
    preferParallel: options.preferParallel,
    hostDispatch: options.hostDispatch,
    mockDispatch: options.mockDispatch,
    sequentialRunner: options.sequentialRunner,
    persistDir: options.persistDir,
    executionBridge: options.executionBridge,
  };

  state.status = "RUNNING";
  touch(state);

  await runDependencyWaves({
    reg: registry,
    state,
    artifacts,
    options: opts,
    host,
  });

  syncArtifacts(state, artifacts.list());

  const requireScience = scienceRequired(request.objective, plan.domain);
  const supervisor = supervise({
    tasks: state.task_graph.tasks,
    artifacts: state.artifacts,
    requireScience,
  });
  setSupervisor(state, supervisor);

  // If supervisor rejects solely because default skill_ack lacks science evidence,
  // keep NEEDS_REVIEW — never mark FAILED as COMPLETED.
  if (!supervisor.approved) {
    state.status = supervisor.status;
  } else {
    state.status = deriveOverallStatus(state.task_graph.tasks);
  }

  if (options.persistDir) {
    persistExecutionState(state, options.persistDir);
  }

  const limitations: string[] = [
    ...host.notes,
  ];
  if (!options.hostDispatch && !options.mockDispatch && !options.executionBridge) {
    limitations.push(
      "No hostDispatch/executionBridge — sequential default runner produced skill_ack artifacts only (not specialist domain content)"
    );
  }
  if (options.executionBridge) {
    const bc = options.executionBridge.getCapabilities();
    limitations.push(
      `ExecutionBridge host=${bc.hostIdentifier} canLaunchTask=${bc.canLaunchTask}`
    );
    if (bc.canLaunchTask !== true) {
      limitations.push("LIVE_EXECUTION_NOT_AVAILABLE from Node — use injection or manual_host");
    }
  }
  if (options.mockDispatch) {
    limitations.push("mockDispatch used — results are mocks, not real Cursor Task runs");
  }
  if (state.real_vs_mock.real_host_dispatches === 0) {
    limitations.push("real_host_dispatches=0 — do not claim multi-agent Cursor execution occurred");
  }

  const report = buildReport(state, plan.selected_skills, limitations);
  return { state, report };
}

function buildReport(
  state: ExecutionState,
  selected_skills: string[],
  limitations: string[]
): OrchestratorReport {
  const next =
    state.status === "COMPLETED"
      ? "DELIVER"
      : state.task_graph.clarification_needed
        ? "ASK_CLARIFICATION"
        : state.supervisor && !state.supervisor.approved
          ? "REQUEST_CORRECTIONS"
          : state.status === "FAILED"
            ? "ESCALATE"
            : "CONTINUE";

  return {
    execution_id: state.execution_id,
    status: state.status,
    objective: state.objective,
    selected_skills,
    tasks: state.task_graph.tasks,
    artifacts: state.artifacts,
    supervisor: state.supervisor,
    recovery_log: state.recovery_log,
    host: state.host,
    real_vs_mock: state.real_vs_mock,
    clarification_questions: state.task_graph.clarification_questions,
    next_action: next,
    limitations,
  };
}

export { loadRegistry, routeObjective };
