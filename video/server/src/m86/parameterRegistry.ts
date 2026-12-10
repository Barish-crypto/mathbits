/**
 * M8.6 — Centralized Schema-Driven Parameter Registry
 *
 * Dynamically derives canonical M86ParameterDefinition schemas directly from:
 *  - M8.2 Simulation Registry (Bitcoin PoW, Neural Network, Genetic Algorithm, A*, etc.)
 *  - M8.5 Scientific Model Registry (Projectile Motion, Newton's 2nd Law, Ideal Gas, Photosynthesis, DNA, Chemical Balancer, etc.)
 *  - M8.4 Algorithm Registry (Sorting & Optimization algorithms)
 *
 * NEVER relies on display labels as parameter identifiers; NEVER duplicates model equations.
 */
import { M82_SIMULATION_REGISTRY } from "../m82/registry.js";
import type { M82SimulationDefinition } from "../m82/types.js";
import { M84_ALGORITHM_REGISTRY } from "../m84/algorithms.js";
import { M85_MODEL_REGISTRY } from "../m85/scienceEngine.js";
import type {
  M86ControllableModelSummary,
  M86ParameterDataType,
  M86ParameterDefinition,
} from "./types.js";

export const M86_MODEL_VERSION = "1.0.0" as const;

function mapM82DataType(dt: string): M86ParameterDataType {
  if (dt === "integer") return "integer";
  if (dt === "number") return "number";
  if (dt === "boolean") return "boolean";
  if (dt === "select") return "enum";
  return "string";
}

function buildM82ModelSummary(sim: M82SimulationDefinition): M86ControllableModelSummary {
  const dependenciesByKey: Record<string, string[]> = {
    nonce: ["difficultyZeros", "blockData"],
    difficultyZeros: ["nonce", "miningAttemptLimit"],
    miningAttemptLimit: ["difficultyZeros"],
    w11: ["x0", "x1", "b1", "activation"],
    w22: ["x0", "x1", "b1", "activation"],
    b1: ["w11", "w22", "activation"],
    learningRate: ["enableTrainingStep", "targetY"],
    mutationRate: ["populationSize", "seed"],
    crossoverRate: ["populationSize", "seed"],
    obstacles: ["startX", "startY", "goalX", "goalY", "heuristic"],
  };

  const resetRequiredKeys = new Set(["populationSize", "seed", "startX", "startY", "goalX", "goalY", "obstacles"]);

  const parameters: M86ParameterDefinition[] = sim.parameters.map((p) => {
    const dt = mapM82DataType(p.dataType);
    const rules: string[] = [`type:${dt}`];
    if (typeof p.min === "number") rules.push(`min:${p.min}`);
    if (typeof p.max === "number") rules.push(`max:${p.max}`);
    if (p.options?.length) rules.push(`enum:${p.options.join("|")}`);
    return {
      id: p.key,
      displayName: p.name,
      description: p.description,
      dataType: dt,
      defaultValue: p.defaultValue,
      currentValue: p.defaultValue,
      min: p.min,
      max: p.max,
      step: p.step,
      unit: p.key === "difficultyZeros" ? "hex zeros" : p.key === "learningRate" ? "η" : p.key === "mutationRate" || p.key === "crossoverRate" ? "prob" : p.key === "mass" ? "kg" : p.key === "force" ? "N" : p.key === "velocity" ? "m/s" : p.key === "gravity" ? "m/s²" : p.key === "dt" ? "s" : "",
      options: p.options,
      validationRules: rules,
      dependencies: dependenciesByKey[p.key] ?? [],
      modelId: sim.simulationId,
      supportsLiveUpdate: true,
      requiresReset: resetRequiredKeys.has(p.key),
      requiresRecompute: true,
    };
  });

  // Add structured vector/object parameter support where semantically meaningful (e.g. A* heuristic weights / Neural input vector preview)
  return {
    modelId: sim.simulationId,
    modelVersion: M86_MODEL_VERSION,
    displayName: sim.displayName,
    domain: sim.domain,
    engineSource: "m82_simulation",
    supportsStepBackward: true,
    supportsSeed: sim.parameters.some((p) => p.key === "seed"),
    assumptions: [
      sim.simulationId === "sim_bitcoin_pow"
        ? "Simplified educational difficulty target (1–4 leading hex zeros) using real NIST SHA-256."
        : `Deterministic M8.2 simulation engine (${sim.executableEngineKey}).`,
    ],
    limitations: [
      "Bounded to HARD_MAX_STEPS = 500 per run for responsive UI execution.",
    ],
    parameters,
  };
}

function buildM85ModelSummary(modelId: string): M86ControllableModelSummary {
  const m = M85_MODEL_REGISTRY[modelId]!;
  const parameters: M86ParameterDefinition[] = m.parameters.map((p) => {
    const isEnum = p.name === "topology" || p.name === "cellType";
    const isString = typeof p.defaultValue === "string" && !isEnum;
    const isInt = !isEnum && !isString && Number.isInteger(p.step) && Number.isInteger(p.defaultValue as number) && p.step >= 1 && (p.name === "atomicNumber" || p.name === "charge" || p.name === "generations" || p.name === "seed" || p.name === "popSize");
    const dt: M86ParameterDataType = isEnum ? "enum" : isString ? "string" : isInt ? "integer" : "number";
    const options = p.name === "topology" ? ["series", "parallel"] : p.name === "cellType" ? ["plant", "animal"] : undefined;
    const rules: string[] = [`type:${dt}`];
    if (dt === "number" || dt === "integer") {
      rules.push(`min:${p.min}`, `max:${p.max}`);
    }
    if (options) rules.push(`enum:${options.join("|")}`);
    return {
      id: p.name,
      displayName: p.label,
      description: p.description,
      dataType: dt,
      defaultValue: p.defaultValue,
      currentValue: p.defaultValue,
      min: dt === "number" || dt === "integer" ? p.min : undefined,
      max: dt === "number" || dt === "integer" ? p.max : undefined,
      step: dt === "number" || dt === "integer" ? p.step : undefined,
      unit: p.unit,
      options,
      validationRules: rules,
      dependencies: m.parameters.filter((other) => other.name !== p.name).map((other) => other.name),
      modelId: m.modelId,
      supportsLiveUpdate: true,
      requiresReset: false,
      requiresRecompute: true,
    };
  });

  return {
    modelId: m.modelId,
    modelVersion: M86_MODEL_VERSION,
    displayName: m.name,
    domain: m.domain,
    engineSource: "m85_science",
    supportsStepBackward: false,
    supportsSeed: m.parameters.some((p) => p.name === "seed"),
    assumptions: m.assumptions,
    limitations: m.limitations,
    parameters,
  };
}

function buildM84GradientSummary(): M86ControllableModelSummary {
  const def = M84_ALGORITHM_REGISTRY.opt_gradient_descent!;
  const params: M86ParameterDefinition[] = [
    { id: "a", displayName: "Quadratic Coeff (a)", description: "Convex curvature coefficient (a > 0)", dataType: "number", defaultValue: 1, currentValue: 1, min: 0.1, max: 10, step: 0.1, unit: "", validationRules: ["type:number", "min:0.1", "max:10"], dependencies: ["learningRate", "startX"], modelId: "alg_gradient_descent", supportsLiveUpdate: true, requiresReset: false, requiresRecompute: true },
    { id: "b", displayName: "Linear Coeff (b)", description: "Linear slope term", dataType: "number", defaultValue: -4, currentValue: -4, min: -20, max: 20, step: 0.5, unit: "", validationRules: ["type:number", "min:-20", "max:20"], dependencies: ["a"], modelId: "alg_gradient_descent", supportsLiveUpdate: true, requiresReset: false, requiresRecompute: true },
    { id: "startX", displayName: "Initial x₀", description: "Starting optimization coordinate", dataType: "number", defaultValue: 8, currentValue: 8, min: -20, max: 20, step: 0.5, unit: "", validationRules: ["type:number", "min:-20", "max:20"], dependencies: ["learningRate"], modelId: "alg_gradient_descent", supportsLiveUpdate: true, requiresReset: false, requiresRecompute: true },
    { id: "learningRate", displayName: "Learning Rate (η)", description: "Step size (> 1/a causes divergence!)", dataType: "number", defaultValue: 0.2, currentValue: 0.2, min: 0.01, max: 1.5, step: 0.05, unit: "η", validationRules: ["type:number", "min:0.01", "max:1.5"], dependencies: ["a", "iterations"], modelId: "alg_gradient_descent", supportsLiveUpdate: true, requiresReset: false, requiresRecompute: true },
    { id: "iterations", displayName: "Iterations", description: "Number of gradient updates", dataType: "integer", defaultValue: 20, currentValue: 20, min: 1, max: 100, step: 1, unit: "steps", validationRules: ["type:integer", "min:1", "max:100"], dependencies: ["learningRate"], modelId: "alg_gradient_descent", supportsLiveUpdate: true, requiresReset: false, requiresRecompute: true },
  ];

  return {
    modelId: "alg_gradient_descent",
    modelVersion: M86_MODEL_VERSION,
    displayName: def.name,
    domain: def.domain,
    engineSource: "m84_algorithm",
    supportsStepBackward: true,
    supportsSeed: false,
    assumptions: ["Convex 1D quadratic objective f(x) = ax² + bx + c; exact minimum at x* = -b/(2a)."],
    limitations: ["Diverges when learningRate > 1/a — intentionally inspectable for learning."],
    parameters: params,
  };
}

let cachedCatalog: Map<string, M86ControllableModelSummary> | null = null;

function ensureCatalog(): Map<string, M86ControllableModelSummary> {
  if (cachedCatalog) return cachedCatalog;
  const map = new Map<string, M86ControllableModelSummary>();
  for (const sim of Object.values(M82_SIMULATION_REGISTRY)) {
    map.set(sim.simulationId, buildM82ModelSummary(sim));
  }
  for (const modelId of Object.keys(M85_MODEL_REGISTRY)) {
    map.set(modelId, buildM85ModelSummary(modelId));
  }
  map.set("alg_gradient_descent", buildM84GradientSummary());
  cachedCatalog = map;
  return map;
}

export function listM86ControllableModels(): M86ControllableModelSummary[] {
  return Array.from(ensureCatalog().values()).map((m) => structuredClone(m));
}

export function getM86ModelSummary(modelId: string): M86ControllableModelSummary | undefined {
  const found = ensureCatalog().get(modelId);
  return found ? structuredClone(found) : undefined;
}

export function getM86ModelParameters(modelId: string): M86ParameterDefinition[] {
  const found = getM86ModelSummary(modelId);
  if (!found) throw new Error(`Unknown controllable modelId "${modelId}".`);
  return found.parameters;
}

/**
 * Strict model-boundary parameter validation supporting number, integer, boolean, enum, vector, object & string.
 */
export function validateM86ParameterPatch(
  model: M86ControllableModelSummary,
  currentValues: Record<string, unknown>,
  patch: Record<string, unknown>
): { ok: boolean; merged: Record<string, unknown>; changedKeys: string[]; errors: string[]; requiresReset: boolean } {
  const byId = new Map(model.parameters.map((p) => [p.id, p]));
  const merged: Record<string, unknown> = { ...currentValues };
  const changedKeys: string[] = [];
  const errors: string[] = [];
  let requiresReset = false;

  for (const [paramId, rawVal] of Object.entries(patch)) {
    const def = byId.get(paramId);
    if (!def) {
      errors.push(`Unsupported parameter "${paramId}" for model "${model.modelId}" (cannot pretend unsupported parameters exist).`);
      continue;
    }

    switch (def.dataType) {
      case "number":
      case "integer": {
        const num = Number(rawVal);
        if (!Number.isFinite(num)) {
          errors.push(`Parameter "${paramId}" must be a finite ${def.dataType} (unit: ${def.unit || "none"}).`);
          continue;
        }
        if (def.dataType === "integer" && !Number.isInteger(num)) {
          errors.push(`Parameter "${paramId}" must be an integer, received ${rawVal}.`);
          continue;
        }
        if (typeof def.min === "number" && num < def.min) {
          errors.push(`Parameter "${paramId}"=${num} is below minimum ${def.min}${def.unit ? " " + def.unit : ""}.`);
          continue;
        }
        if (typeof def.max === "number" && num > def.max) {
          errors.push(`Parameter "${paramId}"=${num} exceeds maximum ${def.max}${def.unit ? " " + def.unit : ""}.`);
          continue;
        }
        if (merged[paramId] !== num) {
          merged[paramId] = num;
          changedKeys.push(paramId);
          if (def.requiresReset) requiresReset = true;
        }
        break;
      }

      case "boolean": {
        if (typeof rawVal !== "boolean") {
          errors.push(`Parameter "${paramId}" must be a boolean.`);
          continue;
        }
        if (merged[paramId] !== rawVal) {
          merged[paramId] = rawVal;
          changedKeys.push(paramId);
          if (def.requiresReset) requiresReset = true;
        }
        break;
      }

      case "enum": {
        const str = String(rawVal);
        if (def.options && !def.options.includes(str)) {
          errors.push(`Parameter "${paramId}"="${str}" is invalid; allowed: [${def.options.join(", ")}].`);
          continue;
        }
        if (merged[paramId] !== str) {
          merged[paramId] = str;
          changedKeys.push(paramId);
          if (def.requiresReset) requiresReset = true;
        }
        break;
      }

      case "vector": {
        if (!Array.isArray(rawVal) || !rawVal.every((x) => typeof x === "number" && Number.isFinite(x))) {
          errors.push(`Parameter "${paramId}" must be a numeric vector.`);
          continue;
        }
        merged[paramId] = [...rawVal];
        changedKeys.push(paramId);
        break;
      }

      case "object": {
        if (!rawVal || typeof rawVal !== "object" || Array.isArray(rawVal)) {
          errors.push(`Parameter "${paramId}" must be a structured object.`);
          continue;
        }
        merged[paramId] = structuredClone(rawVal);
        changedKeys.push(paramId);
        break;
      }

      case "string":
      default: {
        const str = String(rawVal ?? "");
        if (str.length > 500) {
          errors.push(`Parameter "${paramId}" exceeds 500-character safety limit.`);
          continue;
        }
        if (merged[paramId] !== str) {
          merged[paramId] = str;
          changedKeys.push(paramId);
          if (def.requiresReset) requiresReset = true;
        }
        break;
      }
    }
  }

  // Cross-parameter dependency checks
  if (model.modelId === "sim_astar_pathfinding" && errors.length === 0) {
    if (merged.startX === merged.goalX && merged.startY === merged.goalY) {
      errors.push("Dependency error: A* start coordinates (startX, startY) cannot equal goal coordinates (goalX, goalY).");
    }
  }

  return { ok: errors.length === 0, merged, changedKeys, errors, requiresReset };
}
