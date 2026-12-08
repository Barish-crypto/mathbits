import type { HostCapabilities } from "../orchestrator/types.js";

/**
 * Detect host capabilities honestly.
 * Never invent Cursor Task Node APIs or concurrency limits.
 */
export function detectHostCapabilities(overrides?: Partial<HostCapabilities>): HostCapabilities {
  const base: HostCapabilities = {
    multi_task_available: false,
    concurrency_limit: null,
    tool_permissions: [],
    cursor_task_api_in_node: false,
    notes: [
      "Node/tsx cannot invoke Cursor Task tool directly",
      "Parallel multi-Task only when host injects hostDispatch and sets multi_task_available",
      "Sequential adapter is always available",
    ],
  };

  return {
    ...base,
    ...overrides,
    notes: [...base.notes, ...(overrides?.notes || [])],
  };
}

export function selectExecutionMode(opts: {
  host: HostCapabilities;
  preferParallel?: boolean;
  forceSequential?: boolean;
  hasIndependentWave?: boolean;
}): "sequential" | "parallel_subagents" | "prepared_only" {
  if (opts.forceSequential) return "sequential";
  if (
    opts.preferParallel &&
    opts.host.multi_task_available &&
    opts.host.cursor_task_api_in_node &&
    opts.hasIndependentWave
  ) {
    return "parallel_subagents";
  }
  if (opts.preferParallel && opts.host.multi_task_available && !opts.host.cursor_task_api_in_node) {
    // Host says multi-task available in chat, but not from Node — prepared payloads only
    return "prepared_only";
  }
  return "sequential";
}
