/**
 * M6 Phase C — Universal Reusable DAG Workflow Engine.
 *
 * Supports:
 * - Acyclic graph validation (Kahn's topological sort + cycle detection)
 * - Conditional stages (`condition(ctx)`)
 * - Dependency-safe parallel wave execution (`parallel_eligible` nodes within same wave)
 * - Per-node timeouts and bounded retry policies (NEVER retries permanent scientific blockers)
 * - Compensation actions on failure (`compensateHandlers`)
 * - Versioned workflow definitions
 */
import type {
  M6WorkflowDefinition,
  M6WorkflowNode,
  M6WorkflowNodeResult,
  M6WorkflowRunResult,
} from "./types.js";

export function validateWorkflowDag(def: M6WorkflowDefinition): { ok: boolean; errors: string[]; waves: string[][] } {
  const errors: string[] = [];
  const byId = new Map<string, M6WorkflowNode>();
  for (const n of def.nodes) {
    if (byId.has(n.nodeId)) errors.push(`Duplicate nodeId: ${n.nodeId}`);
    byId.set(n.nodeId, n);
  }
  for (const n of def.nodes) {
    for (const dep of n.dependencies) {
      if (!byId.has(dep)) errors.push(`Node ${n.nodeId} references missing dependency: ${dep}`);
      if (dep === n.nodeId) errors.push(`Node ${n.nodeId} depends on itself`);
    }
  }
  if (errors.length > 0) return { ok: false, errors, waves: [] };

  const indeg = new Map<string, number>();
  const children = new Map<string, string[]>();
  for (const n of def.nodes) {
    indeg.set(n.nodeId, n.dependencies.length);
    for (const dep of n.dependencies) {
      const list = children.get(dep) ?? [];
      list.push(n.nodeId);
      children.set(dep, list);
    }
  }

  const waves: string[][] = [];
  let remaining = def.nodes.length;
  const visited = new Set<string>();

  while (remaining > 0) {
    const ready = Array.from(indeg.entries())
      .filter(([id, deg]) => deg === 0 && !visited.has(id))
      .map(([id]) => id)
      .sort();

    if (ready.length === 0) {
      errors.push("Workflow graph contains a dependency cycle");
      return { ok: false, errors, waves: [] };
    }

    waves.push(ready);
    for (const id of ready) {
      visited.add(id);
      remaining--;
      for (const ch of children.get(id) ?? []) {
        indeg.set(ch, (indeg.get(ch) ?? 1) - 1);
      }
    }
  }

  return { ok: true, errors: [], waves };
}

async function runWithTimeout<T>(fn: () => Promise<T>, timeoutMs: number): Promise<T> {
  if (timeoutMs <= 0) return fn();
  let timer: NodeJS.Timeout | undefined;
  try {
    return await Promise.race([
      fn(),
      new Promise<T>((_, reject) => {
        timer = setTimeout(() => reject(new Error(`Node timed out after ${timeoutMs}ms`)), timeoutMs);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export class M6WorkflowEngine {
  async execute(opts: {
    definition: M6WorkflowDefinition;
    jobId: string;
    context: Record<string, unknown>;
    handlers: Record<string, (ctx: Record<string, unknown>) => Promise<unknown>>;
    compensateHandlers?: Record<string, (ctx: Record<string, unknown>) => Promise<void>>;
    isCancelled?: () => boolean;
    onNodeComplete?: (res: M6WorkflowNodeResult) => void;
  }): Promise<M6WorkflowRunResult> {
    const t0 = Date.now();
    const validation = validateWorkflowDag(opts.definition);
    if (!validation.ok) {
      throw new Error(`Invalid workflow DAG ${opts.definition.workflowId}: ${validation.errors.join("; ")}`);
    }

    const byId = new Map(opts.definition.nodes.map((n) => [n.nodeId, n]));
    const nodeResults: Record<string, M6WorkflowNodeResult> = {};
    const completedInOrder: string[] = [];
    const compensatedNodes: string[] = [];
    let finalStatus: M6WorkflowRunResult["status"] = "COMPLETED";

    const executeSingleNode = async (node: M6WorkflowNode): Promise<M6WorkflowNodeResult> => {
      const startIso = new Date().toISOString();
      const s0 = Date.now();

      if (opts.isCancelled?.()) {
        return {
          nodeId: node.nodeId,
          status: "CANCELLED",
          attempts: 0,
          startedAt: startIso,
          endedAt: new Date().toISOString(),
          durationMs: 0,
          error: "Cancelled before start",
        };
      }

      if (node.condition && !node.condition(opts.context)) {
        return {
          nodeId: node.nodeId,
          status: "SKIPPED",
          attempts: 0,
          startedAt: startIso,
          endedAt: new Date().toISOString(),
          durationMs: 0,
        };
      }

      const handler = opts.handlers[node.nodeId];
      if (!handler) {
        return {
          nodeId: node.nodeId,
          status: "FAILED",
          attempts: 1,
          startedAt: startIso,
          endedAt: new Date().toISOString(),
          durationMs: Date.now() - s0,
          error: `No handler registered for node ${node.nodeId}`,
        };
      }

      const maxAttempts = Math.max(1, node.retryPolicy.maxAttempts);
      let attempts = 0;
      let lastErr = "";

      while (attempts < maxAttempts) {
        attempts++;
        try {
          const out = await runWithTimeout(() => handler(opts.context), node.timeoutMs);
          opts.context[node.nodeId] = out;
          return {
            nodeId: node.nodeId,
            status: "COMPLETED",
            attempts,
            startedAt: startIso,
            endedAt: new Date().toISOString(),
            durationMs: Date.now() - s0,
            output: out,
          };
        } catch (err) {
          lastErr = err instanceof Error ? err.message : String(err);
          // Permanent scientific or blocking failures MUST NEVER be retried automatically!
          if (/BLOCKED|SCIENTIFIC_ERROR|UNSUPPORTED_DOMAIN/i.test(lastErr)) {
            break;
          }
          if (attempts < maxAttempts && node.retryPolicy.backoffMs > 0) {
            await new Promise((r) => setTimeout(r, node.retryPolicy.backoffMs));
          }
        }
      }

      return {
        nodeId: node.nodeId,
        status: "FAILED",
        attempts,
        startedAt: startIso,
        endedAt: new Date().toISOString(),
        durationMs: Date.now() - s0,
        error: lastErr,
      };
    };

    for (const wave of validation.waves) {
      if (opts.isCancelled?.()) {
        finalStatus = "CANCELLED";
        break;
      }

      const parallelBatch: M6WorkflowNode[] = [];
      const seqBatch: M6WorkflowNode[] = [];
      for (const nid of wave) {
        const node = byId.get(nid)!;
        if (node.executionMode === "parallel_eligible") parallelBatch.push(node);
        else seqBatch.push(node);
      }

      const results: M6WorkflowNodeResult[] = [];
      if (parallelBatch.length > 0) {
        const pRes = await Promise.all(parallelBatch.map((n) => executeSingleNode(n)));
        results.push(...pRes);
      }
      for (const n of seqBatch) {
        results.push(await executeSingleNode(n));
      }

      let waveAborted = false;
      for (const r of results) {
        nodeResults[r.nodeId] = r;
        opts.onNodeComplete?.(r);
        if (r.status === "COMPLETED") {
          completedInOrder.push(r.nodeId);
        } else if (r.status === "CANCELLED") {
          finalStatus = "CANCELLED";
          waveAborted = true;
        } else if (r.status === "FAILED") {
          const defNode = byId.get(r.nodeId)!;
          if (defNode.failureBehavior === "block_workflow" || /BLOCKED/i.test(r.error ?? "")) {
            finalStatus = "BLOCKED";
            waveAborted = true;
          } else if (defNode.failureBehavior === "mark_partial") {
            finalStatus = "PARTIAL";
          } else {
            finalStatus = "FAILED";
            waveAborted = true;
          }
        }
      }

      if (waveAborted) break;
    }

    // Run compensation actions in reverse completion order on failure/cancellation
    if ((finalStatus === "FAILED" || finalStatus === "CANCELLED") && opts.compensateHandlers) {
      for (const nid of [...completedInOrder].reverse()) {
        const comp = opts.compensateHandlers[nid];
        if (comp) {
          try {
            await comp(opts.context);
            compensatedNodes.push(nid);
          } catch {
            // Compensation error recorded implicitly by absence in compensatedNodes
          }
        }
      }
    }

    return {
      workflowId: opts.definition.workflowId,
      workflowVersion: opts.definition.version,
      jobId: opts.jobId,
      waves: validation.waves,
      nodeResults,
      status: finalStatus,
      compensatedNodes,
      totalDurationMs: Date.now() - t0,
    };
  }
}
