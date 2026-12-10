/**
 * M8.2 — M8.1 Visual Synchronization Layer
 *
 * Translates live M8.2 simulation runtime state directly into an M8.1 M81SceneGraph
 * so the rendered interactive visual ALWAYS matches the actual underlying computation.
 */
import { buildM81SceneGraph } from "../m81/sceneBuilder.js";
import type { M81SceneGraph, M81SemanticContext } from "../m81/types.js";
import type {
  AStarSimState,
  BitcoinSimState,
  GeneticSimState,
  KinematicsSimState,
  NeuralSimState,
} from "./engines.js";
import type { M82SimulationDefinition } from "./types.js";

function buildAStarSceneGraph(
  semantic: M81SemanticContext,
  state: AStarSimState,
  prevSnapshot?: Record<string, string | number | boolean>
): M81SceneGraph {
  const afterSnapshot = {
    searchStatus: state.searchStatus,
    currentNode: state.currentNode ?? "none",
    openSetCount: state.openSet.length,
    closedSetCount: state.closedSet.length,
    pathLength: Math.max(0, state.reconstructedPath.length - 1),
  };

  return {
    sceneId: `m82-astar-${state.stepCount}`,
    conceptId: semantic.normalizedConceptId,
    visualizationType: semantic.visualizationType,
    title: "A* Pathfinding — Live 7×7 Grid Search",
    summary: `Heuristic=${state.heuristic} · Status=${state.searchStatus} · Open=${state.openSet.length} · Closed=${state.closedSet.length} · Path=${Math.max(0, state.reconstructedPath.length - 1)} steps`,
    width: 960,
    height: 480,
    camera: { x: 0, y: 0, zoom: 1, projection: "2d" },
    objects: [
      {
        id: "astar-start",
        kind: "state_node",
        label: `Start (${state.start.x},${state.start.y})`,
        subtitle: "g = 0",
        x: 40,
        y: 60,
        width: 170,
        height: 80,
        color: "#10b981",
        highlighted: state.stepCount === 0,
        properties: { startX: state.start.x, startY: state.start.y, concept: "Start point" },
        explanation: "Start point initializes the Open Set with g(start)=0 and f=h(start).",
        conceptRef: "Start point",
      },
      {
        id: "astar-open",
        kind: "data_array",
        label: `Open Set (${state.openSet.length})`,
        subtitle: state.openSet.slice(0, 4).join(", ") || "empty",
        x: 260,
        y: 60,
        width: 210,
        height: 85,
        color: "#38bdf8",
        highlighted: state.searchStatus === "searching",
        properties: { openSetCount: state.openSet.length, heuristic: state.heuristic },
        explanation: "Open Set frontier stores discovered candidate nodes prioritized by lowest f(n) = g(n) + h(n).",
        conceptRef: "Open set",
      },
      {
        id: "astar-closed",
        kind: "state_node",
        label: `Closed Set (${state.closedSet.length})`,
        subtitle: `Current: ${state.currentNode ?? "done"}`,
        x: 520,
        y: 60,
        width: 200,
        height: 85,
        color: "#6366f1",
        highlighted: state.closedSet.length > 0,
        properties: { closedSetCount: state.closedSet.length, currentNode: state.currentNode ?? "none" },
        explanation: "Closed Set tracks already-expanded nodes whose optimal g-score from Start is finalized.",
        conceptRef: "Closed set",
      },
      {
        id: "astar-grid",
        kind: "state_node",
        label: `Grid 7×7 · Obstacles (${state.obstacles.length})`,
        subtitle: `Goal (${state.goal.x},${state.goal.y}) · h=${state.heuristic}`,
        x: 160,
        y: 230,
        width: 310,
        height: 110,
        color: "#f59e0b",
        highlighted: true,
        properties: {
          obstacles: state.obstacles.join(","),
          goalX: state.goal.x,
          goalY: state.goal.y,
          heuristic: state.heuristic,
        },
        explanation: "Grid cells hold walkable space and Obstacles; A* evaluates 4-neighbors around blocked walls.",
        conceptRef: "Grid",
      },
      {
        id: "astar-path",
        kind: "metric_gauge",
        label: state.searchStatus === "path_found"
          ? `Path Found (${state.reconstructedPath.length - 1} steps)`
          : state.searchStatus === "unreachable"
            ? "Unreachable Goal"
            : `Searching… (step ${state.stepCount})`,
        subtitle: state.reconstructedPath.slice(-5).join("→") || "—",
        x: 540,
        y: 230,
        width: 320,
        height: 110,
        color: state.searchStatus === "path_found" ? "#22c55e" : state.searchStatus === "unreachable" ? "#ef4444" : "#8b5cf6",
        highlighted: state.searchStatus !== "searching",
        properties: {
          searchStatus: state.searchStatus,
          pathLength: Math.max(0, state.reconstructedPath.length - 1),
          pathCost: state.pathCost,
        },
        explanation: "Path reconstruction backtracks parent pointers from Goal point back to Start point.",
        conceptRef: "Path reconstruction",
      },
    ],
    relationships: [
      {
        id: "astar-r1",
        fromObjectId: "astar-start",
        toObjectId: "astar-open",
        relationshipKind: "transitions_to",
        label: "Seed Open Set",
        mechanism: "Start point initializes Open Set with g=0 and admissible Heuristic f=h(start).",
        active: true,
      },
      {
        id: "astar-r2",
        fromObjectId: "astar-open",
        toObjectId: "astar-closed",
        relationshipKind: "compares",
        label: "Pop min f(n)=g+h",
        mechanism: "Expands lowest f-score node from Open Set into Closed Set avoiding Obstacles.",
        active: state.searchStatus === "searching",
      },
      {
        id: "astar-r3",
        fromObjectId: "astar-closed",
        toObjectId: "astar-path",
        relationshipKind: "outputs",
        label: "Reconstruct Path",
        mechanism: "Parent links from Goal point to Start point yield optimal obstacle-free path.",
        active: state.searchStatus === "path_found",
      },
      {
        id: "astar-r4",
        fromObjectId: "astar-grid",
        toObjectId: "astar-open",
        relationshipKind: "feeds_input",
        label: "Relax Neighbors",
        mechanism: "Walkable Grid neighbors outside Obstacles update g(n), h(n), and f(n).",
        active: true,
      },
    ],
    animations: {
      totalDurationMs: 2400,
      currentStepIndex: Math.min(2, state.stepCount),
      playing: false,
      steps: [
        {
          stepIndex: 0,
          id: "astar-s0",
          title: "Initialize Start & Open Set",
          animationKind: "progressive_construction",
          durationMs: 800,
          highlightedObjectIds: ["astar-start", "astar-open"],
          highlightedRelationshipIds: ["astar-r1"],
          explanation: "Start point enters Open Set with g=0 and heuristic h(start).",
          stateDelta: { openSetCount: state.openSet.length },
        },
        {
          stepIndex: 1,
          id: "astar-s1",
          title: "Expand Lowest f(n) Around Obstacles",
          animationKind: "state_transition",
          durationMs: 800,
          highlightedObjectIds: ["astar-open", "astar-closed", "astar-grid"],
          highlightedRelationshipIds: ["astar-r2", "astar-r4"],
          explanation: "Evaluates 4-neighbors around Obstacles and commits expanded node to Closed Set.",
          stateDelta: { closedSetCount: state.closedSet.length },
        },
        {
          stepIndex: 2,
          id: "astar-s2",
          title: "Reconstruct Optimal Path",
          animationKind: "data_flow",
          durationMs: 800,
          highlightedObjectIds: ["astar-path"],
          highlightedRelationshipIds: ["astar-r3"],
          explanation: "Reconstructs shortest path once Goal point is popped from Open Set.",
          stateDelta: { searchStatus: state.searchStatus },
        },
      ],
    },
    interactions: ["click_inspect", "hover_explain", "step_execute", "play_pause", "reset", "parameter_adjust", "before_after_compare"],
    parameters: [],
    educationalExplanations: [
      ...semantic.scientificMechanisms,
      `Grid=${state.gridSize}x${state.gridSize}, Start=(${state.start.x},${state.start.y}), Goal=(${state.goal.x},${state.goal.y}), Obstacles=${state.obstacles.length}, Heuristic=${state.heuristic}.`,
    ],
    semanticConstraints: semantic.accuracyConstraints,
    beforeSnapshot: prevSnapshot,
    afterSnapshot,
    engineState: state as unknown as Record<string, unknown>,
  };
}

export function syncSimulationStateToM81Scene(
  def: M82SimulationDefinition,
  semantic: M81SemanticContext,
  currentState: Record<string, unknown>,
  prevSnapshot?: Record<string, string | number | boolean>
): M81SceneGraph {
  if (def.executableEngineKey === "bitcoin_pow") {
    const btc = currentState as unknown as BitcoinSimState;
    const scene = buildM81SceneGraph(
      semantic,
      {
        nonce: btc.nonce,
        difficultyZeros: btc.difficultyZeros,
        blockNumber: btc.blockNumber,
        prevHash: btc.prevHash,
        merkleRoot: btc.merkleRoot,
      },
      prevSnapshot
    );
    // Guarantee exact synchronization with M8.2 computed real SHA-256 digest & validation result
    scene.engineState = currentState;
    scene.summary = `Nonce=${btc.nonce} · Double SHA-256=${btc.doubleSha256.slice(0, 16)}… · Target=${btc.targetPrefix}… · ${btc.statusText} (avalanche: ${btc.avalancheBitsChanged}/256 bits)`;
    scene.afterSnapshot = {
      nonce: btc.nonce,
      hashPrefix: btc.doubleSha256.slice(0, 12),
      leadingZeros: btc.leadingZeros,
      isValidBlock: btc.isValidBlock,
      avalancheBitsChanged: btc.avalancheBitsChanged,
    };
    const hashObj = scene.objects.find((o) => o.id === "btc-hash-out");
    if (hashObj) {
      hashObj.subtitle = `${btc.doubleSha256.slice(0, 16)}…`;
      hashObj.properties = {
        ...hashObj.properties,
        doubleSha256: btc.doubleSha256,
        leadingZeros: btc.leadingZeros,
        avalancheBitsChanged: btc.avalancheBitsChanged,
      };
    }
    const valObj = scene.objects.find((o) => o.id === "btc-validator");
    if (valObj) {
      valObj.label = btc.isValidBlock ? "Block ACCEPTED" : "Block REJECTED";
      valObj.color = btc.isValidBlock ? "#22c55e" : "#ef4444";
      valObj.properties = { ...valObj.properties, isValidBlock: btc.isValidBlock, attemptsChecked: btc.attemptsChecked };
    }
    return scene;
  }

  if (def.executableEngineKey === "neural_network") {
    const nn = currentState as unknown as NeuralSimState;
    const scene = buildM81SceneGraph(
      semantic,
      {
        x0: nn.x0, x1: nn.x1,
        w11: nn.w11, w12: nn.w12, w21: nn.w21, w22: nn.w22,
        b1: nn.b1, b2: nn.b2, wo1: nn.wo1, wo2: nn.wo2, bo: nn.bo,
        activation: nn.activation,
      },
      prevSnapshot
    );
    scene.engineState = currentState;
    scene.summary = `Epoch ${nn.epoch} · Activation=${nn.activation} · yHat=${nn.yHat.toFixed(4)} · Target=${nn.targetY} · MSE Loss=${nn.mseLoss.toFixed(5)}`;
    scene.afterSnapshot = {
      epoch: nn.epoch,
      w11: nn.w11,
      wo1: nn.wo1,
      a1_0: nn.a1[0],
      yHat: nn.yHat,
      mseLoss: nn.mseLoss,
    };
    return scene;
  }

  if (def.executableEngineKey === "genetic_algorithm") {
    const ga = currentState as unknown as GeneticSimState;
    const scene = buildM81SceneGraph(
      semantic,
      {
        targetBits: ga.targetBits,
        mutationRate: ga.mutationRate,
        generation: ga.generation,
        seed: ga.seed,
      },
      prevSnapshot
    );
    scene.engineState = currentState;
    scene.summary = `Gen ${ga.generation} · Pop=${ga.populationSize} · Best=${ga.bestFitness}% (${ga.bestBits}) · Avg=${ga.averageFitness}% · Strategy=${ga.selectionStrategy}`;
    scene.afterSnapshot = {
      generation: ga.generation,
      bestFitness: ga.bestFitness,
      averageFitness: ga.averageFitness,
      bestBits: ga.bestBits,
      mutationsApplied: ga.mutationsApplied,
    };
    return scene;
  }

  if (def.executableEngineKey === "a_star_pathfinding") {
    return buildAStarSceneGraph(semantic, currentState as unknown as AStarSimState, prevSnapshot);
  }

  const kin = currentState as unknown as KinematicsSimState;
  const scene = buildM81SceneGraph(semantic, undefined, prevSnapshot);
  scene.engineState = currentState;
  scene.summary = `t=${kin.time}s · x=${kin.position}m · v=${kin.velocity}m/s · a=${kin.acceleration}m/s² · KE=${kin.kineticEnergy}J`;
  scene.afterSnapshot = {
    time: kin.time,
    position: kin.position,
    velocity: kin.velocity,
    acceleration: kin.acceleration,
    kineticEnergy: kin.kineticEnergy,
  };
  return scene;
}
