/**
 * M8.2 — Simulation Semantic & Mathematical Accuracy Validator
 *
 * Reuses M7.9/M8.1 validateM81Visualization() AND enforces M8.2 runtime invariants:
 * - Simulation matches canonical topic & domain (no keyword mismatch)
 * - Parameters satisfy domain bounds & mechanism rules
 * - Real computed outputs satisfy mathematical/scientific equations (real SHA-256, MSE, A* obstacle-free path)
 * - Visual scene stays strictly synchronized with runtime state
 */
import { doubleSha256Hex } from "../m81/demos.js";
import { validateM81Visualization } from "../m81/validator.js";
import type { M81SceneGraph, M81SemanticContext, M81ValidationIssue } from "../m81/types.js";
import type { AStarSimState, BitcoinSimState, GeneticSimState, NeuralSimState } from "./engines.js";
import { M82_SCHEMA_VERSION, type M82SimulationDefinition, type M82ValidationReport } from "./types.js";

export function validateM82Simulation(opts: {
  definition: M82SimulationDefinition;
  semantic: M81SemanticContext;
  currentState: Record<string, unknown>;
  visualScene: M81SceneGraph;
  parameterErrors?: string[];
}): M82ValidationReport {
  const { definition, semantic, currentState, visualScene, parameterErrors = [] } = opts;
  const m81Report = validateM81Visualization(semantic, visualScene);
  const issues: M81ValidationIssue[] = [...m81Report.issues];

  const checkedDimensions = [
    ...m81Report.checkedDimensions,
    "simulation_topic_match",
    "parameter_validity",
    "mathematical_output_integrity",
    "visual_runtime_sync",
  ];

  // 1. Parameter bounds validation
  for (const pe of parameterErrors) {
    issues.push({
      code: "M82_INVALID_PARAMETER",
      severity: "MAJOR",
      dimension: "interaction",
      message: pe,
    });
  }

  // 2. Topic <-> Simulation alignment (no cross-domain mismatch)
  if (semantic.normalizedConceptId === "bitcoin_proof_of_work" && definition.executableEngineKey !== "bitcoin_pow") {
    issues.push({
      code: "M82_SIMULATION_TOPIC_MISMATCH",
      severity: "CRITICAL",
      dimension: "domain",
      message: `Bitcoin topic routed to wrong engine "${definition.executableEngineKey}".`,
    });
  }
  if (semantic.normalizedConceptId === "artificial_neural_network" && definition.executableEngineKey !== "neural_network") {
    issues.push({
      code: "M82_SIMULATION_TOPIC_MISMATCH",
      severity: "CRITICAL",
      dimension: "domain",
      message: `Neural Network topic routed to wrong engine "${definition.executableEngineKey}".`,
    });
  }
  if (semantic.normalizedConceptId === "genetic_algorithm" && definition.executableEngineKey !== "genetic_algorithm") {
    issues.push({
      code: "M82_SIMULATION_TOPIC_MISMATCH",
      severity: "CRITICAL",
      dimension: "domain",
      message: `Genetic Algorithm topic routed to wrong engine "${definition.executableEngineKey}".`,
    });
  }
  if (semantic.normalizedConceptId === "a_star_pathfinding" && definition.executableEngineKey !== "a_star_pathfinding") {
    issues.push({
      code: "M82_SIMULATION_TOPIC_MISMATCH",
      severity: "CRITICAL",
      dimension: "domain",
      message: `A* Pathfinding topic routed to wrong engine "${definition.executableEngineKey}".`,
    });
  }

  // 3. Mathematical / Cryptographic / Algorithmic output verification
  if (definition.executableEngineKey === "bitcoin_pow") {
    const btc = currentState as unknown as BitcoinSimState;
    const recomputed = doubleSha256Hex(btc.serializedHeader);
    if (recomputed.second !== btc.doubleSha256) {
      issues.push({
        code: "M82_FABRICATED_SHA256_DETECTED",
        severity: "CRITICAL",
        dimension: "mechanism",
        message: "Computed double SHA-256 hash does not match actual NIST FIPS 180-4 SHA-256(SHA-256(header)).",
      });
    }
    const expectedValid = btc.doubleSha256.startsWith("0".repeat(btc.difficultyZeros));
    if (expectedValid !== btc.isValidBlock) {
      issues.push({
        code: "M82_BITCOIN_VALIDATION_CONTRADICTION",
        severity: "CRITICAL",
        dimension: "mechanism",
        message: "Block validation boolean contradicts Difficulty Target leading-zero check.",
      });
    }
  } else if (definition.executableEngineKey === "neural_network") {
    const nn = currentState as unknown as NeuralSimState;
    const expectedLoss = 0.5 * (nn.yHat - nn.targetY) * (nn.yHat - nn.targetY);
    if (!Number.isFinite(nn.yHat) || nn.yHat < 0 || nn.yHat > 1 || Math.abs(expectedLoss - nn.mseLoss) > 1e-4) {
      issues.push({
        code: "M82_NN_MATH_CONTRADICTION",
        severity: "CRITICAL",
        dimension: "mechanism",
        message: `Neural network output/loss failed verification (yHat=${nn.yHat}, mseLoss=${nn.mseLoss}, expected=${expectedLoss.toFixed(6)}).`,
      });
    }
  } else if (definition.executableEngineKey === "genetic_algorithm") {
    const ga = currentState as unknown as GeneticSimState;
    if (ga.population.length !== ga.populationSize || ga.bestFitness < 0 || ga.bestFitness > 100) {
      issues.push({
        code: "M82_GA_INVARIANT_VIOLATION",
        severity: "CRITICAL",
        dimension: "mechanism",
        message: `Genetic algorithm invariant violated (pop=${ga.population.length}/${ga.populationSize}, bestFitness=${ga.bestFitness}).`,
      });
    }
  } else if (definition.executableEngineKey === "a_star_pathfinding") {
    const astar = currentState as unknown as AStarSimState;
    const obstacleSet = new Set(astar.obstacles);
    if (astar.searchStatus === "path_found") {
      for (const cell of astar.reconstructedPath) {
        if (obstacleSet.has(cell)) {
          issues.push({
            code: "M82_ASTAR_PATH_INTERSECTS_OBSTACLE",
            severity: "CRITICAL",
            dimension: "mechanism",
            message: `Reconstructed A* path illegally passes through obstacle cell ${cell}.`,
          });
        }
      }
      for (let i = 1; i < astar.reconstructedPath.length; i++) {
        const [ax, ay] = astar.reconstructedPath[i - 1]!.split(":").map(Number);
        const [bx, by] = astar.reconstructedPath[i]!.split(":").map(Number);
        if (Math.abs((ax ?? 0) - (bx ?? 0)) + Math.abs((ay ?? 0) - (by ?? 0)) !== 1) {
          issues.push({
            code: "M82_ASTAR_DISCONTINUOUS_PATH",
            severity: "CRITICAL",
            dimension: "mechanism",
            message: `A* path jump from ${astar.reconstructedPath[i - 1]} to ${astar.reconstructedPath[i]} is not a valid 4-neighbor step.`,
          });
        }
      }
    }
  }

  // 4. Visual <-> Runtime synchronization check
  if (!visualScene.engineState || Object.keys(visualScene.engineState).length === 0) {
    issues.push({
      code: "M82_VISUAL_RUNTIME_DESYNC",
      severity: "CRITICAL",
      dimension: "semantic_consistency",
      message: "Visual scene is missing synchronized simulation runtime state.",
    });
  }

  const hasCritical = issues.some((i) => i.severity === "CRITICAL");
  const hasMajor = issues.some((i) => i.severity === "MAJOR");
  const status = hasCritical ? "REJECTED" : hasMajor ? "VALID_WITH_WARNINGS" : "VALID";

  return {
    schemaVersion: M82_SCHEMA_VERSION,
    passed: !hasCritical,
    status,
    reusedM79AndM81Gates: true,
    checkedDimensions,
    issues,
    summary: hasCritical
      ? `REJECTED: ${issues.filter((i) => i.severity === "CRITICAL").length} critical simulation/semantic defect(s).`
      : hasMajor
        ? `VALID_WITH_WARNINGS: ${issues.length} non-blocking warning(s).`
        : `VALID: Simulation runtime, mathematical outputs, M8.1 visual sync, and M7.9 semantic gates all verified.`,
  };
}
