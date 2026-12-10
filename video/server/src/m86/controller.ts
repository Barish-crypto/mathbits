/**
 * M8.6 — Real-Time Parameter & Experiment Controller
 *
 * Orchestrates live parameter propagation, strict 8-state execution lifecycle,
 * revision-based stale-result rejection, undo/redo parameter history,
 * bounded timelines & snapshots across M8.2, M8.4, and M8.5 engines without duplicating them.
 */
import crypto from "node:crypto";
import { M82_SIMULATION_REGISTRY } from "../m82/registry.js";
import { M82SimulationRuntime } from "../m82/runtime.js";
import { executeM84Algorithm } from "../m84/algorithms.js";
import { runM85ScienceExperiment } from "../m85/scienceEngine.js";
import {
  getM86ModelSummary,
  validateM86ParameterPatch,
} from "./parameterRegistry.js";
import {
  M86_SCHEMA_VERSION,
  VALID_M86_STATE_TRANSITIONS,
  type M86ControllableModelSummary,
  type M86ControllerSession,
  type M86ExecutionState,
  type M86ParameterHistoryEntry,
  type M86SnapshotRecord,
  type M86TimelineEvent,
  type M86UpdateMode,
} from "./types.js";

const MAX_SESSIONS = 128;
const MAX_TIMELINE_EVENTS = 200;
const MAX_PARAM_HISTORY = 80;
const MAX_SNAPSHOTS = 40;

const M82_TOPIC_BY_SIM_ID: Record<string, string> = {
  sim_bitcoin_pow: "Thuật toán Bitcoin",
  sim_cryptographic_sha256: "SHA-256 Cryptography",
  sim_neural_network_ff: "Neural Network",
  sim_genetic_algorithm: "Thuật toán di truyền",
  sim_astar_pathfinding: "Thuật toán A* Pathfinding",
  sim_physics_kinematics: "Physics Kinematics",
};

interface InternalControllerRecord {
  model: M86ControllableModelSummary;
  session: M86ControllerSession;
  m82SessionId?: string;
  undoStack: M86ParameterHistoryEntry[];
  redoStack: M86ParameterHistoryEntry[];
  eventSeq: number;
}

export class M86ExperimentController {
  private readonly sessions = new Map<string, InternalControllerRecord>();
  private readonly m82Runtime = new M82SimulationRuntime();

  private pushTimeline(
    rec: InternalControllerRecord,
    type: M86TimelineEvent["type"],
    summary: string,
    details?: Record<string, unknown>
  ) {
    rec.eventSeq += 1;
    rec.session.timeline.push({
      eventId: `m86-ev-${rec.eventSeq}`,
      sequence: rec.eventSeq,
      timestamp: new Date().toISOString(),
      revisionId: rec.session.activeRevision,
      type,
      executionState: rec.session.executionState,
      summary,
      details,
    });
    if (rec.session.timeline.length > MAX_TIMELINE_EVENTS) {
      rec.session.timeline.splice(0, rec.session.timeline.length - MAX_TIMELINE_EVENTS);
    }
  }

  private transitionState(rec: InternalControllerRecord, next: M86ExecutionState) {
    const cur = rec.session.executionState;
    if (cur === next) return;
    const allowed = VALID_M86_STATE_TRANSITIONS[cur];
    if (!allowed.includes(next)) {
      throw new Error(`Invalid state transition: cannot transition from ${cur} to ${next} (allowed: [${allowed.join(", ")}]).`);
    }
    rec.session.executionState = next;
    rec.session.updatedAt = new Date().toISOString();
  }

  private syncParameterDefs(rec: InternalControllerRecord) {
    for (const p of rec.session.parameters) {
      p.currentValue = rec.session.currentValues[p.id];
    }
    rec.session.canUndo = rec.undoStack.length > 0;
    rec.session.canRedo = rec.redoStack.length > 0;
  }

  private computeUnderlyingModel(
    rec: InternalControllerRecord,
    opts?: { steps?: number; resetM82?: boolean }
  ) {
    const t0 = performance.now();
    const { model, session } = rec;
    const values = session.currentValues;

    if (model.engineSource === "m82_simulation") {
      const simTopic =
        M82_TOPIC_BY_SIM_ID[model.modelId] ??
        Object.values(M82_SIMULATION_REGISTRY).find((s) => s.simulationId === model.modelId)?.displayName ??
        model.displayName;
      const flatParams: Record<string, number | string | boolean> = {};
      for (const [k, v] of Object.entries(values)) {
        if (typeof v === "number" || typeof v === "string" || typeof v === "boolean") {
          flatParams[k] = v;
        }
      }
      if (!rec.m82SessionId || opts?.resetM82) {
        const created = this.m82Runtime.createSession({
          topic: simTopic,
          parameters: flatParams,
          seed: session.seed,
        });
        rec.m82SessionId = created.sessionId;
        const ran =
          opts?.steps && opts.steps > 0
            ? this.m82Runtime.controlSession(rec.m82SessionId, { action: "run_steps", steps: opts.steps })
            : created;
        session.outputs = { ...ran.observableOutputs };
        session.stepIndex = ran.stepIndex;
        session.visualization = {
          engine: "m81_synced_scene",
          sceneId: ran.visualScene.sceneId,
          visualizationType: ran.visualScene.visualizationType,
          nodes: ran.visualScene.objects,
          edges: ran.visualScene.relationships,
          activeConceptIds: [ran.visualScene.conceptId],
          metrics: ran.observableOutputs,
        };
      } else {
        const updated = this.m82Runtime.controlSession(rec.m82SessionId, {
          action: "update_parameters",
          parameters: flatParams,
        });
        const finalM82 =
          opts?.steps && opts.steps > 0
            ? this.m82Runtime.controlSession(rec.m82SessionId, { action: "run_steps", steps: opts.steps })
            : updated;
        session.outputs = { ...finalM82.observableOutputs };
        session.stepIndex = finalM82.stepIndex;
        session.visualization = {
          engine: "m81_synced_scene",
          sceneId: finalM82.visualScene.sceneId,
          visualizationType: finalM82.visualScene.visualizationType,
          nodes: finalM82.visualScene.objects,
          edges: finalM82.visualScene.relationships,
          activeConceptIds: [finalM82.visualScene.conceptId],
          metrics: finalM82.observableOutputs,
        };
      }
    } else if (model.engineSource === "m85_science") {
      const sci = runM85ScienceExperiment(model.modelId, values);
      session.outputs = { ...sci.measurements.values, validationPassed: sci.validation.passed };
      session.stepIndex = sci.timeSeries.length;
      session.visualization = {
        engine: "m85_science_plot",
        chartType: sci.visualization.chartType,
        mode: sci.visualization.mode,
        xLabel: sci.visualization.xLabel,
        yLabel: sci.visualization.yLabel,
        points: sci.visualization.points ?? [],
        equations: sci.equations,
        uncertainty: sci.uncertainty,
      };
    } else {
      const alg = executeM84Algorithm("opt_gradient_descent", values);
      const outObj = (alg.output && typeof alg.output === "object" ? alg.output : { result: alg.output }) as Record<string, unknown>;
      session.outputs = { ...outObj, verified: alg.verified, totalSteps: alg.totalSteps };
      session.stepIndex = alg.totalSteps;
      const pathArr = Array.isArray(outObj.path) ? (outObj.path as Array<{ iter: number; fx: number }>) : [];
      session.visualization = {
        engine: "m84_algorithm_trace",
        chartType: "time_series",
        xLabel: "Iteration",
        yLabel: "f(x)",
        points: pathArr.map((p) => ({ x: p.iter, y: p.fx })),
      };
    }

    session.lastComputeDurationMs = Number((performance.now() - t0).toFixed(3));
    session.lastComputedRevision = session.activeRevision;
    session.updatedAt = new Date().toISOString();
  }

  public createSession(params: {
    modelId: string;
    initialParameters?: Record<string, unknown>;
    updateMode?: M86UpdateMode;
    seed?: number;
  }): M86ControllerSession {
    const model = getM86ModelSummary(params.modelId);
    if (!model) throw new Error(`Unknown M8.6 controllable modelId "${params.modelId}".`);

    if (this.sessions.size >= MAX_SESSIONS) {
      const oldestKey = this.sessions.keys().next().value;
      if (oldestKey) this.sessions.delete(oldestKey);
    }

    const defaults: Record<string, unknown> = {};
    for (const p of model.parameters) defaults[p.id] = p.defaultValue;
    const validation = validateM86ParameterPatch(model, defaults, params.initialParameters ?? {});
    if (!validation.ok) {
      throw new Error(`Invalid initial parameters: ${validation.errors.join(" ")}`);
    }

    const now = new Date().toISOString();
    const sessionId = `m86-ctl-${crypto.randomBytes(5).toString("hex")}`;
    const seed = typeof params.seed === "number" && Number.isFinite(params.seed)
      ? Math.max(1, Math.round(params.seed))
      : typeof validation.merged.seed === "number"
        ? validation.merged.seed
        : 42;

    const session: M86ControllerSession = {
      schemaVersion: M86_SCHEMA_VERSION,
      sessionId,
      modelId: model.modelId,
      modelVersion: model.modelVersion,
      displayName: model.displayName,
      domain: model.domain,
      engineSource: model.engineSource,
      executionState: "IDLE",
      updateMode: params.updateMode ?? "live",
      activeRevision: 1,
      lastComputedRevision: 0,
      staleResultsRejected: 0,
      speedMultiplier: 1,
      seed,
      stepIndex: 0,
      supportsStepBackward: model.supportsStepBackward,
      parameters: structuredClone(model.parameters),
      currentValues: validation.merged,
      pendingValues: null,
      outputs: {},
      visualization: null,
      assumptions: [...model.assumptions],
      limitations: [...model.limitations],
      validationErrors: [],
      lastComputeDurationMs: 0,
      canUndo: false,
      canRedo: false,
      timeline: [],
      snapshots: [],
      createdAt: now,
      updatedAt: now,
    };

    const rec: InternalControllerRecord = {
      model,
      session,
      undoStack: [],
      redoStack: [],
      eventSeq: 0,
    };
    this.syncParameterDefs(rec);
    this.computeUnderlyingModel(rec, { resetM82: true });
    this.pushTimeline(rec, "INITIAL_STATE", `Initialized ${model.displayName} (rev 1).`, { seed });
    this.sessions.set(sessionId, rec);
    return structuredClone(session);
  }

  public getSession(sessionId: string): M86ControllerSession | undefined {
    const rec = this.sessions.get(sessionId);
    return rec ? structuredClone(rec.session) : undefined;
  }

  public disposeSession(sessionId: string): boolean {
    return this.sessions.delete(sessionId);
  }

  /**
   * Real-time parameter update pipeline with validation, dependency resolution, undo history & revision guard.
   */
  public updateParameters(
    sessionId: string,
    patch: Record<string, unknown>,
    options?: { forceApplyNow?: boolean; clientRevision?: number }
  ): M86ControllerSession {
    const rec = this.sessions.get(sessionId);
    if (!rec) throw new Error(`Controller session "${sessionId}" not found.`);

    // Reject stale client update if explicitly older than activeRevision
    if (typeof options?.clientRevision === "number" && options.clientRevision < rec.session.activeRevision) {
      rec.session.staleResultsRejected += 1;
      this.pushTimeline(
        rec,
        "STALE_RESULT_REJECTED",
        `Rejected stale parameter packet (client rev ${options.clientRevision} < active rev ${rec.session.activeRevision}).`
      );
      return structuredClone(rec.session);
    }

    const base = rec.session.pendingValues ?? rec.session.currentValues;
    const validation = validateM86ParameterPatch(rec.model, base, patch);
    if (!validation.ok) {
      rec.session.validationErrors = validation.errors;
      throw new Error(validation.errors.join(" "));
    }
    rec.session.validationErrors = [];

    if (validation.changedKeys.length === 0) {
      return structuredClone(rec.session);
    }

    // Apply-to-run staging mode
    if (rec.session.updateMode === "apply_to_run" && !options?.forceApplyNow) {
      rec.session.pendingValues = validation.merged;
      this.pushTimeline(
        rec,
        "PARAMETERS_STAGED",
        `Staged parameter change(s) [${validation.changedKeys.join(", ")}] for next execution.`,
        { changedKeys: validation.changedKeys }
      );
      return structuredClone(rec.session);
    }

    // Push undo snapshot before mutating
    rec.undoStack.push({
      revisionId: rec.session.activeRevision,
      timestamp: new Date().toISOString(),
      parameters: structuredClone(rec.session.currentValues),
      changedKeys: validation.changedKeys,
    });
    if (rec.undoStack.length > MAX_PARAM_HISTORY) rec.undoStack.shift();
    rec.redoStack = [];

    rec.session.activeRevision += 1;
    rec.session.currentValues = validation.merged;
    rec.session.pendingValues = null;
    if (typeof validation.merged.seed === "number") {
      rec.session.seed = validation.merged.seed;
    }
    this.syncParameterDefs(rec);

    // Recompute immediately on real model
    this.computeUnderlyingModel(rec, { resetM82: validation.requiresReset });
    this.pushTimeline(
      rec,
      "PARAMETER_CHANGED",
      `Updated [${validation.changedKeys.join(", ")}] -> rev ${rec.session.activeRevision} (${rec.session.lastComputeDurationMs}ms).`,
      { changedKeys: validation.changedKeys, requiresReset: validation.requiresReset }
    );
    return structuredClone(rec.session);
  }

  /**
   * Explicit revision commit gate: guarantees outdated asynchronous results can NEVER overwrite newer state.
   */
  public commitRevisionResult(
    sessionId: string,
    resultRevision: number,
    outputs: Record<string, unknown>,
    visualization?: Record<string, unknown>
  ): { accepted: boolean; reason: string; session: M86ControllerSession } {
    const rec = this.sessions.get(sessionId);
    if (!rec) throw new Error(`Controller session "${sessionId}" not found.`);

    if (resultRevision < rec.session.activeRevision) {
      rec.session.staleResultsRejected += 1;
      this.pushTimeline(
        rec,
        "STALE_RESULT_REJECTED",
        `Rejected stale computation result (rev ${resultRevision} < active rev ${rec.session.activeRevision}).`
      );
      return {
        accepted: false,
        reason: `Stale result rev ${resultRevision} rejected because active revision is ${rec.session.activeRevision}.`,
        session: structuredClone(rec.session),
      };
    }

    rec.session.outputs = structuredClone(outputs);
    if (visualization) rec.session.visualization = structuredClone(visualization);
    rec.session.lastComputedRevision = resultRevision;
    rec.session.updatedAt = new Date().toISOString();
    return { accepted: true, reason: `Committed rev ${resultRevision}.`, session: structuredClone(rec.session) };
  }

  /**
   * Execute strict state-machine control commands connected to real model execution.
   */
  public control(
    sessionId: string,
    command: {
      action:
        | "start"
        | "pause"
        | "resume"
        | "stop"
        | "cancel"
        | "reset"
        | "step_forward"
        | "step_backward"
        | "set_speed"
        | "set_seed"
        | "set_update_mode"
        | "restore_defaults"
        | "undo"
        | "redo"
        | "capture_snapshot"
        | "restore_snapshot";
      steps?: number;
      speedMultiplier?: number;
      seed?: number;
      updateMode?: M86UpdateMode;
      label?: string;
      snapshotId?: string;
    }
  ): M86ControllerSession {
    const rec = this.sessions.get(sessionId);
    if (!rec) throw new Error(`Controller session "${sessionId}" not found.`);

    switch (command.action) {
      case "start": {
        this.transitionState(rec, "PREPARING");
        if (rec.session.pendingValues) {
          rec.undoStack.push({
            revisionId: rec.session.activeRevision,
            timestamp: new Date().toISOString(),
            parameters: structuredClone(rec.session.currentValues),
            changedKeys: Object.keys(rec.session.pendingValues),
          });
          rec.session.activeRevision += 1;
          rec.session.currentValues = rec.session.pendingValues;
          rec.session.pendingValues = null;
          this.syncParameterDefs(rec);
        }
        this.transitionState(rec, "RUNNING");
        const stepsToRun = Math.max(1, Math.min(200, Math.round(command.steps ?? (rec.model.engineSource === "m82_simulation" ? 8 : 1))));
        try {
          this.computeUnderlyingModel(rec, { steps: stepsToRun, resetM82: rec.session.stepIndex === 0 });
          this.pushTimeline(rec, "EXECUTION_STARTED", `Executed ${stepsToRun} step(s) on ${rec.model.displayName}.`);
          if (rec.model.engineSource !== "m82_simulation") {
            this.transitionState(rec, "COMPLETED");
            this.pushTimeline(rec, "EXECUTION_COMPLETED", `Completed computation (rev ${rec.session.activeRevision}).`);
          }
        } catch (err) {
          this.transitionState(rec, "FAILED");
          const msg = err instanceof Error ? err.message : String(err);
          rec.session.validationErrors = [msg];
          this.pushTimeline(rec, "EXECUTION_FAILED", msg);
          throw err;
        }
        return structuredClone(rec.session);
      }

      case "pause": {
        this.transitionState(rec, "PAUSED");
        if (rec.m82SessionId) this.m82Runtime.controlSession(rec.m82SessionId, { action: "pause" });
        this.pushTimeline(rec, "EXECUTION_PAUSED", "Execution paused.");
        return structuredClone(rec.session);
      }

      case "resume": {
        this.transitionState(rec, "RUNNING");
        if (rec.m82SessionId) {
          this.m82Runtime.controlSession(rec.m82SessionId, { action: "resume" });
          const next = this.m82Runtime.controlSession(rec.m82SessionId, { action: "step_forward" });
          rec.session.outputs = { ...next.observableOutputs };
          rec.session.stepIndex = next.stepIndex;
        }
        this.pushTimeline(rec, "EXECUTION_RESUMED", "Execution resumed.");
        return structuredClone(rec.session);
      }

      case "stop": {
        this.transitionState(rec, "STOPPING");
        this.transitionState(rec, "IDLE");
        this.pushTimeline(rec, "EXECUTION_STOPPED", "Execution stopped cleanly -> IDLE.");
        return structuredClone(rec.session);
      }

      case "cancel": {
        this.transitionState(rec, "CANCELLED");
        if (rec.m82SessionId) this.m82Runtime.controlSession(rec.m82SessionId, { action: "cancel" });
        rec.session.activeRevision += 1; // Invalidates any in-flight computation
        this.pushTimeline(rec, "EXECUTION_CANCELLED", "Execution cancelled and revision bumped to discard obsolete work.");
        return structuredClone(rec.session);
      }

      case "reset": {
        if (rec.session.executionState === "RUNNING") this.transitionState(rec, "STOPPING");
        this.transitionState(rec, "IDLE");
        rec.session.activeRevision += 1;
        rec.session.stepIndex = 0;
        this.computeUnderlyingModel(rec, { resetM82: true });
        this.pushTimeline(rec, "INITIAL_STATE", "Session reset to initial state.");
        return structuredClone(rec.session);
      }

      case "step_forward": {
        if (rec.session.executionState === "IDLE" || rec.session.executionState === "COMPLETED") {
          this.transitionState(rec, "RUNNING");
        }
        if (rec.model.engineSource === "m82_simulation" && rec.m82SessionId) {
          const next = this.m82Runtime.controlSession(rec.m82SessionId, { action: "step_forward" });
          rec.session.outputs = { ...next.observableOutputs };
          rec.session.stepIndex = next.stepIndex;
          rec.session.visualization = {
            engine: "m81_synced_scene",
            sceneId: next.visualScene.sceneId,
            visualizationType: next.visualScene.visualizationType,
            nodes: next.visualScene.objects,
            edges: next.visualScene.relationships,
            activeConceptIds: [next.visualScene.conceptId],
            metrics: next.observableOutputs,
          };
        } else {
          this.computeUnderlyingModel(rec, { steps: 1 });
        }
        this.pushTimeline(rec, "STEP_EXECUTED", `Stepped forward -> step ${rec.session.stepIndex}.`);
        return structuredClone(rec.session);
      }

      case "step_backward": {
        if (!rec.session.supportsStepBackward || !rec.m82SessionId) {
          throw new Error(`Model "${rec.model.modelId}" does not support step_backward rollback.`);
        }
        const prev = this.m82Runtime.controlSession(rec.m82SessionId, { action: "step_backward" });
        rec.session.outputs = { ...prev.observableOutputs };
        rec.session.stepIndex = prev.stepIndex;
        rec.session.visualization = {
          engine: "m81_synced_scene",
          sceneId: prev.visualScene.sceneId,
          visualizationType: prev.visualScene.visualizationType,
          nodes: prev.visualScene.objects,
          edges: prev.visualScene.relationships,
          activeConceptIds: [prev.visualScene.conceptId],
          metrics: prev.observableOutputs,
        };
        this.pushTimeline(rec, "STEP_EXECUTED", `Stepped backward -> step ${rec.session.stepIndex}.`);
        return structuredClone(rec.session);
      }

      case "set_speed": {
        const sp = Number(command.speedMultiplier);
        if (!Number.isFinite(sp) || sp < 0.25 || sp > 8) {
          throw new Error("speedMultiplier must be between 0.25 and 8.");
        }
        rec.session.speedMultiplier = sp;
        return structuredClone(rec.session);
      }

      case "set_seed": {
        const s = Math.round(Number(command.seed));
        if (!Number.isFinite(s) || s < 1 || s > 999999) {
          throw new Error("Random seed must be an integer between 1 and 999999.");
        }
        rec.session.seed = s;
        if ("seed" in rec.session.currentValues) {
          return this.updateParameters(sessionId, { seed: s }, { forceApplyNow: true });
        }
        rec.session.activeRevision += 1;
        this.computeUnderlyingModel(rec, { resetM82: true });
        return structuredClone(rec.session);
      }

      case "set_update_mode": {
        if (command.updateMode !== "live" && command.updateMode !== "apply_to_run") {
          throw new Error("updateMode must be 'live' or 'apply_to_run'.");
        }
        rec.session.updateMode = command.updateMode;
        return structuredClone(rec.session);
      }

      case "restore_defaults": {
        const defaults: Record<string, unknown> = {};
        for (const p of rec.model.parameters) defaults[p.id] = p.defaultValue;
        const updated = this.updateParameters(sessionId, defaults, { forceApplyNow: true });
        this.pushTimeline(rec, "DEFAULTS_RESTORED", "Restored all parameters to model schema defaults.");
        return structuredClone(rec.session);
      }

      case "undo": {
        const prev = rec.undoStack.pop();
        if (!prev) throw new Error("Nothing to undo in parameter history.");
        rec.redoStack.push({
          revisionId: rec.session.activeRevision,
          timestamp: new Date().toISOString(),
          parameters: structuredClone(rec.session.currentValues),
          changedKeys: prev.changedKeys,
        });
        rec.session.activeRevision += 1;
        rec.session.currentValues = prev.parameters;
        rec.session.pendingValues = null;
        this.syncParameterDefs(rec);
        this.computeUnderlyingModel(rec, { resetM82: true });
        this.pushTimeline(rec, "UNDO_PARAMETER", `Undid parameter change -> rev ${rec.session.activeRevision}.`);
        return structuredClone(rec.session);
      }

      case "redo": {
        const next = rec.redoStack.pop();
        if (!next) throw new Error("Nothing to redo in parameter history.");
        rec.undoStack.push({
          revisionId: rec.session.activeRevision,
          timestamp: new Date().toISOString(),
          parameters: structuredClone(rec.session.currentValues),
          changedKeys: next.changedKeys,
        });
        rec.session.activeRevision += 1;
        rec.session.currentValues = next.parameters;
        rec.session.pendingValues = null;
        this.syncParameterDefs(rec);
        this.computeUnderlyingModel(rec, { resetM82: true });
        this.pushTimeline(rec, "REDO_PARAMETER", `Redid parameter change -> rev ${rec.session.activeRevision}.`);
        return structuredClone(rec.session);
      }

      case "capture_snapshot": {
        const canExact = rec.model.engineSource !== "m82_simulation" || rec.session.stepIndex === 0;
        const snap: M86SnapshotRecord = {
          snapshotId: `m86-snap-${crypto.randomBytes(4).toString("hex")}`,
          label: command.label?.trim() || `Snapshot rev ${rec.session.activeRevision}`,
          capturedAt: new Date().toISOString(),
          revisionId: rec.session.activeRevision,
          executionState: rec.session.executionState,
          stepIndex: rec.session.stepIndex,
          parameters: structuredClone(rec.session.currentValues),
          outputs: structuredClone(rec.session.outputs),
          canExactRollback: canExact,
          rollbackLimitationNote: canExact
            ? "Deterministic parameter-driven recomputation reproduces state identically."
            : "Restoring replays from step 0 with captured parameters & seed; mid-stream live step buffers are recomputed rather than memory-dumped.",
        };
        rec.session.snapshots.push(snap);
        if (rec.session.snapshots.length > MAX_SNAPSHOTS) rec.session.snapshots.shift();
        this.pushTimeline(rec, "SNAPSHOT_CAPTURED", `Captured snapshot "${snap.label}" (${snap.snapshotId}).`);
        return structuredClone(rec.session);
      }

      case "restore_snapshot": {
        const snap = rec.session.snapshots.find((s) => s.snapshotId === command.snapshotId);
        if (!snap) throw new Error(`Snapshot "${command.snapshotId}" not found.`);
        rec.session.activeRevision += 1;
        rec.session.currentValues = structuredClone(snap.parameters);
        rec.session.pendingValues = null;
        this.syncParameterDefs(rec);
        this.computeUnderlyingModel(rec, { resetM82: true, steps: snap.stepIndex > 0 && rec.model.engineSource === "m82_simulation" ? snap.stepIndex : undefined });
        this.pushTimeline(rec, "SNAPSHOT_RESTORED", `Restored snapshot "${snap.label}" (${snap.rollbackLimitationNote}).`);
        return structuredClone(rec.session);
      }
    }
  }
}

let sharedController: M86ExperimentController | null = null;
export function getSharedM86Controller(): M86ExperimentController {
  if (!sharedController) sharedController = new M86ExperimentController();
  return sharedController;
}
