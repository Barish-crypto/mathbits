/**
 * M8.2 — Deterministic Interactive Simulation Runtime
 *
 * Supports: Initialize, Execute (bounded), Pause, Resume, Cancel, Reset,
 * Step Forward, Step Backward, Parameter Updates, Replay, and Visual Sync with M8.1.
 */
import crypto from "node:crypto";
import { buildCanonicalSemanticContext } from "../m81/semanticAdapter.js";
import type { M81SemanticContext } from "../m81/types.js";
import {
  evaluateBitcoinPow,
  evaluateNeuralSim,
  initAStarSim,
  initGeneticSim,
  initKinematicsSim,
  stepAStarSim,
  stepBitcoinPow,
  stepGeneticSim,
  stepKinematicsSim,
  stepNeuralSim,
  validateAndCoerceParameters,
  type AStarSimState,
  type BitcoinSimState,
  type GeneticSimState,
  type KinematicsSimState,
  type NeuralSimState,
} from "./engines.js";
import { selectSimulationBySemanticContext } from "./registry.js";
import { syncSimulationStateToM81Scene } from "./visualSync.js";
import { validateM82Simulation } from "./validator.js";
import {
  M82_SCHEMA_VERSION,
  type M82ControlCommand,
  type M82SimulationDefinition,
  type M82SimulationSession,
  type M82StateTransition,
} from "./types.js";

const MAX_SESSIONS = 128;
const HARD_MAX_STEPS = 500;
const MAX_TRANSITIONS_RETAINED = 300;

interface SessionSnapshot {
  stepIndex: number;
  parameters: Record<string, number | string | boolean>;
  state: Record<string, unknown>;
}

interface InternalSessionRecord {
  definition: M82SimulationDefinition;
  initialParameters: Record<string, number | string | boolean>;
  history: SessionSnapshot[];
  session: M82SimulationSession;
}

function extractObservableOutputs(
  def: M82SimulationDefinition,
  state: Record<string, unknown>
): Record<string, string | number | boolean> {
  switch (def.executableEngineKey) {
    case "bitcoin_pow": {
      const b = state as unknown as BitcoinSimState;
      return {
        nonce: b.nonce,
        doubleSha256: b.doubleSha256,
        leadingZeros: b.leadingZeros,
        isValidBlock: b.isValidBlock,
        avalancheBitsChanged: b.avalancheBitsChanged,
        attemptsChecked: b.attemptsChecked,
        statusText: b.statusText,
      };
    }
    case "neural_network": {
      const n = state as unknown as NeuralSimState;
      return {
        epoch: n.epoch,
        z1_0: n.z1[0],
        a1_0: n.a1[0],
        zOut: n.zOut,
        yHat: n.yHat,
        mseLoss: n.mseLoss,
        w11: n.w11,
        wo1: n.wo1,
      };
    }
    case "genetic_algorithm": {
      const g = state as unknown as GeneticSimState;
      return {
        generation: g.generation,
        bestFitness: g.bestFitness,
        averageFitness: g.averageFitness,
        bestBits: g.bestBits,
        mutationsApplied: g.mutationsApplied,
      };
    }
    case "a_star_pathfinding": {
      const a = state as unknown as AStarSimState;
      return {
        searchStatus: a.searchStatus,
        openSetCount: a.openSet.length,
        closedSetCount: a.closedSet.length,
        currentNode: a.currentNode ?? "none",
        pathLength: Math.max(0, a.reconstructedPath.length - 1),
        pathCost: a.pathCost,
      };
    }
    default: {
      const k = state as unknown as KinematicsSimState;
      return {
        time: k.time,
        position: k.position,
        velocity: k.velocity,
        acceleration: k.acceleration,
        kineticEnergy: k.kineticEnergy,
      };
    }
  }
}

function buildNextStatePreview(def: M82SimulationDefinition, state: Record<string, unknown>): string {
  switch (def.executableEngineKey) {
    case "bitcoin_pow": {
      const b = state as unknown as BitcoinSimState;
      return b.isValidBlock
        ? `Valid block already found at Nonce ${b.nonce} (${b.doubleSha256.slice(0, 12)}…).`
        : `Next step tests Nonce ${b.nonce + 1} with double SHA-256 against target "${b.targetPrefix}…".`;
    }
    case "neural_network": {
      const n = state as unknown as NeuralSimState;
      return n.enableTrainingStep
        ? `Next step applies gradient descent (eta=${n.learningRate}) to reduce MSE loss (${n.mseLoss.toFixed(5)}).`
        : `Next step re-evaluates forward pass at Epoch ${n.epoch + 1}.`;
    }
    case "genetic_algorithm": {
      const g = state as unknown as GeneticSimState;
      return g.bestFitness >= 100
        ? `Optimal solution (${g.bestBits}) reached with 100% fitness.`
        : `Next step evolves Generation ${g.generation + 1} using ${g.selectionStrategy}, crossover (${g.crossoverRate}), mutation (${g.mutationRate}).`;
    }
    case "a_star_pathfinding": {
      const a = state as unknown as AStarSimState;
      return a.searchStatus === "path_found"
        ? `Optimal path found (${a.reconstructedPath.length - 1} steps).`
        : a.searchStatus === "unreachable"
          ? "Goal is unreachable due to obstacles."
          : `Next step expands lowest-f node from Open Set (${a.openSet.length} candidates).`;
    }
    default: {
      const k = state as unknown as KinematicsSimState;
      return `Next step integrates motion to t = ${(k.time + k.dt).toFixed(2)}s.`;
    }
  }
}

function initEngineState(
  def: M82SimulationDefinition,
  params: Record<string, number | string | boolean>
): Record<string, unknown> {
  switch (def.executableEngineKey) {
    case "bitcoin_pow":
      return evaluateBitcoinPow(params, null) as unknown as Record<string, unknown>;
    case "neural_network":
      return evaluateNeuralSim(params, 0) as unknown as Record<string, unknown>;
    case "genetic_algorithm":
      return initGeneticSim(params) as unknown as Record<string, unknown>;
    case "a_star_pathfinding":
      return initAStarSim(params) as unknown as Record<string, unknown>;
    default:
      return initKinematicsSim(params) as unknown as Record<string, unknown>;
  }
}

function executeSingleEngineStep(
  def: M82SimulationDefinition,
  prevState: Record<string, unknown>,
  params: Record<string, number | string | boolean>,
  nextStepIndex: number,
  transitionBase: number
): {
  nextState: Record<string, unknown>;
  updatedParams: Record<string, number | string | boolean>;
  transitions: M82StateTransition[];
  done: boolean;
} {
  switch (def.executableEngineKey) {
    case "bitcoin_pow": {
      const res = stepBitcoinPow(prevState as unknown as BitcoinSimState, params, nextStepIndex, transitionBase);
      return { ...res, nextState: res.nextState as unknown as Record<string, unknown> };
    }
    case "neural_network": {
      const res = stepNeuralSim(prevState as unknown as NeuralSimState, params, nextStepIndex, transitionBase);
      return { ...res, nextState: res.nextState as unknown as Record<string, unknown> };
    }
    case "genetic_algorithm": {
      const res = stepGeneticSim(prevState as unknown as GeneticSimState, params, nextStepIndex, transitionBase);
      return { ...res, nextState: res.nextState as unknown as Record<string, unknown> };
    }
    case "a_star_pathfinding": {
      const res = stepAStarSim(prevState as unknown as AStarSimState, params, nextStepIndex, transitionBase);
      return { ...res, nextState: res.nextState as unknown as Record<string, unknown> };
    }
    default: {
      const res = stepKinematicsSim(prevState as unknown as KinematicsSimState, params, nextStepIndex, transitionBase);
      return { ...res, nextState: res.nextState as unknown as Record<string, unknown> };
    }
  }
}

export class M82SimulationRuntime {
  private readonly sessions = new Map<string, InternalSessionRecord>();

  public createSession(opts: {
    topic: string;
    parameters?: Record<string, number | string | boolean>;
    seed?: number;
    maxSteps?: number;
    speedMs?: number;
    semanticContext?: Partial<M81SemanticContext>;
  }): M82SimulationSession {
    const t0 = performance.now();
    const semanticContext = buildCanonicalSemanticContext(opts.topic, opts.semanticContext);
    const def = selectSimulationBySemanticContext(semanticContext);

    const supplied = { ...(opts.parameters ?? {}) };
    if (opts.seed !== undefined && def.parameters.some((p) => p.key === "seed")) {
      supplied.seed = opts.seed;
    }
    const { params, errors } = validateAndCoerceParameters(def.parameters, supplied);
    const seed = Math.max(1, Math.round(Number(params.seed ?? opts.seed ?? 42)));
    const maxSteps = Math.max(1, Math.min(HARD_MAX_STEPS, Math.round(Number(opts.maxSteps ?? 120))));
    const speedMs = Math.max(50, Math.min(3000, Math.round(Number(opts.speedMs ?? 450))));

    const initialState = initEngineState(def, params);
    const visualScene = syncSimulationStateToM81Scene(def, semanticContext, initialState);
    const validation = validateM82Simulation({
      definition: def,
      semantic: semanticContext,
      currentState: initialState,
      visualScene,
      parameterErrors: errors,
    });

    const sessionId = `m82-sim-${crypto.randomBytes(6).toString("hex")}`;
    const initTransition: M82StateTransition = {
      transitionIndex: 0,
      stepIndex: 0,
      timestampMs: Date.now(),
      phase: "initialize",
      title: `Initialized ${def.displayName}`,
      conceptId: def.conceptIds[0] ?? semanticContext.normalizedConceptId,
      description: `Initialized deterministic simulation from canonical M7.9/M8.1 semantic context (${semanticContext.normalizedConceptId}).`,
      changedObjectIds: visualScene.objects.map((o) => o.id),
      beforeSummary: {},
      afterSummary: extractObservableOutputs(def, initialState),
      stateSnapshot: initialState,
    };

    const session: M82SimulationSession = {
      schemaVersion: M82_SCHEMA_VERSION,
      sessionId,
      simulationId: def.simulationId,
      simulationType: def.simulationType,
      topic: semanticContext.originalTopic,
      semanticContext,
      status: validation.passed ? "IDLE" : "ERROR",
      stepIndex: 0,
      maxSteps,
      speedMs,
      seed,
      parameters: params,
      parameterDefinitions: def.parameters,
      currentState: initialState,
      previousState: null,
      nextStatePreview: buildNextStatePreview(def, initialState),
      observableOutputs: extractObservableOutputs(def, initialState),
      transitions: [initTransition],
      visualScene,
      validation,
      durationMs: Number((performance.now() - t0).toFixed(3)),
      simplifiedEducationalNotice: def.simplifiedEducationalNotice,
      errorMessage: validation.passed ? undefined : validation.summary,
      reusedModules: [
        "m8.1_interactive_visualization_engine",
        "m8.1_semantic_adapter",
        "m7.9_semantic_validation_gates",
        "m7.10_autonomous_production_intelligence",
        "m6.9_api_v1_router",
        "skill_15_supreme_ai_orchestrator",
      ],
    };

    if (this.sessions.size >= MAX_SESSIONS) {
      const oldest = this.sessions.keys().next().value;
      if (oldest) this.sessions.delete(oldest);
    }

    this.sessions.set(sessionId, {
      definition: def,
      initialParameters: { ...params },
      history: [{ stepIndex: 0, parameters: { ...params }, state: structuredClone(initialState) }],
      session,
    });

    return structuredClone(session);
  }

  public getSession(sessionId: string): M82SimulationSession | null {
    const rec = this.sessions.get(sessionId);
    return rec ? structuredClone(rec.session) : null;
  }

  public controlSession(sessionId: string, command: M82ControlCommand): M82SimulationSession {
    const rec = this.sessions.get(sessionId);
    if (!rec) {
      throw new Error(`Simulation session "${sessionId}" not found.`);
    }
    const t0 = performance.now();
    const { definition: def } = rec;
    const s = rec.session;

    if (command.action === "pause") {
      if (s.status === "RUNNING" || s.status === "IDLE") s.status = "PAUSED";
      s.durationMs = Number((performance.now() - t0).toFixed(3));
      return structuredClone(s);
    }

    if (command.action === "resume") {
      if (s.status === "PAUSED") s.status = "RUNNING";
      s.durationMs = Number((performance.now() - t0).toFixed(3));
      return structuredClone(s);
    }

    if (command.action === "cancel") {
      s.status = "CANCELLED";
      s.durationMs = Number((performance.now() - t0).toFixed(3));
      return structuredClone(s);
    }

    if (command.action === "set_speed" && command.speedMs !== undefined) {
      s.speedMs = Math.max(50, Math.min(3000, Math.round(Number(command.speedMs))));
      s.durationMs = Number((performance.now() - t0).toFixed(3));
      return structuredClone(s);
    }

    if (command.action === "reset") {
      const freshState = initEngineState(def, rec.initialParameters);
      const visualScene = syncSimulationStateToM81Scene(def, s.semanticContext, freshState);
      const validation = validateM82Simulation({
        definition: def,
        semantic: s.semanticContext,
        currentState: freshState,
        visualScene,
      });
      s.parameters = { ...rec.initialParameters };
      s.stepIndex = 0;
      s.status = validation.passed ? "IDLE" : "ERROR";
      s.previousState = null;
      s.currentState = freshState;
      s.observableOutputs = extractObservableOutputs(def, freshState);
      s.nextStatePreview = buildNextStatePreview(def, freshState);
      s.visualScene = visualScene;
      s.validation = validation;
      s.transitions = [
        {
          transitionIndex: 0,
          stepIndex: 0,
          timestampMs: Date.now(),
          phase: "reset",
          title: `Reset ${def.displayName}`,
          conceptId: def.conceptIds[0] ?? s.semanticContext.normalizedConceptId,
          description: "Reset simulation parameters and state to initial snapshot.",
          changedObjectIds: visualScene.objects.map((o) => o.id),
          beforeSummary: {},
          afterSummary: s.observableOutputs,
          stateSnapshot: freshState,
        },
      ];
      rec.history = [{ stepIndex: 0, parameters: { ...rec.initialParameters }, state: structuredClone(freshState) }];
      s.durationMs = Number((performance.now() - t0).toFixed(3));
      return structuredClone(s);
    }

    if (command.action === "update_parameters") {
      const merged = { ...s.parameters, ...(command.parameters ?? {}) };
      const { params, errors } = validateAndCoerceParameters(def.parameters, merged);
      const prevSnapshot = s.visualScene.afterSnapshot;
      const prevState = structuredClone(s.currentState);

      let nextState: Record<string, unknown>;
      if (def.executableEngineKey === "bitcoin_pow") {
        nextState = evaluateBitcoinPow(params, prevState as unknown as BitcoinSimState) as unknown as Record<string, unknown>;
      } else if (def.executableEngineKey === "neural_network") {
        const curEpoch = (prevState as unknown as NeuralSimState).epoch ?? 0;
        const curHist = (prevState as unknown as NeuralSimState).lossHistory ?? [];
        nextState = evaluateNeuralSim(params, curEpoch, curHist) as unknown as Record<string, unknown>;
      } else {
        // For GA / A* / Kinematics, updating structural parameters re-initializes cleanly at step 0
        nextState = initEngineState(def, params);
        s.stepIndex = 0;
        rec.history = [{ stepIndex: 0, parameters: { ...params }, state: structuredClone(nextState) }];
      }

      const visualScene = syncSimulationStateToM81Scene(def, s.semanticContext, nextState, prevSnapshot);
      const validation = validateM82Simulation({
        definition: def,
        semantic: s.semanticContext,
        currentState: nextState,
        visualScene,
        parameterErrors: errors,
      });

      s.parameters = params;
      s.previousState = prevState;
      s.currentState = nextState;
      s.observableOutputs = extractObservableOutputs(def, nextState);
      s.nextStatePreview = buildNextStatePreview(def, nextState);
      s.visualScene = visualScene;
      s.validation = validation;
      s.status = validation.passed ? "PAUSED" : "ERROR";
      s.errorMessage = errors.length > 0 ? errors.join(" ") : validation.passed ? undefined : validation.summary;

      const tIdx = s.transitions.length;
      s.transitions = [
        ...s.transitions.slice(-(MAX_TRANSITIONS_RETAINED - 1)),
        {
          transitionIndex: tIdx,
          stepIndex: s.stepIndex,
          timestampMs: Date.now(),
          phase: "parameter_update",
          title: `Updated Parameters (${Object.keys(command.parameters ?? {}).join(", ") || "none"})`,
          conceptId: def.parameters.find((p) => Object.keys(command.parameters ?? {}).includes(p.key))?.conceptId ?? def.conceptIds[0] ?? "parameter",
          description: `Parameter change recomputed underlying simulation state immediately.`,
          changedObjectIds: visualScene.objects.map((o) => o.id),
          beforeSummary: extractObservableOutputs(def, prevState),
          afterSummary: s.observableOutputs,
          stateSnapshot: nextState,
        },
      ];
      s.durationMs = Number((performance.now() - t0).toFixed(3));
      return structuredClone(s);
    }

    if (command.action === "step_backward") {
      if (rec.history.length > 1) {
        rec.history.pop();
        const prev = rec.history[rec.history.length - 1]!;
        const beforeSnap = s.visualScene.afterSnapshot;
        s.previousState = structuredClone(s.currentState);
        s.currentState = structuredClone(prev.state);
        s.parameters = { ...prev.parameters };
        s.stepIndex = prev.stepIndex;
        s.status = "PAUSED";
        s.observableOutputs = extractObservableOutputs(def, s.currentState);
        s.nextStatePreview = buildNextStatePreview(def, s.currentState);
        s.visualScene = syncSimulationStateToM81Scene(def, s.semanticContext, s.currentState, beforeSnap);
        s.validation = validateM82Simulation({
          definition: def,
          semantic: s.semanticContext,
          currentState: s.currentState,
          visualScene: s.visualScene,
        });
      }
      s.durationMs = Number((performance.now() - t0).toFixed(3));
      return structuredClone(s);
    }

    if (command.action === "replay") {
      const targetIdx = Math.max(0, Math.min(rec.history.length - 1, Math.round(Number(command.replayToStep ?? 0))));
      const snap = rec.history[targetIdx]!;
      const beforeSnap = s.visualScene.afterSnapshot;
      s.previousState = structuredClone(s.currentState);
      s.currentState = structuredClone(snap.state);
      s.parameters = { ...snap.parameters };
      s.stepIndex = snap.stepIndex;
      s.status = "PAUSED";
      s.observableOutputs = extractObservableOutputs(def, s.currentState);
      s.nextStatePreview = buildNextStatePreview(def, s.currentState);
      s.visualScene = syncSimulationStateToM81Scene(def, s.semanticContext, s.currentState, beforeSnap);
      s.validation = validateM82Simulation({
        definition: def,
        semantic: s.semanticContext,
        currentState: s.currentState,
        visualScene: s.visualScene,
      });
      s.durationMs = Number((performance.now() - t0).toFixed(3));
      return structuredClone(s);
    }

    if (command.action === "step_forward" || command.action === "run_steps") {
      if (!s.validation.passed) {
        s.status = "ERROR";
        s.durationMs = Number((performance.now() - t0).toFixed(3));
        return structuredClone(s);
      }

      const requestedSteps = command.action === "step_forward" ? 1 : Math.max(1, Math.round(Number(command.steps ?? 10)));
      const bitcoinCap =
        def.executableEngineKey === "bitcoin_pow"
          ? Math.max(1, Math.min(10000, Number(s.parameters.miningAttemptLimit ?? 1000)))
          : HARD_MAX_STEPS;
      const effectiveSteps = Math.min(requestedSteps, bitcoinCap);

      let done = false;
      let prevSnapshot = s.visualScene.afterSnapshot;

      for (let i = 0; i < effectiveSteps; i++) {
        if (s.status === "CANCELLED") break;
        const nextStep = s.stepIndex + 1;
        const beforeState = structuredClone(s.currentState);
        const stepResult = executeSingleEngineStep(
          def,
          s.currentState,
          s.parameters,
          nextStep,
          s.transitions.length
        );
        s.previousState = beforeState;
        s.currentState = stepResult.nextState;
        s.parameters = stepResult.updatedParams;
        s.stepIndex = nextStep;
        done = stepResult.done;

        // Retain bounded transitions & history to avoid memory leaks on large Bitcoin runs
        if (effectiveSteps <= 25 || i === 0 || i === effectiveSteps - 1 || done) {
          s.transitions = [...s.transitions, ...stepResult.transitions].slice(-MAX_TRANSITIONS_RETAINED);
          rec.history.push({
            stepIndex: nextStep,
            parameters: { ...s.parameters },
            state: structuredClone(s.currentState),
          });
          if (rec.history.length > 200) rec.history.shift();
        }
        if (done) break;
      }

      const visualScene = syncSimulationStateToM81Scene(def, s.semanticContext, s.currentState, prevSnapshot);
      const validation = validateM82Simulation({
        definition: def,
        semantic: s.semanticContext,
        currentState: s.currentState,
        visualScene,
      });

      s.visualScene = visualScene;
      s.validation = validation;
      s.observableOutputs = extractObservableOutputs(def, s.currentState);
      s.nextStatePreview = buildNextStatePreview(def, s.currentState);
      s.status = !validation.passed ? "ERROR" : done ? "COMPLETED" : "PAUSED";
      s.durationMs = Number((performance.now() - t0).toFixed(3));
      return structuredClone(s);
    }

    return structuredClone(s);
  }

  public getSessionCount(): number {
    return this.sessions.size;
  }
}

let sharedRuntime: M82SimulationRuntime | null = null;
export function getSharedM82Runtime(): M82SimulationRuntime {
  if (!sharedRuntime) sharedRuntime = new M82SimulationRuntime();
  return sharedRuntime;
}
