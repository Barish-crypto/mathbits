import type { OrchestratorTask, TaskGraph } from "./types.js";

/**
 * Deterministic dependency-aware waves.
 * Independent READY tasks may share a wave; dependents wait.
 */
export function computeReadyTasks(tasks: OrchestratorTask[]): OrchestratorTask[] {
  const byId = new Map(tasks.map((t) => [t.task_id, t]));
  return tasks.filter((t) => {
    if (t.status !== "PENDING" && t.status !== "READY") return false;
    const depsOk = t.dependencies.every((d) => {
      const dep = byId.get(d);
      return dep?.status === "COMPLETED";
    });
    const blocked = t.dependencies.some((d) => {
      const dep = byId.get(d);
      return dep && (dep.status === "FAILED" || dep.status === "CANCELLED" || dep.status === "BLOCKED");
    });
    return depsOk && !blocked;
  });
}

export function markBlockedByFailedDeps(tasks: OrchestratorTask[]): OrchestratorTask[] {
  const byId = new Map(tasks.map((t) => [t.task_id, t]));
  for (const t of tasks) {
    if (t.status === "COMPLETED" || t.status === "CANCELLED" || t.status === "FAILED") continue;
    const failedDep = t.dependencies.find((d) => {
      const dep = byId.get(d);
      return dep && (dep.status === "FAILED" || dep.status === "CANCELLED" || dep.status === "BLOCKED");
    });
    if (failedDep) {
      t.status = "BLOCKED";
      t.failure_class = "dependency_failure";
      t.failure_reason = `Blocked by dependency ${failedDep}`;
    }
  }
  return tasks;
}

export function buildExecutionWaves(
  graph: TaskGraph,
  concurrencyLimit: number | null
): string[][] {
  const remaining = new Set(graph.tasks.map((t) => t.task_id));
  const byId = new Map(graph.tasks.map((t) => [t.task_id, { ...t }]));
  const waves: string[][] = [];
  const completed = new Set<string>();

  // Simulate completion order for wave planning only (does not execute)
  while (remaining.size > 0) {
    const ready = [...remaining].filter((id) => {
      const t = byId.get(id)!;
      return t.dependencies.every((d) => completed.has(d) || !remaining.has(d) && completed.has(d));
    }).filter((id) => {
      const t = byId.get(id)!;
      return t.dependencies.every((d) => completed.has(d));
    });

    if (ready.length === 0) {
      // Cycle or unresolved — put leftovers as singleton blocked wave marker
      waves.push([...remaining]);
      break;
    }

    ready.sort();
    let wave = ready;
    if (concurrencyLimit != null && concurrencyLimit > 0) {
      wave = ready.slice(0, concurrencyLimit);
    }
    waves.push(wave);
    for (const id of wave) {
      remaining.delete(id);
      completed.add(id);
    }
  }

  return waves;
}

export function releaseDependents(tasks: OrchestratorTask[], completedTaskId: string): void {
  for (const t of tasks) {
    if (t.status !== "PENDING") continue;
    if (!t.dependencies.includes(completedTaskId)) continue;
    const byId = new Map(tasks.map((x) => [x.task_id, x]));
    const allDone = t.dependencies.every((d) => byId.get(d)?.status === "COMPLETED");
    if (allDone) t.status = "READY";
  }
}

export function syncReadyStatuses(tasks: OrchestratorTask[]): void {
  markBlockedByFailedDeps(tasks);
  const ready = computeReadyTasks(tasks);
  const readyIds = new Set(ready.map((t) => t.task_id));
  for (const t of tasks) {
    if (t.status === "PENDING" && readyIds.has(t.task_id)) t.status = "READY";
  }
}
