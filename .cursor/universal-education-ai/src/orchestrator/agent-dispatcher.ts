import type { SkillsRegistryFile } from "../types.js";
import { getSkillById } from "../registry.js";
import { createCursorTaskAdapter } from "../adapters/cursor-task-adapter.js";
import { createSequentialAdapter } from "../adapters/sequential-adapter.js";
import { selectExecutionMode } from "../adapters/host-adapter.js";
import { ArtifactManager } from "./artifact-manager.js";
import {
  buildExecutionWaves,
  markBlockedByFailedDeps,
  releaseDependents,
  syncReadyStatuses,
} from "./dependency-manager.js";
import { buildAgentTaskBrief, loadSkillById } from "./skill-loader.js";
import {
  applyRecoveryAction,
  classifyFailure,
  planRecovery,
} from "./recovery-manager.js";
import { validateAgentOutput } from "../validation/agent-output-validator.js";
import type {
  DispatchResult,
  ExecutionState,
  HostDispatchFn,
  HostCapabilities,
  OrchestratorOptions,
  OrchestratorTask,
} from "./types.js";
import { bumpDispatchCounter, recordFailure, recordRecovery } from "./execution-state.js";
import { dispatchViaBridge } from "../bridge/bridge-dispatch.js";

export interface DispatcherContext {
  reg: SkillsRegistryFile;
  state: ExecutionState;
  artifacts: ArtifactManager;
  options: OrchestratorOptions;
  host: HostCapabilities;
}

function attachSkillAndBrief(
  reg: SkillsRegistryFile,
  task: OrchestratorTask,
  artifacts: ArtifactManager
): void {
  const loaded = loadSkillById(reg, task.assigned_skill);
  task.loaded_skill = loaded;
  if (!loaded.ok) {
    task.status = "FAILED";
    task.failure_class = "skill_missing";
    task.failure_reason = loaded.error;
    return;
  }
  const skill = getSkillById(reg, task.assigned_skill)!;
  const inputs = artifacts.resolveMany(task.input_artifacts).found;
  task.brief = buildAgentTaskBrief({
    objective: task.objective,
    loaded,
    skill,
    inputArtifacts: inputs,
    acceptanceCriteria: task.acceptance_criteria,
  });
}

/**
 * Dispatch a single READY task via sequential or cursor-task adapter.
 */
export async function dispatchTask(
  ctx: DispatcherContext,
  task: OrchestratorTask
): Promise<DispatchResult> {
  attachSkillAndBrief(ctx.reg, task, ctx.artifacts);
  if (task.status === "FAILED" && task.failure_class === "skill_missing") {
    recordFailure(ctx.state, task.task_id, "skill_missing", task.failure_reason || "skill missing");
    return {
      task_id: task.task_id,
      status: "FAILED",
      mode: "prepared_only",
      real_host_execution: false,
      artifacts: [],
      error: task.failure_reason,
      failure_class: "skill_missing",
    };
  }

  // Wire input artifact ids from completed dependencies
  const depArts = ctx.state.task_graph.tasks
    .filter((t) => task.dependencies.includes(t.task_id) && t.status === "COMPLETED")
    .flatMap((t) => ctx.artifacts.getForTask(t.task_id).map((a) => a.artifact_id));
  task.input_artifacts = [...new Set([...task.input_artifacts, ...depArts])];
  if (task.brief) {
    task.brief.input_artifacts = ctx.artifacts.resolveMany(task.input_artifacts).found;
  }

  const sequential = createSequentialAdapter({
    runner: ctx.options.sequentialRunner,
    artifacts: ctx.artifacts,
  });
  const cursor = createCursorTaskAdapter({
    hostDispatch: ctx.options.hostDispatch,
  });

  const mode = selectExecutionMode({
    host: ctx.host,
    preferParallel: ctx.options.preferParallel,
    forceSequential: ctx.options.forceSequential ?? true,
    hasIndependentWave: false,
  });

  let result: DispatchResult;

  // M2.1 Execution Bridge (preferred when provided)
  if (ctx.options.executionBridge && !ctx.options.mockDispatch) {
    task.status = "DISPATCHED";
    const completedDeps = ctx.state.task_graph.tasks
      .filter((t) => t.status === "COMPLETED")
      .map((t) => t.task_id);
    result = await dispatchViaBridge({
      bridge: ctx.options.executionBridge,
      execution_id: ctx.state.execution_id,
      task,
      reg: ctx.reg,
      inputArtifacts: ctx.artifacts.resolveMany(task.input_artifacts).found,
      completedDependencyIds: completedDeps,
    });
    if (result.real_host_execution) bumpDispatchCounter(ctx.state, "real");
    else if (result.mode === "manual_host" || result.mode === "prepared_only") {
      bumpDispatchCounter(ctx.state, "prepared");
    } else bumpDispatchCounter(ctx.state, "sequential");
  } else if (ctx.options.mockDispatch) {
    // Mock path — unit tests only; clearly not real host execution
    const payload = cursor.prepare(task);
    task.status = "DISPATCHED";
    result = await ctx.options.mockDispatch(payload, task);
    result = { ...result, mode: "mock", real_host_execution: false };
    bumpDispatchCounter(ctx.state, "mock");
  } else if (mode === "parallel_subagents" && ctx.options.hostDispatch) {
    const payload = cursor.prepare(task);
    result = await cursor.dispatch(payload, task);
    bumpDispatchCounter(ctx.state, result.real_host_execution ? "real" : "prepared");
  } else if (mode === "prepared_only" && !ctx.options.forceSequential) {
    const payload = cursor.prepare(task);
    result = await cursor.dispatch(payload, task);
    bumpDispatchCounter(ctx.state, "prepared");
  } else {
    const payload = cursor.prepare(task);
    result = await sequential.dispatch(payload, task);
    bumpDispatchCounter(ctx.state, "sequential");
  }

  // Validate outputs
  if (result.skill_result) {
    const validation = validateAgentOutput(task, result.skill_result, result.artifacts);
    if (!validation.ok) {
      result.status = "FAILED";
      result.error = validation.errors.join("; ");
      result.failure_class = classifyFailure({
        invalidOutput: true,
        error: result.error,
        missingArtifacts: validation.errors.filter((e) => e.includes("artifact")).length
          ? ["missing"]
          : undefined,
      });
      task.status = "FAILED";
      task.failure_reason = result.error;
      task.failure_class = result.failure_class;
    } else {
      task.status = result.status === "COMPLETED" ? "COMPLETED" : result.status;
      task.skill_result = result.skill_result;
      for (const a of result.artifacts) {
        // already registered by adapters using same ArtifactManager when possible
        if (!ctx.artifacts.get(a.artifact_id)) {
          ctx.artifacts.hydrate([a]);
        }
      }
      if (task.status === "COMPLETED") {
        releaseDependents(ctx.state.task_graph.tasks, task.task_id);
      }
    }
  } else if (result.status !== "NEEDS_REVIEW" && result.status !== "COMPLETED") {
    task.status = result.status;
    task.failure_reason = result.error;
    task.failure_class = result.failure_class;
  }

  return result;
}

/**
 * Run dependency-aware waves until done or blocked.
 * Parallel wave dispatch only when host supports + hostDispatch provided.
 */
export async function runDependencyWaves(ctx: DispatcherContext): Promise<void> {
  const tasks = ctx.state.task_graph.tasks;
  const maxRetries = ctx.options.maxRetries ?? 2;

  const plannedWaves = buildExecutionWaves(
    ctx.state.task_graph,
    ctx.host.concurrency_limit
  );
  ctx.state.waves = plannedWaves;

  const bridgeCaps = ctx.options.executionBridge?.getCapabilities();
  const bridgeParallel =
    bridgeCaps?.supportsParallelExecution === true &&
    (bridgeCaps.maxConcurrency === "unknown" ||
      bridgeCaps.maxConcurrency == null ||
      (typeof bridgeCaps.maxConcurrency === "number" && bridgeCaps.maxConcurrency > 1));

  const canParallel =
    !ctx.options.forceSequential &&
    ctx.options.preferParallel === true &&
    ((ctx.host.multi_task_available &&
      Boolean(ctx.options.hostDispatch || ctx.options.mockDispatch)) ||
      Boolean(ctx.options.executionBridge && bridgeParallel));

  let guard = 0;
  while (guard++ < 100) {
    syncReadyStatuses(tasks);
    markBlockedByFailedDeps(tasks);

    const ready = tasks.filter((t) => t.status === "READY" || t.status === "RETRYING");
    if (!ready.length) break;

    let wave = ready.slice().sort((a, b) => a.priority - b.priority);
    if (ctx.host.concurrency_limit != null && ctx.host.concurrency_limit > 0) {
      wave = wave.slice(0, ctx.host.concurrency_limit);
    }

    if (canParallel && wave.length > 1) {
      const results = await Promise.all(wave.map((t) => dispatchTask(ctx, t)));
      for (let i = 0; i < wave.length; i++) {
        await handleDispatchOutcome(ctx, wave[i], results[i], maxRetries);
      }
    } else {
      // Sequential fallback — always correct
      for (const t of wave) {
        const result = await dispatchTask(ctx, t);
        await handleDispatchOutcome(ctx, t, result, maxRetries);
      }
    }

    const pending = tasks.some(
      (t) =>
        t.status === "PENDING" ||
        t.status === "READY" ||
        t.status === "RETRYING"
    );
    if (!pending) break;
  }
}

async function handleDispatchOutcome(
  ctx: DispatcherContext,
  task: OrchestratorTask,
  result: DispatchResult,
  maxRetries: number
): Promise<void> {
  if (result.status === "COMPLETED") return;

  if (
    result.status === "NEEDS_REVIEW" &&
    (result.mode === "prepared_only" || result.mode === "manual_host")
  ) {
    // Honest boundary — not a failure to recover as agent crash
    task.status = "NEEDS_REVIEW";
    return;
  }

  const failureClass =
    result.failure_class ||
    classifyFailure({
      error: result.error,
      parallelUnavailable: result.mode === "prepared_only",
      skillMissing: result.failure_class === "skill_missing",
    });

  recordFailure(ctx.state, task.task_id, failureClass, result.error || "dispatch failed");
  const action = planRecovery(task, failureClass, result.error || "dispatch failed", {
    maxRetries,
  });
  recordRecovery(ctx.state, action);
  applyRecoveryAction(task, action);

  if (action.action === "retry" && task.status === "RETRYING") {
    task.status = "READY";
  }
  if (action.action === "fallback_sequential") {
    ctx.options.forceSequential = true;
    task.status = "READY";
  }
}

export type { HostDispatchFn };
