/**
 * M6.2 Phases D, E, F, G, H, I, J & L — Universal Persistent Workflow Engine.
 *
 * Integrates directly with M6.1 `M6JobControlPlane`, `M6ArtifactRegistry`, and
 * `M6ResourceScheduler` — ZERO duplicate Job Control Planes or job state machines.
 *
 * Guarantees:
 * - Pre-execution DAG validation (refuses invalid graphs)
 * - Bounded concurrency worker pool (never unbounded Promise.all; honest sequential fallback)
 * - Deduplicated node dispatch (no node executes twice concurrently)
 * - Safe typed condition branching (`ConditionExpression`, zero eval)
 * - Categorized retry policies (TRANSIENT/RESOURCE only; NEVER retries SCIENTIFIC/SECURITY/PERMANENT)
 * - Node failure policies (`FAIL_FAST`, `CONTINUE_INDEPENDENT_BRANCHES`, `SKIP_OPTIONAL_NODE`, `REQUIRE_APPROVAL`, `MARK_PARTIAL`)
 * - Nested subworkflows with version pinning, depth limits, recursion prevention & propagation
 * - Persistent checkpoints + artifact-integrity-verified Resume (blocks on incompatible version)
 * - Race-safe Pause & Cancellation (discards late worker results so CANCELLED never becomes COMPLETED)
 */
import crypto from "node:crypto";
import type { M6ArtifactRegistry } from "../m6/artifactRegistry.js";
import type { M6JobControlPlane } from "../m6/jobControlPlane.js";
import type { M6ResourceScheduler } from "../m6/resourceScheduler.js";
import { evaluateConditionExpression } from "./conditionEvaluator.js";
import { validateWorkflowDefinition } from "./dagValidator.js";
import { computeWorkflowConfigHash, M62WorkflowExecutionStore } from "./executionStore.js";
import {
  WorkflowExecutionError,
  type ErrorCategory,
  type NodeAttemptRecord,
  type NodeExecutionState,
  type WorkflowCheckpointRecord,
  type WorkflowDefinition,
  type WorkflowExecutionRecord,
  type WorkflowNode,
  type WorkflowStatus,
  type WorkflowValidationResult,
} from "./types.js";

export interface NodeHandlerContext {
  executionId: string;
  jobId: string;
  ownerId: string;
  node: WorkflowNode;
  inputs: Record<string, unknown>;
  upstreamOutputs: Record<string, Record<string, unknown>>;
  attemptNumber: number;
  signal: AbortSignal;
  controlPlane?: M6JobControlPlane;
  artifacts?: M6ArtifactRegistry;
  scheduler?: M6ResourceScheduler;
}

export interface NodeHandlerResult {
  output: Record<string, unknown>;
  artifactIds?: string[];
  inputArtifactIds?: string[];
}

export type WorkflowNodeHandler = (ctx: NodeHandlerContext) => Promise<NodeHandlerResult>;

export function classifyWorkflowError(err: unknown): { category: ErrorCategory; message: string; artifactIds: string[] } {
  if (err instanceof WorkflowExecutionError) {
    return { category: err.category, message: err.message, artifactIds: err.artifactIds };
  }
  const msg = err instanceof Error ? err.message : String(err);
  if (/CANCELLED|AbortError|aborted/i.test(msg)) return { category: "CANCELLED", message: msg, artifactIds: [] };
  if (/SCIENTIFIC|UNSUPPORTED_DOMAIN|NO_VERIFIED_EVIDENCE|CONTRADICTION|BLOCKED/i.test(msg)) {
    return { category: "SCIENTIFIC", message: msg, artifactIds: [] };
  }
  if (/UNAUTHORIZED|FORBIDDEN|PATH_TRAVERSAL|SECURITY|JWT/i.test(msg)) {
    return { category: "SECURITY", message: msg, artifactIds: [] };
  }
  if (/VALIDATION|CONTRACT|SCHEMA|MISSING_REQUIRED_FIELD/i.test(msg)) {
    return { category: "VALIDATION", message: msg, artifactIds: [] };
  }
  if (/BACKPRESSURE|ENOMEM|ENOSPC|RESOURCE_LIMIT|QUEUE_FULL/i.test(msg)) {
    return { category: "RESOURCE", message: msg, artifactIds: [] };
  }
  if (/ECONNRESET|ETIMEDOUT|EAI_AGAIN|429|503|TRANSIENT|TIMEOUT|timed out/i.test(msg)) {
    return { category: "TRANSIENT", message: msg, artifactIds: [] };
  }
  return { category: "UNKNOWN", message: msg, artifactIds: [] };
}

export function computeRetryDelayMs(node: WorkflowNode, attemptNumber: number): number {
  const { initial_delay_ms, maximum_delay_ms, backoff_strategy } = node.retry_policy;
  let delay = initial_delay_ms;
  if (backoff_strategy === "LINEAR") {
    delay = initial_delay_ms * attemptNumber;
  } else if (backoff_strategy === "EXPONENTIAL") {
    delay = initial_delay_ms * Math.pow(2, Math.max(0, attemptNumber - 1));
  }
  return Math.max(0, Math.min(maximum_delay_ms, Math.round(delay)));
}

const NEVER_RETRY_CATEGORIES = new Set<ErrorCategory>(["SCIENTIFIC", "SECURITY", "PERMANENT", "CANCELLED"]);

async function runWithTimeoutAndAbort<T>(
  fn: () => Promise<T>,
  timeoutMs: number,
  signal: AbortSignal
): Promise<T> {
  if (signal.aborted) {
    throw new WorkflowExecutionError("Node aborted before start", "CANCELLED");
  }
  let timer: NodeJS.Timeout | undefined;
  let onAbort: (() => void) | undefined;
  try {
    return await Promise.race([
      fn(),
      new Promise<T>((_, reject) => {
        timer = setTimeout(() => reject(new WorkflowExecutionError(`Node timed out after ${timeoutMs}ms`, "TRANSIENT")), timeoutMs);
        onAbort = () => reject(new WorkflowExecutionError("Node cancelled via abort signal", "CANCELLED"));
        signal.addEventListener("abort", onAbort, { once: true });
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
    if (onAbort) signal.removeEventListener("abort", onAbort);
  }
}

export class UniversalWorkflowEngine {
  public readonly store: M62WorkflowExecutionStore;
  public readonly controlPlane?: M6JobControlPlane;
  public readonly artifacts?: M6ArtifactRegistry;
  public readonly scheduler?: M6ResourceScheduler;

  private definitions = new Map<string, WorkflowDefinition>();
  private handlers = new Map<string, WorkflowNodeHandler>();
  private abortControllers = new Map<string, AbortController>();
  private childExecutions = new Map<string, Set<string>>();
  private activePromises = new Map<string, Set<Promise<void>>>();

  constructor(opts: {
    m6RootDir: string;
    controlPlane?: M6JobControlPlane;
    artifacts?: M6ArtifactRegistry;
    scheduler?: M6ResourceScheduler;
  }) {
    this.store = new M62WorkflowExecutionStore(opts.m6RootDir);
    this.controlPlane = opts.controlPlane;
    this.artifacts = opts.artifacts;
    this.scheduler = opts.scheduler;
  }

  registerDefinition(def: WorkflowDefinition): void {
    this.definitions.set(`${def.id}@${def.version}`, def);
    this.store.saveDefinition(def);
  }

  getDefinition(workflowId: string, version: string): WorkflowDefinition | undefined {
    const key = `${workflowId}@${version}`;
    return this.definitions.get(key) ?? this.store.getDefinition(workflowId, version) ?? undefined;
  }

  registerHandler(key: string, handler: WorkflowNodeHandler): void {
    this.handlers.set(key, handler);
  }

  validate(def: WorkflowDefinition): WorkflowValidationResult {
    return validateWorkflowDefinition(def, (id, ver) => this.getDefinition(id, ver));
  }

  // ── Race-safe Pause & Cancellation (Phase J) ──────────────────────────────

  pauseExecution(executionId: string): WorkflowExecutionRecord {
    const rec = this.store.getExecution(executionId);
    if (!rec) throw new Error(`Workflow execution not found: ${executionId}`);
    if (["COMPLETED", "FAILED", "CANCELLED", "BLOCKED"].includes(rec.status)) return rec;
    rec.pause_requested = true;
    rec.status = "PAUSED";
    this.store.saveExecution(rec);
    this.store.appendEvent({
      execution_id: executionId,
      job_id: rec.job_id,
      workflow_id: rec.workflow_id,
      workflow_version: rec.workflow_version,
      node_id: null,
      event_type: "WORKFLOW_PAUSED",
      detail: "Pause requested; no further nodes will be dispatched until resumed.",
    });
    if (this.controlPlane) {
      const job = this.controlPlane.getJob(rec.job_id);
      if (job && !["COMPLETED", "FAILED", "CANCELLED", "BLOCKED", "PAUSED"].includes(job.status)) {
        try {
          this.controlPlane.transition(rec.job_id, "PAUSED", "m62_workflow_engine", `Workflow ${executionId} paused`);
        } catch {
          // Best-effort sync with M6.1 state machine
        }
      }
    }
    return rec;
  }

  async cancelExecution(executionId: string, reason = "Cancelled by operator"): Promise<WorkflowExecutionRecord> {
    const rec = this.store.getExecution(executionId);
    if (!rec) throw new Error(`Workflow execution not found: ${executionId}`);
    if (["COMPLETED", "CANCELLED"].includes(rec.status)) return rec;

    rec.cancel_requested = true;
    rec.status = "CANCELLING";
    rec.error_category = "CANCELLED";
    rec.error_message = reason;
    this.store.saveExecution(rec);
    this.store.appendEvent({
      execution_id: executionId,
      job_id: rec.job_id,
      workflow_id: rec.workflow_id,
      workflow_version: rec.workflow_version,
      node_id: null,
      event_type: "WORKFLOW_CANCELLING",
      detail: reason,
      error_category: "CANCELLED",
    });

    // Trigger abort signal for any in-flight node handlers
    const ac = this.abortControllers.get(executionId);
    if (ac && !ac.signal.aborted) ac.abort();

    // Propagate cancellation to child subworkflows
    const children = this.childExecutions.get(executionId);
    if (children) {
      for (const childId of children) {
        await this.cancelExecution(childId, `Parent workflow ${executionId} cancelled`);
      }
    }

    // Wait safely for any active in-flight promises to settle
    const inFlight = this.activePromises.get(executionId);
    if (inFlight && inFlight.size > 0) {
      await Promise.allSettled(Array.from(inFlight));
    }

    const latest = this.store.getExecution(executionId)!;
    for (const ns of Object.values(latest.node_states)) {
      if (ns.status === "PENDING" || ns.status === "READY" || ns.status === "RUNNING" || ns.status === "RETRYING" || ns.status === "WAITING") {
        ns.status = "CANCELLED";
        ns.ended_at = new Date().toISOString();
      }
    }
    latest.status = "CANCELLED";
    latest.cancel_requested = true;
    latest.ended_at = new Date().toISOString();
    latest.duration_ms = latest.started_at ? Math.max(0, Date.now() - Date.parse(latest.started_at)) : 0;
    this.store.saveExecution(latest);

    this.store.appendEvent({
      execution_id: executionId,
      job_id: latest.job_id,
      workflow_id: latest.workflow_id,
      workflow_version: latest.workflow_version,
      node_id: null,
      event_type: "WORKFLOW_CANCELLED",
      detail: `Workflow safely terminated as CANCELLED (${reason})`,
      error_category: "CANCELLED",
    });

    if (this.controlPlane && !latest.parent_execution_id) {
      const job = this.controlPlane.getJob(latest.job_id);
      if (job && !["COMPLETED", "CANCELLED"].includes(job.status)) {
        try {
          if (job.status !== "CANCELLING") {
            this.controlPlane.transition(latest.job_id, "CANCELLING", "m62_workflow_engine", reason);
          }
          this.controlPlane.transition(latest.job_id, "CANCELLED", "m62_workflow_engine", reason);
        } catch {
          // Preserve M6.1 invariant if already terminal
        }
      }
    }
    return latest;
  }

  // ── Start New Workflow Execution (Phase D) ────────────────────────────────

  async startWorkflow(opts: {
    definition: WorkflowDefinition;
    jobId: string;
    ownerId?: string;
    inputs: Record<string, unknown>;
    parentExecutionId?: string | null;
    depth?: number;
    callStack?: Set<string>;
    overrideHandlers?: Record<string, WorkflowNodeHandler>;
    stopAfterNodeId?: string;
  }): Promise<WorkflowExecutionRecord> {
    const def = opts.definition;
    this.registerDefinition(def);

    const depth = opts.depth ?? 0;
    const maxDepth = Math.max(1, def.execution_policy.max_subworkflow_depth ?? 4);
    if (depth > maxDepth) {
      throw new WorkflowExecutionError(
        `Subworkflow nesting depth ${depth} exceeds max_subworkflow_depth=${maxDepth}`,
        "VALIDATION"
      );
    }

    const callStack = new Set(opts.callStack ?? []);
    const stackKey = `${def.id}@${def.version}`;
    if (callStack.has(stackKey)) {
      throw new WorkflowExecutionError(`Recursive subworkflow cycle detected: ${stackKey}`, "VALIDATION");
    }
    callStack.add(stackKey);

    const validation = this.validate(def);
    if (!validation.valid) {
      const summary = validation.diagnostics
        .filter((d) => d.severity === "ERROR")
        .map((d) => `[${d.error_code}] ${d.explanation}`)
        .join("; ");
      throw new WorkflowExecutionError(`Workflow validation failed for ${def.id}@${def.version}: ${summary}`, "VALIDATION");
    }

    const executionId = `wfexec-${Date.now()}-${crypto.randomBytes(3).toString("hex")}`;
    const now = new Date().toISOString();
    const configHash = computeWorkflowConfigHash(def);

    const maxConcurrency = def.execution_policy.allow_parallel
      ? Math.max(1, def.execution_policy.max_concurrency)
      : 1;
    const effectiveMode: WorkflowExecutionRecord["effective_execution_mode"] =
      maxConcurrency > 1 ? "PARALLEL_BOUNDED" : "SEQUENTIAL_FALLBACK";

    const nodeStates: Record<string, NodeExecutionState> = {};
    for (const node of def.nodes) {
      nodeStates[node.id] = {
        node_id: node.id,
        node_type: node.type,
        execution_mode_used: maxConcurrency === 1 && def.execution_policy.fallback_to_sequential
          ? "SEQUENTIAL_FALLBACK"
          : node.execution_mode,
        status: "PENDING",
        attempts: [],
        current_attempt: 0,
        started_at: null,
        ended_at: null,
        duration_ms: 0,
        input_artifact_ids: [],
        output_artifact_ids: [],
        output_summary: null,
        error_category: null,
        error_message: null,
        child_execution_id: null,
        skipped_reason: null,
      };
    }

    const record: WorkflowExecutionRecord = {
      version: "m6.2",
      execution_id: executionId,
      job_id: opts.jobId,
      owner_id: opts.ownerId ?? "local-system",
      workflow_id: def.id,
      workflow_version: def.version,
      config_hash: configHash,
      parent_execution_id: opts.parentExecutionId ?? null,
      depth,
      status: "CREATED",
      effective_execution_mode: effectiveMode,
      max_concurrency: maxConcurrency,
      inputs: { ...opts.inputs },
      context_outputs: {},
      node_states: nodeStates,
      topological_order: validation.topological_order,
      parallel_waves: validation.parallel_waves,
      artifact_ids: [],
      created_at: now,
      updated_at: now,
      started_at: null,
      ended_at: null,
      duration_ms: 0,
      error_category: null,
      error_message: null,
      cancel_requested: false,
      pause_requested: false,
    };

    this.store.saveExecution(record);
    this.store.appendEvent({
      execution_id: executionId,
      job_id: opts.jobId,
      workflow_id: def.id,
      workflow_version: def.version,
      node_id: null,
      event_type: "WORKFLOW_CREATED",
      detail: `Created workflow execution for ${def.id}@${def.version} (mode=${effectiveMode}, maxConcurrency=${maxConcurrency})`,
    });
    this.store.appendEvent({
      execution_id: executionId,
      job_id: opts.jobId,
      workflow_id: def.id,
      workflow_version: def.version,
      node_id: null,
      event_type: "WORKFLOW_VALIDATED",
      detail: `DAG validated cleanly (${def.nodes.length} nodes, ${validation.parallel_waves.length} waves).`,
    });

    if (effectiveMode === "SEQUENTIAL_FALLBACK") {
      this.store.appendEvent({
        execution_id: executionId,
        job_id: opts.jobId,
        workflow_id: def.id,
        workflow_version: def.version,
        node_id: null,
        event_type: "SEQUENTIAL_FALLBACK_ACTIVATED",
        detail: "Executing with bounded sequential fallback (max_concurrency=1).",
      });
    }

    return this.runExecutionLoop({
      executionId,
      definition: def,
      callStack,
      overrideHandlers: opts.overrideHandlers,
      stopAfterNodeId: opts.stopAfterNodeId,
    });
  }

  // ── Phase I: Checkpoint-Verified Resume ───────────────────────────────────

  async resumeExecution(opts: {
    executionId: string;
    definition?: WorkflowDefinition;
    approveWaitingNodes?: boolean;
    overrideHandlers?: Record<string, WorkflowNodeHandler>;
    stopAfterNodeId?: string;
  }): Promise<WorkflowExecutionRecord> {
    const rec = this.store.getExecution(opts.executionId);
    if (!rec) throw new Error(`Workflow execution not found: ${opts.executionId}`);
    if (rec.status === "CANCELLED") {
      throw new WorkflowExecutionError(`Cannot resume cancelled execution ${rec.execution_id}`, "CANCELLED");
    }
    if (rec.status === "COMPLETED") return rec;

    const def = opts.definition ?? this.getDefinition(rec.workflow_id, rec.workflow_version);
    if (!def) {
      rec.status = "BLOCKED";
      rec.error_category = "VALIDATION";
      rec.error_message = `Workflow definition ${rec.workflow_id}@${rec.workflow_version} not found for resume`;
      this.store.saveExecution(rec);
      return rec;
    }

    // 1. Verify workflow version & structural hash compatibility
    const currentHash = computeWorkflowConfigHash(def);
    if (def.version !== rec.workflow_version || currentHash !== rec.config_hash) {
      rec.status = "BLOCKED";
      rec.error_category = "VALIDATION";
      rec.error_message = `Incompatible workflow definition on resume: persisted ${rec.workflow_id}@${rec.workflow_version} (${rec.config_hash.slice(0, 8)}) != provided ${def.id}@${def.version} (${currentHash.slice(0, 8)})`;
      this.store.saveExecution(rec);
      this.store.appendEvent({
        execution_id: rec.execution_id,
        job_id: rec.job_id,
        workflow_id: rec.workflow_id,
        workflow_version: rec.workflow_version,
        node_id: null,
        event_type: "WORKFLOW_BLOCKED",
        detail: rec.error_message,
        error_category: "VALIDATION",
      });
      return rec;
    }

    // 2. Verify completed nodes' outputs & artifact integrity before skipping them
    for (const [nodeId, ns] of Object.entries(rec.node_states)) {
      if (ns.status === "SUCCEEDED") {
        let corrupted = false;
        if (this.artifacts && ns.output_artifact_ids.length > 0) {
          for (const artId of ns.output_artifact_ids) {
            const check = this.artifacts.verifyArtifact(artId);
            if (!check.ok) {
              corrupted = true;
              break;
            }
          }
        }
        if (corrupted) {
          // Do NOT reuse corrupted artifacts — reset node to PENDING for clean rerun (preserving prior attempt history)
          ns.status = "PENDING";
          ns.current_attempt = 0;
          ns.output_artifact_ids = [];
          ns.output_summary = null;
          ns.error_category = "VALIDATION";
          ns.error_message = "Persisted artifact failed SHA256 integrity check on resume; scheduled for clean rerun";
          delete rec.context_outputs[nodeId];
        }
      } else if (ns.status === "WAITING" && opts.approveWaitingNodes) {
        ns.status = "SUCCEEDED";
        ns.ended_at = new Date().toISOString();
        ns.output_summary = { approved: true, approvedAt: ns.ended_at };
        rec.context_outputs[nodeId] = ns.output_summary;
      } else if (ns.status === "RUNNING" || ns.status === "RETRYING") {
        // Interrupted in-flight node -> reset cleanly to PENDING
        ns.status = "PENDING";
      }
    }

    rec.pause_requested = false;
    rec.status = "READY";
    this.store.saveExecution(rec);
    this.store.appendEvent({
      execution_id: rec.execution_id,
      job_id: rec.job_id,
      workflow_id: rec.workflow_id,
      workflow_version: rec.workflow_version,
      node_id: null,
      event_type: "WORKFLOW_RESUMED",
      detail: "Verified workflow version and persisted artifact integrity; resuming remaining nodes.",
    });

    return this.runExecutionLoop({
      executionId: rec.execution_id,
      definition: def,
      callStack: new Set([`${def.id}@${def.version}`]),
      overrideHandlers: opts.overrideHandlers,
      stopAfterNodeId: opts.stopAfterNodeId,
    });
  }

  /** Retry a single eligible FAILED node (refuses SCIENTIFIC / SECURITY / PERMANENT failures). */
  async retryNode(opts: {
    executionId: string;
    nodeId: string;
    overrideHandlers?: Record<string, WorkflowNodeHandler>;
  }): Promise<WorkflowExecutionRecord> {
    const rec = this.store.getExecution(opts.executionId);
    if (!rec) throw new Error(`Workflow execution not found: ${opts.executionId}`);
    const ns = rec.node_states[opts.nodeId];
    if (!ns) throw new Error(`Node not found in execution: ${opts.nodeId}`);
    if (ns.status !== "FAILED") {
      throw new WorkflowExecutionError(`Node ${opts.nodeId} is in status ${ns.status}, not FAILED`, "VALIDATION");
    }
    if (ns.error_category && NEVER_RETRY_CATEGORIES.has(ns.error_category)) {
      throw new WorkflowExecutionError(
        `Refusing manual retry on node ${opts.nodeId}: error category ${ns.error_category} is non-retryable`,
        ns.error_category
      );
    }
    ns.status = "PENDING";
    ns.current_attempt = 0;
    ns.error_category = null;
    ns.error_message = null;
    rec.status = "READY";
    rec.error_category = null;
    rec.error_message = null;
    this.store.saveExecution(rec);
    return this.resumeExecution({ executionId: opts.executionId, overrideHandlers: opts.overrideHandlers });
  }

  // ── Core Bounded-Concurrency Execution Loop (Phases D, E, F, G, H, J) ────

  private async runExecutionLoop(opts: {
    executionId: string;
    definition: WorkflowDefinition;
    callStack: Set<string>;
    overrideHandlers?: Record<string, WorkflowNodeHandler>;
    stopAfterNodeId?: string;
  }): Promise<WorkflowExecutionRecord> {
    const { executionId, definition } = opts;
    const ac = new AbortController();
    this.abortControllers.set(executionId, ac);
    this.activePromises.set(executionId, new Set());
    this.childExecutions.set(executionId, new Set());

    const byId = new Map(definition.nodes.map((n) => [n.id, n]));
    const depsByNode = new Map<string, Set<string>>();
    const incomingEdgesByNode = new Map<string, typeof definition.edges>();
    for (const n of definition.nodes) {
      depsByNode.set(n.id, new Set(n.dependencies));
      incomingEdgesByNode.set(n.id, []);
    }
    for (const e of definition.edges) {
      depsByNode.get(e.to)?.add(e.from);
      incomingEdgesByNode.get(e.to)?.push(e);
    }

    const startWall = Date.now();
    const rec0 = this.store.getExecution(executionId)!;
    if (!rec0.started_at) rec0.started_at = new Date().toISOString();
    rec0.status = "RUNNING";
    this.store.saveExecution(rec0);
    this.store.appendEvent({
      execution_id: executionId,
      job_id: rec0.job_id,
      workflow_id: definition.id,
      workflow_version: definition.version,
      node_id: null,
      event_type: "WORKFLOW_STARTED",
      detail: `Running workflow ${definition.id}@${definition.version}`,
    });

    const dispatched = new Set<string>();
    const runningPromises = this.activePromises.get(executionId)!;
    let failFastTriggered = false;
    let blockedTriggered = false;
    let partialTriggered = false;
    let waitingTriggered = false;
    let stopAfterTriggered = false;

    const buildConditionData = (rec: WorkflowExecutionRecord): Record<string, unknown> => ({
      inputs: rec.inputs,
      nodes: rec.context_outputs,
      ...rec.inputs,
      ...Object.assign({}, ...Object.values(rec.context_outputs)),
    });

    const markDownstreamBlockedOrSkipped = (rec: WorkflowExecutionRecord) => {
      let changed = true;
      while (changed) {
        changed = false;
        for (const nodeId of rec.topological_order) {
          const ns = rec.node_states[nodeId]!;
          if (ns.status !== "PENDING") continue;
          const deps = Array.from(depsByNode.get(nodeId) ?? []);
          if (deps.length === 0) continue;

          const depStates = deps.map((d) => rec.node_states[d]!);
          const allTerminal = depStates.every((ds) =>
            ["SUCCEEDED", "SKIPPED", "FAILED", "BLOCKED", "CANCELLED"].includes(ds.status)
          );
          if (!allTerminal) continue;

          const nodeDef = byId.get(nodeId)!;
          const hasFailedDep = depStates.some((ds) => ds.status === "FAILED" || ds.status === "BLOCKED");
          const allSkipped = depStates.every((ds) => ds.status === "SKIPPED");

          if (allSkipped) {
            ns.status = "SKIPPED";
            ns.skipped_reason = "All upstream dependencies were skipped by conditional branching";
            ns.ended_at = new Date().toISOString();
            changed = true;
            this.store.appendEvent({
              execution_id: executionId,
              job_id: rec.job_id,
              workflow_id: definition.id,
              workflow_version: definition.version,
              node_id: nodeId,
              event_type: "NODE_SKIPPED",
              detail: ns.skipped_reason,
            });
          } else if (hasFailedDep && nodeDef.type !== "JOIN") {
            ns.status = "BLOCKED";
            ns.error_category = "PERMANENT";
            ns.error_message = "Blocked by failed or blocked upstream dependency";
            ns.ended_at = new Date().toISOString();
            changed = true;
            this.store.appendEvent({
              execution_id: executionId,
              job_id: rec.job_id,
              workflow_id: definition.id,
              workflow_version: definition.version,
              node_id: nodeId,
              event_type: "NODE_BLOCKED",
              detail: ns.error_message,
            });
          }
        }
      }
    };

    const executeNode = async (node: WorkflowNode): Promise<void> => {
      const recStart = this.store.getExecution(executionId)!;
      if (recStart.cancel_requested || ac.signal.aborted) return;

      const ns = recStart.node_states[node.id]!;
      const condData = buildConditionData(recStart);

      // Helper: merge ONLY this node's updated state into the latest persisted record
      // so parallel branches never clobber each other's node_states or context_outputs.
      const saveNodeState = (
        updatedNs: typeof ns,
        contextOutput?: Record<string, unknown>
      ): void => {
        const latest = this.store.getExecution(executionId);
        if (!latest) return;
        latest.node_states[node.id] = updatedNs;
        if (contextOutput !== undefined) {
          latest.context_outputs[node.id] = contextOutput;
        }
        this.store.saveExecution(latest);
      };

      // Evaluate conditional incoming edges first
      const inEdges = incomingEdgesByNode.get(node.id) ?? [];
      for (const e of inEdges) {
        if (e.condition && !evaluateConditionExpression(e.condition, condData)) {
          ns.status = "SKIPPED";
          ns.skipped_reason = `Incoming edge ${e.from}->${e.to} condition evaluated false`;
          ns.ended_at = new Date().toISOString();
          saveNodeState(ns);
          this.store.appendEvent({
            execution_id: executionId,
            job_id: recStart.job_id,
            workflow_id: definition.id,
            workflow_version: definition.version,
            node_id: node.id,
            event_type: "NODE_SKIPPED",
            detail: ns.skipped_reason,
          });
          return;
        }
      }

      // Evaluate node-level typed condition
      if (node.condition) {
        const matched = evaluateConditionExpression(node.condition, condData);
        if (node.type === "CONDITION") {
          ns.status = "SUCCEEDED";
          ns.started_at = new Date().toISOString();
          ns.ended_at = ns.started_at;
          ns.output_summary = { condition_passed: matched, branch: matched ? "TRUE" : "FALSE" };
          recStart.context_outputs[node.id] = ns.output_summary;
          saveNodeState(ns, ns.output_summary);
          this.persistCheckpoint(recStart, node.id, ns);
          this.store.appendEvent({
            execution_id: executionId,
            job_id: recStart.job_id,
            workflow_id: definition.id,
            workflow_version: definition.version,
            node_id: node.id,
            event_type: "NODE_SUCCEEDED",
            detail: `CONDITION evaluated to ${matched}`,
          });
          return;
        }
        if (!matched) {
          ns.status = "SKIPPED";
          ns.skipped_reason = "Node condition evaluated to false";
          ns.ended_at = new Date().toISOString();
          saveNodeState(ns);
          this.store.appendEvent({
            execution_id: executionId,
            job_id: recStart.job_id,
            workflow_id: definition.id,
            workflow_version: definition.version,
            node_id: node.id,
            event_type: "NODE_SKIPPED",
            detail: ns.skipped_reason,
          });
          return;
        }
      }

      // APPROVAL / MANUAL_APPROVAL nodes pause cleanly in WAITING
      if (node.type === "APPROVAL" || node.execution_mode === "MANUAL_APPROVAL") {
        ns.status = "WAITING";
        ns.started_at = new Date().toISOString();
        waitingTriggered = true;
        this.store.saveExecution(recStart);
        this.store.appendEvent({
          execution_id: executionId,
          job_id: recStart.job_id,
          workflow_id: definition.id,
          workflow_version: definition.version,
          node_id: node.id,
          event_type: "NODE_WAITING",
          detail: `Node "${node.id}" awaiting manual approval`,
        });
        return;
      }

      // HOST_AGENT honesty guard: never fake live host execution!
      if (node.execution_mode === "HOST_AGENT" && !opts.overrideHandlers?.[node.handler_key ?? node.id] && !this.handlers.has(node.handler_key ?? node.id)) {
        ns.status = "BLOCKED";
        ns.error_category = "PERMANENT";
        ns.error_message = "HOST_AGENT execution requested without a real injected host bridge/handler; refusing to fabricate host execution";
        blockedTriggered = true;
        this.store.saveExecution(recStart);
        this.store.appendEvent({
          execution_id: executionId,
          job_id: recStart.job_id,
          workflow_id: definition.id,
          workflow_version: definition.version,
          node_id: node.id,
          event_type: "NODE_BLOCKED",
          detail: ns.error_message,
        });
        return;
      }

      // Structural PARALLEL / JOIN / CHECKPOINT nodes succeed deterministically if no custom handler registered
      const handlerKey = node.handler_key ?? node.id;
      const customHandler = opts.overrideHandlers?.[handlerKey] ?? this.handlers.get(handlerKey);

      ns.status = "RUNNING";
      ns.started_at = new Date().toISOString();
      this.store.saveExecution(recStart);
      this.store.appendEvent({
        execution_id: executionId,
        job_id: recStart.job_id,
        workflow_id: definition.id,
        workflow_version: definition.version,
        node_id: node.id,
        event_type: "NODE_STARTED",
        detail: `Started node "${node.id}" (type=${node.type}, mode=${ns.execution_mode_used})`,
      });

      const maxAttempts = Math.max(1, node.retry_policy.max_attempts);
      let attempt = ns.current_attempt;
      let succeeded = false;
      let lastCategory: ErrorCategory = "UNKNOWN";
      let lastMessage = "";

      while (attempt < maxAttempts) {
        // Race-safe cancellation check before each attempt
        const preCheck = this.store.getExecution(executionId)!;
        if (preCheck.cancel_requested || ac.signal.aborted) {
          this.store.appendEvent({
            execution_id: executionId,
            job_id: preCheck.job_id,
            workflow_id: definition.id,
            workflow_version: definition.version,
            node_id: node.id,
            event_type: "NODE_CANCELLED",
            detail: "Node stopped before attempt due to workflow cancellation",
            error_category: "CANCELLED",
          });
          return;
        }

        attempt++;
        const attStart = Date.now();
        const attStartIso = new Date().toISOString();
        try {
          let result: NodeHandlerResult;

          if (node.type === "SUBWORKFLOW" && node.subworkflow) {
            const childDef = this.getDefinition(node.subworkflow.subworkflow_id, node.subworkflow.subworkflow_version);
            if (!childDef) {
              throw new WorkflowExecutionError(
                `Subworkflow ${node.subworkflow.subworkflow_id}@${node.subworkflow.subworkflow_version} not found`,
                "VALIDATION"
              );
            }
            const curExec = this.store.getExecution(executionId)!;
            const flatData = buildConditionData(curExec);
            const childInputs: Record<string, unknown> = {};
            for (const [childKey, sourceKey] of Object.entries(node.subworkflow.input_mapping)) {
              childInputs[childKey] = flatData[sourceKey] ?? curExec.inputs[sourceKey];
            }
            this.store.appendEvent({
              execution_id: executionId,
              job_id: curExec.job_id,
              workflow_id: definition.id,
              workflow_version: definition.version,
              node_id: node.id,
              event_type: "SUBWORKFLOW_STARTED",
              detail: `Launching subworkflow ${childDef.id}@${childDef.version} (depth=${curExec.depth + 1})`,
            });
            const childRec = await this.startWorkflow({
              definition: childDef,
              jobId: curExec.job_id,
              ownerId: curExec.owner_id,
              inputs: childInputs,
              parentExecutionId: executionId,
              depth: curExec.depth + 1,
              callStack: opts.callStack,
              overrideHandlers: opts.overrideHandlers,
            });
            this.childExecutions.get(executionId)?.add(childRec.execution_id);

            const recAfterChild = this.store.getExecution(executionId)!;
            recAfterChild.node_states[node.id]!.child_execution_id = childRec.execution_id;
            this.store.saveExecution(recAfterChild);

            this.store.appendEvent({
              execution_id: executionId,
              job_id: curExec.job_id,
              workflow_id: definition.id,
              workflow_version: definition.version,
              node_id: node.id,
              event_type: "SUBWORKFLOW_FINISHED",
              detail: `Subworkflow ${childRec.execution_id} finished with status ${childRec.status}`,
            });

            if (childRec.status === "CANCELLED") {
              throw new WorkflowExecutionError(`Child subworkflow ${childRec.execution_id} was cancelled`, "CANCELLED");
            }
            if (childRec.status !== "COMPLETED") {
              throw new WorkflowExecutionError(
                `Child subworkflow ${childRec.execution_id} ended with ${childRec.status}: ${childRec.error_message ?? "unknown"}`,
                childRec.error_category ?? "PERMANENT"
              );
            }
            const childAllOutputs = Object.assign({}, ...Object.values(childRec.context_outputs));
            const mappedOut: Record<string, unknown> = { child_execution_id: childRec.execution_id };
            for (const [parentKey, childOutKey] of Object.entries(node.subworkflow.output_mapping)) {
              mappedOut[parentKey] = childAllOutputs[childOutKey];
            }
            result = { output: mappedOut, artifactIds: childRec.artifact_ids };
          } else if (customHandler) {
            const curExec = this.store.getExecution(executionId)!;
            result = await runWithTimeoutAndAbort(
              () =>
                customHandler({
                  executionId,
                  jobId: curExec.job_id,
                  ownerId: curExec.owner_id,
                  node,
                  inputs: curExec.inputs,
                  upstreamOutputs: curExec.context_outputs,
                  attemptNumber: attempt,
                  signal: ac.signal,
                  controlPlane: this.controlPlane,
                  artifacts: this.artifacts,
                  scheduler: this.scheduler,
                }),
              node.timeout_ms,
              ac.signal
            );
          } else if (node.type === "PARALLEL" || node.type === "JOIN" || node.type === "CHECKPOINT") {
            result = {
              output: { ok: true, node_type: node.type, synchronized: true, completed_at: new Date().toISOString() },
              artifactIds: [],
            };
          } else {
            throw new WorkflowExecutionError(`No handler registered for node "${node.id}" (key="${handlerKey}")`, "PERMANENT");
          }

          // Validate required output fields per NodeValidationPolicy
          for (const reqField of node.validation_policy.required_output_fields ?? []) {
            if (!(reqField in result.output) || result.output[reqField] === undefined) {
              throw new WorkflowExecutionError(
                `Node "${node.id}" output missing required validated field "${reqField}"`,
                "VALIDATION",
                result.artifactIds ?? []
              );
            }
          }

          // CRITICAL RACE-SAFETY GUARD (Phase J):
          // Re-read persisted state; if workflow was cancelled while worker was running,
          // DISCARD the late worker result so a CANCELLED workflow NEVER becomes COMPLETED!
          const latestExec = this.store.getExecution(executionId)!;
          if (latestExec.cancel_requested || latestExec.status === "CANCELLING" || latestExec.status === "CANCELLED" || ac.signal.aborted) {
            this.store.appendEvent({
              execution_id: executionId,
              job_id: latestExec.job_id,
              workflow_id: definition.id,
              workflow_version: definition.version,
              node_id: node.id,
              event_type: "LATE_RESULT_IGNORED",
              detail: `Discarded late worker result for node "${node.id}" because workflow is ${latestExec.status}.`,
              error_category: "CANCELLED",
            });
            return;
          }

          const latestNs = latestExec.node_states[node.id]!;
          const attRec: NodeAttemptRecord = {
            attempt_number: attempt,
            started_at: attStartIso,
            ended_at: new Date().toISOString(),
            duration_ms: Date.now() - attStart,
            status: "SUCCEEDED",
            error_category: null,
            error_message: null,
            retry_decision: "NONE",
            artifact_ids: result.artifactIds ?? [],
          };
          latestNs.attempts.push(attRec);
          latestNs.current_attempt = attempt;
          latestNs.status = "SUCCEEDED";
          latestNs.ended_at = attRec.ended_at;
          latestNs.duration_ms = latestNs.started_at ? Math.max(0, Date.now() - Date.parse(latestNs.started_at)) : attRec.duration_ms;
          latestNs.input_artifact_ids = result.inputArtifactIds ?? [];
          latestNs.output_artifact_ids = result.artifactIds ?? [];
          latestNs.output_summary = result.output;
          latestNs.error_category = null;
          latestNs.error_message = null;
          latestExec.context_outputs[node.id] = result.output;
          for (const aid of result.artifactIds ?? []) {
            if (!latestExec.artifact_ids.includes(aid)) latestExec.artifact_ids.push(aid);
          }
          this.store.saveExecution(latestExec);
          this.persistCheckpoint(latestExec, node.id, latestNs);
          this.store.appendEvent({
            execution_id: executionId,
            job_id: latestExec.job_id,
            workflow_id: definition.id,
            workflow_version: definition.version,
            node_id: node.id,
            event_type: "NODE_SUCCEEDED",
            detail: `Node "${node.id}" succeeded on attempt ${attempt} (${attRec.duration_ms}ms)`,
          });
          if (opts.stopAfterNodeId && node.id === opts.stopAfterNodeId) {
            stopAfterTriggered = true;
          }
          succeeded = true;
          break;
        } catch (err) {
          const classified = classifyWorkflowError(err);
          lastCategory = classified.category;
          lastMessage = classified.message;

          const latestExec = this.store.getExecution(executionId)!;
          if (latestExec.cancel_requested || latestExec.status === "CANCELLING" || latestExec.status === "CANCELLED") {
            return;
          }

          const allowedCategories = new Set(node.retry_policy.retryable_error_categories);
          const isRetryable =
            !NEVER_RETRY_CATEGORIES.has(classified.category) &&
            allowedCategories.has(classified.category) &&
            attempt < maxAttempts;

          const retryDecision: NodeAttemptRecord["retry_decision"] = isRetryable
            ? "SCHEDULED_RETRY"
            : NEVER_RETRY_CATEGORIES.has(classified.category) || !allowedCategories.has(classified.category)
              ? "NON_RETRYABLE_CATEGORY"
              : "MAX_ATTEMPTS_EXCEEDED";

          const attRec: NodeAttemptRecord = {
            attempt_number: attempt,
            started_at: attStartIso,
            ended_at: new Date().toISOString(),
            duration_ms: Date.now() - attStart,
            status: classified.category === "CANCELLED" ? "CANCELLED" : "FAILED",
            error_category: classified.category,
            error_message: classified.message,
            retry_decision: retryDecision,
            artifact_ids: classified.artifactIds, // Preserve failed attempt artifacts!
          };

          const latestNs = latestExec.node_states[node.id]!;
          latestNs.attempts.push(attRec);
          latestNs.current_attempt = attempt;
          latestNs.error_category = classified.category;
          latestNs.error_message = classified.message;
          for (const aid of classified.artifactIds) {
            if (!latestExec.artifact_ids.includes(aid)) latestExec.artifact_ids.push(aid);
          }

          if (isRetryable) {
            const delayMs = computeRetryDelayMs(node, attempt);
            latestNs.status = "RETRYING";
            this.store.saveExecution(latestExec);
            this.store.appendEvent({
              execution_id: executionId,
              job_id: latestExec.job_id,
              workflow_id: definition.id,
              workflow_version: definition.version,
              node_id: node.id,
              event_type: "NODE_RETRYING",
              detail: `Attempt ${attempt}/${maxAttempts} failed (${classified.category}); retrying after ${delayMs}ms`,
              error_category: classified.category,
            });
            if (delayMs > 0) {
              await new Promise((r) => setTimeout(r, delayMs));
            }
          } else {
            this.store.saveExecution(latestExec);
            break;
          }
        }
      }

      if (!succeeded) {
        const latestExec = this.store.getExecution(executionId)!;
        if (latestExec.cancel_requested || latestExec.status === "CANCELLING" || latestExec.status === "CANCELLED") {
          return;
        }
        const latestNs = latestExec.node_states[node.id]!;
        latestNs.ended_at = new Date().toISOString();
        latestNs.duration_ms = latestNs.started_at ? Math.max(0, Date.now() - Date.parse(latestNs.started_at)) : 0;

        if (lastCategory === "SCIENTIFIC" && definition.execution_policy.fail_fast_on_scientific_error) {
          latestNs.status = "BLOCKED";
          blockedTriggered = true;
          this.store.saveExecution(latestExec);
          this.store.appendEvent({
            execution_id: executionId,
            job_id: latestExec.job_id,
            workflow_id: definition.id,
            workflow_version: definition.version,
            node_id: node.id,
            event_type: "NODE_BLOCKED",
            detail: `Scientific hard gate blocked node "${node.id}": ${lastMessage}`,
            error_category: "SCIENTIFIC",
          });
          return;
        }

        if (node.failure_policy === "SKIP_OPTIONAL_NODE" && node.optional) {
          latestNs.status = "SKIPPED";
          latestNs.skipped_reason = `Optional node failed (${lastCategory}) and skipped per SKIP_OPTIONAL_NODE policy: ${lastMessage}`;
          this.store.saveExecution(latestExec);
          this.store.appendEvent({
            execution_id: executionId,
            job_id: latestExec.job_id,
            workflow_id: definition.id,
            workflow_version: definition.version,
            node_id: node.id,
            event_type: "NODE_SKIPPED",
            detail: latestNs.skipped_reason,
            error_category: lastCategory,
          });
          return;
        }

        if (node.failure_policy === "REQUIRE_APPROVAL") {
          latestNs.status = "WAITING";
          waitingTriggered = true;
          this.store.saveExecution(latestExec);
          this.store.appendEvent({
            execution_id: executionId,
            job_id: latestExec.job_id,
            workflow_id: definition.id,
            workflow_version: definition.version,
            node_id: node.id,
            event_type: "NODE_WAITING",
            detail: `Node "${node.id}" failed (${lastCategory}) and awaits approval per REQUIRE_APPROVAL policy`,
            error_category: lastCategory,
          });
          return;
        }

        latestNs.status = "FAILED";
        this.store.saveExecution(latestExec);
        this.store.appendEvent({
          execution_id: executionId,
          job_id: latestExec.job_id,
          workflow_id: definition.id,
          workflow_version: definition.version,
          node_id: node.id,
          event_type: "NODE_FAILED",
          detail: `Node "${node.id}" failed permanently (${lastCategory}): ${lastMessage}`,
          error_category: lastCategory,
        });

        if (node.failure_policy === "MARK_PARTIAL") {
          partialTriggered = true;
        } else if (node.failure_policy === "FAIL_FAST") {
          failFastTriggered = true;
        }
        // CONTINUE_INDEPENDENT_BRANCHES: do not set failFastTriggered so independent branches finish
      }
    };

    // Main bounded-concurrency scheduler loop
    try {
      while (true) {
        const rec = this.store.getExecution(executionId)!;
        if (rec.cancel_requested || rec.status === "CANCELLING" || rec.status === "CANCELLED") {
          break;
        }
        if (rec.pause_requested || stopAfterTriggered) {
          if (runningPromises.size > 0) {
            await Promise.allSettled(Array.from(runningPromises));
          }
          break;
        }

        markDownstreamBlockedOrSkipped(rec);
        this.store.saveExecution(rec);

        if (failFastTriggered || blockedTriggered) {
          if (runningPromises.size > 0) {
            await Promise.allSettled(Array.from(runningPromises));
          }
          break;
        }

        // Find all PENDING nodes whose dependencies are satisfied
        const runnable: WorkflowNode[] = [];
        for (const nodeId of rec.topological_order) {
          if (dispatched.has(nodeId)) continue;
          const ns = rec.node_states[nodeId]!;
          if (ns.status !== "PENDING") continue;
          const deps = Array.from(depsByNode.get(nodeId) ?? []);
          const ready = deps.every((d) => {
            const ds = rec.node_states[d]!.status;
            return ds === "SUCCEEDED" || ds === "SKIPPED";
          });
          if (ready) runnable.push(byId.get(nodeId)!);
        }

        // Dispatch up to bounded `rec.max_concurrency`
        const capacity = Math.max(0, rec.max_concurrency - runningPromises.size);
        const batch = runnable.slice(0, capacity);

        // First persist READY for all nodes in the batch before launching any node
        // so synchronous SKIPPED/CONDITION completions cannot be overwritten by stale `rec`.
        for (const node of batch) {
          dispatched.add(node.id);
          const ns = rec.node_states[node.id]!;
          ns.status = "READY";
          this.store.appendEvent({
            execution_id: executionId,
            job_id: rec.job_id,
            workflow_id: definition.id,
            workflow_version: definition.version,
            node_id: node.id,
            event_type: "NODE_READY",
            detail: `Node "${node.id}" ready; dispatched within concurrency cap=${rec.max_concurrency}`,
          });
        }
        if (batch.length > 0) {
          this.store.saveExecution(rec);
        }

        for (const node of batch) {
          const p = executeNode(node).finally(() => {
            runningPromises.delete(p);
          });
          runningPromises.add(p);
        }

        if (runningPromises.size === 0) {
          // No active work and nothing newly dispatched -> finished!
          break;
        }

        // Wait until at least one in-flight node finishes before scheduling next wave
        await Promise.race(Array.from(runningPromises));
      }
    } finally {
      this.abortControllers.delete(executionId);
      this.activePromises.delete(executionId);
    }

    // Determine authoritative terminal / non-terminal workflow status
    const finalRec = this.store.getExecution(executionId)!;
    if (finalRec.cancel_requested || finalRec.status === "CANCELLED" || finalRec.status === "CANCELLING") {
      // Ensure CANCELLED never morphs into COMPLETED
      finalRec.status = "CANCELLED";
      if (!finalRec.ended_at) finalRec.ended_at = new Date().toISOString();
      finalRec.duration_ms = Date.now() - startWall;
      this.store.saveExecution(finalRec);
      return finalRec;
    }

    if (finalRec.pause_requested || stopAfterTriggered) {
      finalRec.status = "PAUSED";
      finalRec.duration_ms = Date.now() - startWall;
      this.store.saveExecution(finalRec);
      return finalRec;
    }

    const states = Object.values(finalRec.node_states);
    const hasWaiting = waitingTriggered || states.some((s) => s.status === "WAITING");
    const hasBlocked = blockedTriggered || states.some((s) => s.status === "BLOCKED" && s.error_category === "SCIENTIFIC");
    const hasFailed = states.some((s) => s.status === "FAILED");

    let terminalStatus: WorkflowStatus;
    let eventType:
      | "WORKFLOW_COMPLETED"
      | "WORKFLOW_FAILED"
      | "WORKFLOW_BLOCKED"
      | "WORKFLOW_PARTIAL"
      | "WORKFLOW_WAITING";

    if (hasWaiting && !hasFailed && !hasBlocked) {
      terminalStatus = "WAITING";
      eventType = "WORKFLOW_WAITING";
    } else if (hasBlocked) {
      terminalStatus = "BLOCKED";
      eventType = "WORKFLOW_BLOCKED";
      const bNode = states.find((s) => s.status === "BLOCKED");
      finalRec.error_category = bNode?.error_category ?? "SCIENTIFIC";
      finalRec.error_message = bNode?.error_message ?? "Workflow blocked by scientific or validation gate";
    } else if (hasFailed) {
      terminalStatus = partialTriggered ? "PARTIAL" : "FAILED";
      eventType = partialTriggered ? "WORKFLOW_PARTIAL" : "WORKFLOW_FAILED";
      const fNode = states.find((s) => s.status === "FAILED");
      finalRec.error_category = fNode?.error_category ?? "UNKNOWN";
      finalRec.error_message = fNode?.error_message ?? "One or more required workflow nodes failed";
    } else {
      terminalStatus = "COMPLETED";
      eventType = "WORKFLOW_COMPLETED";
    }

    finalRec.status = terminalStatus;
    if (terminalStatus !== "WAITING") {
      finalRec.ended_at = new Date().toISOString();
    }
    finalRec.duration_ms = finalRec.started_at ? Math.max(0, Date.now() - Date.parse(finalRec.started_at)) : Date.now() - startWall;
    this.store.saveExecution(finalRec);

    this.store.appendEvent({
      execution_id: executionId,
      job_id: finalRec.job_id,
      workflow_id: definition.id,
      workflow_version: definition.version,
      node_id: null,
      event_type: eventType,
      detail: `Workflow ${definition.id}@${definition.version} reached status ${terminalStatus} (${finalRec.duration_ms}ms)`,
      error_category: finalRec.error_category,
    });

    return finalRec;
  }

  private persistCheckpoint(rec: WorkflowExecutionRecord, nodeId: string, ns: NodeExecutionState): void {
    const cp: WorkflowCheckpointRecord = {
      checkpoint_id: `wfcp-${Date.now()}-${crypto.randomBytes(2).toString("hex")}`,
      workflow_id: rec.workflow_id,
      workflow_version: rec.workflow_version,
      execution_id: rec.execution_id,
      job_id: rec.job_id,
      node_id: nodeId,
      node_status: ns.status,
      input_artifact_refs: [...ns.input_artifact_ids],
      output_artifact_refs: [...ns.output_artifact_ids],
      config_hash: rec.config_hash,
      attempt_number: ns.current_attempt,
      completed_at: ns.ended_at ?? new Date().toISOString(),
    };
    this.store.saveCheckpoint(cp);
    this.store.appendEvent({
      execution_id: rec.execution_id,
      job_id: rec.job_id,
      workflow_id: rec.workflow_id,
      workflow_version: rec.workflow_version,
      node_id: nodeId,
      event_type: "CHECKPOINT_SAVED",
      detail: `Persisted checkpoint ${cp.checkpoint_id} for node "${nodeId}" (attempt=${cp.attempt_number}, artifacts=${cp.output_artifact_refs.length})`,
    });

    // Integrate directly with M6.1 Job Control Plane checkpoint store!
    if (this.controlPlane) {
      try {
        this.controlPlane.addCheckpoint(rec.job_id, {
          stage: `wf:${nodeId}`,
          status: ns.status === "SUCCEEDED" ? "COMPLETED" : "SKIPPED",
          timestamp: cp.completed_at,
          durationMs: ns.duration_ms,
          artifactIds: cp.output_artifact_refs,
        });
      } catch {
        // Ignore if test job not registered in controlPlane
      }
    }
  }
}
