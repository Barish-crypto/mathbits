/**
 * M8.9 — Real Per-Scene M8.2 Simulation State Progression
 *
 * Reuses deterministic M8.2 simulation engines (`evaluateBitcoinPow`, `stepBitcoinPow`,
 * `evaluateNeuralSim`, `stepNeuralSim`, `initAStarSim`, `stepAStarSim`) so each scene
 * in a rendered MP4 displays genuine advancing computational states rather than static t=0 values.
 *
 * ZERO fabricated outputs — every nonce, SHA-256 digest, MSE loss, and A* cell comes
 * directly from real deterministic execution.
 */
import type { M87ComposedExperience } from "../m87/types.js";
import {
  evaluateBitcoinPow,
  evaluateNeuralSim,
  initAStarSim,
  stepAStarSim,
  stepBitcoinPow,
  stepNeuralSim,
  type AStarSimState,
  type BitcoinSimState,
  type NeuralSimState,
} from "../m82/engines.js";

export interface SceneSimulationSnapshot {
  sceneIndex: number;
  modelId: string;
  outputs: Record<string, unknown>;
  astarGrid?: {
    gridSize: number;
    start: { x: number; y: number };
    goal: { x: number; y: number };
    obstacles: string[];
    openSet: string[];
    closedSet: string[];
    reconstructedPath: string[];
    currentNode: string | null;
    searchStatus: string;
  };
}

function sampleIndices(totalSteps: number, sceneCount: number): number[] {
  if (sceneCount <= 1) return [Math.max(0, totalSteps - 1)];
  const out: number[] = [];
  for (let i = 0; i < sceneCount; i++) {
    const ratio = i / (sceneCount - 1);
    out.push(Math.min(totalSteps - 1, Math.round(ratio * (totalSteps - 1))));
  }
  return out;
}

function buildBitcoinSnapshots(
  baseParams: Record<string, number | string | boolean>,
  sceneCount: number
): SceneSimulationSnapshot[] {
  const difficultyZeros = Math.max(1, Math.min(3, Math.round(Number(baseParams.difficultyZeros ?? 2))));
  const initParams: Record<string, number | string | boolean> = {
    ...baseParams,
    nonce: 0,
    difficultyZeros,
  };

  let cur: BitcoinSimState = evaluateBitcoinPow(initParams, null);
  let curParams = initParams;
  const states: BitcoinSimState[] = [cur];

  // Run real NIST FIPS 180-4 double-SHA-256 search until a valid PoW block is genuinely found
  const maxAttempts = 2000;
  for (let step = 1; step <= maxAttempts && !cur.isValidBlock; step++) {
    const res = stepBitcoinPow(cur, curParams, step, step * 3);
    cur = res.nextState;
    curParams = res.updatedParams;
    states.push(cur);
  }

  const picks = sampleIndices(states.length, sceneCount);
  // Ensure Scene 0 shows initial nonce=0 (invalid) and final scene shows the real discovered valid block (if found)
  picks[0] = 0;
  picks[picks.length - 1] = states.length - 1;

  return picks.map((idx, sceneIndex) => {
    const st = states[idx]!;
    return {
      sceneIndex,
      modelId: "sim_bitcoin_pow",
      outputs: {
        nonce: st.nonce,
        doubleSha256: st.doubleSha256,
        leadingZeros: st.leadingZeros,
        isValidBlock: st.isValidBlock,
        avalancheBitsChanged: st.avalancheBitsChanged,
      },
    };
  });
}

function buildNeuralSnapshots(
  baseParams: Record<string, number | string | boolean>,
  sceneCount: number
): SceneSimulationSnapshot[] {
  let curParams: Record<string, number | string | boolean> = {
    ...baseParams,
    learningRate: Number(baseParams.learningRate ?? 0.45),
    enableTrainingStep: true,
  };
  let cur: NeuralSimState = evaluateNeuralSim(curParams, 0, []);
  const states: NeuralSimState[] = [cur];

  const totalEpochs = 24;
  for (let step = 1; step <= totalEpochs; step++) {
    const res = stepNeuralSim(cur, curParams, step, step * 3);
    cur = res.nextState;
    curParams = res.updatedParams;
    states.push(cur);
  }

  const picks = sampleIndices(states.length, sceneCount);
  picks[0] = 0;
  picks[picks.length - 1] = states.length - 1;

  return picks.map((idx, sceneIndex) => {
    const st = states[idx]!;
    return {
      sceneIndex,
      modelId: "sim_neural_network_ff",
      outputs: {
        epoch: st.epoch,
        z1_0: st.z1[0],
        a1_0: st.a1[0],
        yHat: st.yHat,
        mseLoss: st.mseLoss,
      },
    };
  });
}

function buildAStarSnapshots(
  baseParams: Record<string, number | string | boolean>,
  sceneCount: number
): SceneSimulationSnapshot[] {
  const initParams: Record<string, number | string | boolean> = {
    ...baseParams,
  };
  let cur: AStarSimState = initAStarSim(initParams);
  let curParams = initParams;
  const states: AStarSimState[] = [cur];

  const maxSteps = 80;
  for (let step = 1; step <= maxSteps && cur.searchStatus === "searching"; step++) {
    const res = stepAStarSim(cur, curParams, step, step * 3);
    cur = res.nextState;
    curParams = res.updatedParams;
    states.push(cur);
    if (res.done) break;
  }

  // Pick early (at least step 3 so frontier is visible), mid, and final goal-found state
  const picks = sampleIndices(states.length, sceneCount);
  if (states.length > 4) {
    picks[0] = Math.min(3, states.length - 1);
  }
  picks[picks.length - 1] = states.length - 1;

  return picks.map((idx, sceneIndex) => {
    const st = states[idx]!;
    return {
      sceneIndex,
      modelId: "sim_astar_pathfinding",
      outputs: {
        searchStatus: st.searchStatus,
        openSetCount: st.openSet.length,
        closedSetCount: st.closedSet.length,
        pathLength: st.reconstructedPath.length,
        currentNode: st.currentNode ?? "-",
      },
      astarGrid: {
        gridSize: st.gridSize,
        start: st.start,
        goal: st.goal,
        obstacles: st.obstacles,
        openSet: st.openSet,
        closedSet: st.closedSet,
        reconstructedPath: st.reconstructedPath,
        currentNode: st.currentNode,
        searchStatus: st.searchStatus,
      },
    };
  });
}

/**
 * Computes real per-scene simulation states for M8.2-backed experiences.
 * Returns null for non-M8.2 domains (caller falls back to static controller outputs).
 */
export function buildSceneSimulationSnapshots(
  experience: M87ComposedExperience,
  totalScenes: number
): SceneSimulationSnapshot[] | null {
  const activeSess = experience.activeControllerSessionId
    ? experience.controllerSessions[experience.activeControllerSessionId]
    : Object.values(experience.controllerSessions)[0];

  const modelId = activeSess?.modelId ?? "";
  const baseParams = (activeSess?.parameters ?? {}) as Record<string, number | string | boolean>;
  const count = Math.max(1, totalScenes);

  if (modelId === "sim_bitcoin_pow") {
    return buildBitcoinSnapshots(baseParams, count);
  }
  if (modelId === "sim_neural_network_ff") {
    return buildNeuralSnapshots(baseParams, count);
  }
  if (modelId === "sim_astar_pathfinding") {
    return buildAStarSnapshots(baseParams, count);
  }
  return null;
}
