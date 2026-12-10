/**
 * M8.2 — Real Executable Educational Simulation Engines
 *
 * ZERO fabricated outputs or mocked transitions.
 * Every engine executes actual deterministic math/algorithms:
 *  A. Bitcoin Proof of Work (real Node crypto NIST FIPS 180-4 SHA-256 + double SHA-256 + avalanche bit diff)
 *  B. Neural Network (real 2->2->1 feed-forward propagation + MSE loss + optional backpropagation gradient step)
 *  C. Genetic Algorithm (real deterministic seeded selection, crossover, mutation & fitness evolution)
 *  D. A* Pathfinding (real 7x7 grid A* with openSet, closedSet, g/h/f scores, obstacles & path reconstruction)
 *  E. Kinematics/System Dynamics (real Newtonian numerical integration)
 */
import crypto from "node:crypto";
import { countLeadingHexZeros, doubleSha256Hex } from "../m81/demos.js";
import type { M82ParameterDefinition, M82StateTransition } from "./types.js";

export function sha256Hex(payload: string): string {
  return crypto.createHash("sha256").update(payload, "utf-8").digest("hex");
}

function hexHammingDistance(hexA: string, hexB: string): number {
  if (!hexA || !hexB || hexA.length !== hexB.length) return 0;
  let bits = 0;
  for (let i = 0; i < hexA.length; i++) {
    let xor = parseInt(hexA[i]!, 16) ^ parseInt(hexB[i]!, 16);
    while (xor > 0) {
      bits += xor & 1;
      xor >>= 1;
    }
  }
  return bits;
}

export function validateAndCoerceParameters(
  defs: M82ParameterDefinition[],
  supplied: Record<string, number | string | boolean> = {}
): { params: Record<string, number | string | boolean>; errors: string[] } {
  const params: Record<string, number | string | boolean> = {};
  const errors: string[] = [];

  for (const def of defs) {
    const raw = supplied[def.key] !== undefined ? supplied[def.key] : def.defaultValue;
    if (def.dataType === "number" || def.dataType === "integer") {
      const n = Number(raw);
      if (!Number.isFinite(n)) {
        errors.push(`Parameter "${def.key}" must be a finite number (got ${String(raw)}).`);
        params[def.key] = def.defaultValue;
        continue;
      }
      const val = def.dataType === "integer" ? Math.round(n) : Number(n.toFixed(6));
      if (def.min !== undefined && val < def.min) {
        errors.push(`Parameter "${def.key}" (${val}) is below minimum ${def.min}.`);
        params[def.key] = def.min;
      } else if (def.max !== undefined && val > def.max) {
        errors.push(`Parameter "${def.key}" (${val}) exceeds maximum ${def.max}.`);
        params[def.key] = def.max;
      } else {
        params[def.key] = val;
      }
    } else if (def.dataType === "boolean") {
      params[def.key] = raw === true || raw === "true" || raw === 1;
    } else if (def.dataType === "select") {
      const s = String(raw);
      if (def.options && !def.options.includes(s)) {
        errors.push(`Parameter "${def.key}" ("${s}") must be one of: ${def.options.join(", ")}.`);
        params[def.key] = def.defaultValue;
      } else {
        params[def.key] = s;
      }
    } else {
      params[def.key] = String(raw).slice(0, 256);
    }
  }
  return { params, errors };
}

// ── A. BITCOIN PROOF OF WORK SIMULATION ──────────────────────────────────────────────────────

export interface BitcoinSimState {
  blockNumber: number;
  prevHash: string;
  blockData: string;
  merkleRoot: string;
  nonce: number;
  difficultyZeros: number;
  miningAttemptLimit: number;
  serializedHeader: string;
  singleSha256: string;
  doubleSha256: string;
  targetPrefix: string;
  targetHex: string;
  leadingZeros: number;
  isValidBlock: boolean;
  avalancheBitsChanged: number;
  attemptsChecked: number;
  statusText: "ACCEPTED" | "REJECTED";
  history: Array<{ nonce: number; hashPrefix: string; leadingZeros: number; valid: boolean }>;
}

const DEFAULT_PREV_HASH = "0000000000000000000320283a032748cef8bc2789c245297cfa8673e24d2391";

export function evaluateBitcoinPow(
  params: Record<string, number | string | boolean>,
  prevState?: BitcoinSimState | null
): BitcoinSimState {
  const blockData = String(params.blockData ?? "Alice->Bob:1.5BTC|Coinbase:3.125BTC");
  const nonce = Math.max(0, Math.round(Number(params.nonce ?? 0)));
  const difficultyZeros = Math.max(1, Math.min(4, Math.round(Number(params.difficultyZeros ?? 2))));
  const miningAttemptLimit = Math.max(1, Math.min(10000, Math.round(Number(params.miningAttemptLimit ?? 1000))));
  const blockNumber = 840000;
  const merkleRoot = sha256Hex(blockData);
  const serializedHeader = `${blockNumber}|${DEFAULT_PREV_HASH}|${merkleRoot}|1713571767|${difficultyZeros}|${nonce}`;
  const { first, second } = doubleSha256Hex(serializedHeader);
  const targetPrefix = "0".repeat(difficultyZeros);
  const targetHex = targetPrefix + "f".repeat(64 - difficultyZeros);
  const leadingZeros = countLeadingHexZeros(second);
  const isValidBlock = second.startsWith(targetPrefix);
  const avalancheBitsChanged = prevState ? hexHammingDistance(prevState.doubleSha256, second) : 0;

  const entry = { nonce, hashPrefix: second.slice(0, 12), leadingZeros, valid: isValidBlock };
  const priorHistory = prevState?.history ?? [];
  const history = [...priorHistory.filter((h) => h.nonce !== nonce).slice(-11), entry];

  return {
    blockNumber,
    prevHash: DEFAULT_PREV_HASH,
    blockData,
    merkleRoot,
    nonce,
    difficultyZeros,
    miningAttemptLimit,
    serializedHeader,
    singleSha256: first,
    doubleSha256: second,
    targetPrefix,
    targetHex,
    leadingZeros,
    isValidBlock,
    avalancheBitsChanged,
    attemptsChecked: (prevState?.attemptsChecked ?? 0) + 1,
    statusText: isValidBlock ? "ACCEPTED" : "REJECTED",
    history,
  };
}

export function stepBitcoinPow(
  prevState: BitcoinSimState,
  params: Record<string, number | string | boolean>,
  stepIndex: number,
  transitionBase: number
): { nextState: BitcoinSimState; updatedParams: Record<string, number | string | boolean>; transitions: M82StateTransition[]; done: boolean } {
  const nextNonce = prevState.isValidBlock ? prevState.nonce : prevState.nonce + 1;
  const updatedParams = { ...params, nonce: nextNonce };
  const nextState = evaluateBitcoinPow(updatedParams, prevState);
  const now = Date.now();

  const transitions: M82StateTransition[] = [
    {
      transitionIndex: transitionBase,
      stepIndex,
      timestampMs: now,
      phase: "nonce_modification",
      title: `Nonce = ${prevState.nonce} → ${nextState.nonce}`,
      conceptId: "Nonce",
      description: `Incremented Nonce inside Block Header from ${prevState.nonce} to ${nextState.nonce} while keeping Block Data fixed.`,
      changedObjectIds: ["btc-nonce", "btc-header"],
      beforeSummary: { nonce: prevState.nonce },
      afterSummary: { nonce: nextState.nonce },
      stateSnapshot: { nonce: nextState.nonce, merkleRoot: nextState.merkleRoot.slice(0, 12) },
    },
    {
      transitionIndex: transitionBase + 1,
      stepIndex,
      timestampMs: now,
      phase: "hash_computation",
      title: `Double SHA-256 computed (${nextState.avalancheBitsChanged}/256 bits flipped)`,
      conceptId: "SHA-256",
      description: `SHA256(SHA256(header)) = ${nextState.doubleSha256.slice(0, 16)}… (${nextState.avalancheBitsChanged} of 256 bits flipped via avalanche effect).`,
      changedObjectIds: ["btc-sha256", "btc-hash-out"],
      beforeSummary: { hashPrefix: prevState.doubleSha256.slice(0, 12) },
      afterSummary: { hashPrefix: nextState.doubleSha256.slice(0, 12), avalancheBitsChanged: nextState.avalancheBitsChanged },
      stateSnapshot: { singleSha256: nextState.singleSha256.slice(0, 16), doubleSha256: nextState.doubleSha256 },
    },
    {
      transitionIndex: transitionBase + 2,
      stepIndex,
      timestampMs: now,
      phase: "block_validation",
      title: `Target Comparison: ${nextState.statusText}`,
      conceptId: "Block Validation",
      description: nextState.isValidBlock
        ? `ACCEPTED! Hash starts with "${nextState.targetPrefix}" (${nextState.leadingZeros} leading zeros >= ${nextState.difficultyZeros}).`
        : `REJECTED: Hash has ${nextState.leadingZeros} leading zeros, needs "${nextState.targetPrefix}".`,
      changedObjectIds: ["btc-target", "btc-validator"],
      beforeSummary: { isValidBlock: prevState.isValidBlock, leadingZeros: prevState.leadingZeros },
      afterSummary: { isValidBlock: nextState.isValidBlock, leadingZeros: nextState.leadingZeros, status: nextState.statusText },
      stateSnapshot: { isValidBlock: nextState.isValidBlock, targetPrefix: nextState.targetPrefix, leadingZeros: nextState.leadingZeros },
    },
  ];

  return { nextState, updatedParams, transitions, done: nextState.isValidBlock };
}

// ── B. NEURAL NETWORK SIMULATION (REAL 2->2->1 FORWARD + BACKPROP) ───────────────────────────

export interface NeuralSimState {
  epoch: number;
  x0: number;
  x1: number;
  w11: number;
  w12: number;
  w21: number;
  w22: number;
  b1: number;
  b2: number;
  wo1: number;
  wo2: number;
  bo: number;
  targetY: number;
  learningRate: number;
  activation: "relu" | "sigmoid" | "tanh";
  enableTrainingStep: boolean;
  z1: [number, number];
  a1: [number, number];
  zOut: number;
  yHat: number;
  mseLoss: number;
  gradWo1: number;
  gradW11: number;
  lossHistory: Array<{ epoch: number; yHat: number; mseLoss: number }>;
}

function actFn(z: number, kind: "relu" | "sigmoid" | "tanh"): number {
  if (kind === "relu") return Math.max(0, z);
  if (kind === "tanh") return Math.tanh(z);
  return 1 / (1 + Math.exp(-z));
}

function actDeriv(z: number, a: number, kind: "relu" | "sigmoid" | "tanh"): number {
  if (kind === "relu") return z > 0 ? 1 : 0;
  if (kind === "tanh") return 1 - a * a;
  return a * (1 - a);
}

const r6 = (v: number) => Number(v.toFixed(6));

export function evaluateNeuralSim(
  params: Record<string, number | string | boolean>,
  epoch = 0,
  prevHistory: Array<{ epoch: number; yHat: number; mseLoss: number }> = []
): NeuralSimState {
  const x0 = Number(params.x0 ?? 1.0);
  const x1 = Number(params.x1 ?? 0.5);
  const w11 = Number(params.w11 ?? 0.6);
  const w12 = Number(params.w12 ?? -0.4);
  const w21 = Number(params.w21 ?? 0.3);
  const w22 = Number(params.w22 ?? 0.8);
  const b1 = Number(params.b1 ?? 0.1);
  const b2 = Number(params.b2 ?? -0.15);
  const wo1 = Number(params.wo1 ?? 0.7);
  const wo2 = Number(params.wo2 ?? -0.5);
  const bo = Number(params.bo ?? 0.05);
  const targetY = Number(params.targetY ?? 1.0);
  const learningRate = Number(params.learningRate ?? 0.25);
  const activation: "relu" | "sigmoid" | "tanh" =
    params.activation === "sigmoid" || params.activation === "tanh" ? params.activation : "relu";
  const enableTrainingStep = params.enableTrainingStep !== false;

  const z1_0 = r6(w11 * x0 + w12 * x1 + b1);
  const z1_1 = r6(w21 * x0 + w22 * x1 + b2);
  const a1_0 = r6(actFn(z1_0, activation));
  const a1_1 = r6(actFn(z1_1, activation));
  const zOut = r6(wo1 * a1_0 + wo2 * a1_1 + bo);
  const yHat = r6(1 / (1 + Math.exp(-zOut)));
  const mseLoss = r6(0.5 * (yHat - targetY) * (yHat - targetY));

  // Exact analytical gradients for inspection & training step
  const dL_dy = yHat - targetY;
  const dy_dzOut = yHat * (1 - yHat);
  const dL_dzOut = dL_dy * dy_dzOut;
  const gradWo1 = r6(dL_dzOut * a1_0);
  const dL_dz1_0 = dL_dzOut * wo1 * actDeriv(z1_0, a1_0, activation);
  const gradW11 = r6(dL_dz1_0 * x0);

  const lossHistory = [...prevHistory.filter((h) => h.epoch !== epoch).slice(-19), { epoch, yHat, mseLoss }];

  return {
    epoch,
    x0, x1, w11, w12, w21, w22, b1, b2, wo1, wo2, bo,
    targetY, learningRate, activation, enableTrainingStep,
    z1: [z1_0, z1_1],
    a1: [a1_0, a1_1],
    zOut,
    yHat,
    mseLoss,
    gradWo1,
    gradW11,
    lossHistory,
  };
}

export function stepNeuralSim(
  prevState: NeuralSimState,
  params: Record<string, number | string | boolean>,
  stepIndex: number,
  transitionBase: number
): { nextState: NeuralSimState; updatedParams: Record<string, number | string | boolean>; transitions: M82StateTransition[]; done: boolean } {
  const nextEpoch = prevState.epoch + 1;
  const updatedParams = { ...params };

  if (prevState.enableTrainingStep) {
    const dL_dzOut = (prevState.yHat - prevState.targetY) * prevState.yHat * (1 - prevState.yHat);
    const dWo1 = dL_dzOut * prevState.a1[0];
    const dWo2 = dL_dzOut * prevState.a1[1];
    const dBo = dL_dzOut;

    const dZ1_0 = dL_dzOut * prevState.wo1 * actDeriv(prevState.z1[0], prevState.a1[0], prevState.activation);
    const dZ1_1 = dL_dzOut * prevState.wo2 * actDeriv(prevState.z1[1], prevState.a1[1], prevState.activation);

    const lr = prevState.learningRate;
    updatedParams.wo1 = r6(prevState.wo1 - lr * dWo1);
    updatedParams.wo2 = r6(prevState.wo2 - lr * dWo2);
    updatedParams.bo = r6(prevState.bo - lr * dBo);
    updatedParams.w11 = r6(prevState.w11 - lr * dZ1_0 * prevState.x0);
    updatedParams.w12 = r6(prevState.w12 - lr * dZ1_0 * prevState.x1);
    updatedParams.b1 = r6(prevState.b1 - lr * dZ1_0);
    updatedParams.w21 = r6(prevState.w21 - lr * dZ1_1 * prevState.x0);
    updatedParams.w22 = r6(prevState.w22 - lr * dZ1_1 * prevState.x1);
    updatedParams.b2 = r6(prevState.b2 - lr * dZ1_1);
  }

  const nextState = evaluateNeuralSim(updatedParams, nextEpoch, prevState.lossHistory);
  const now = Date.now();

  const transitions: M82StateTransition[] = [
    {
      transitionIndex: transitionBase,
      stepIndex,
      timestampMs: now,
      phase: "weighted_sum",
      title: `Weighted Sum z = W·x + b`,
      conceptId: "Weights",
      description: `Hidden pre-activations computed: z1 = [${nextState.z1[0].toFixed(4)}, ${nextState.z1[1].toFixed(4)}].`,
      changedObjectIds: ["nn-x0", "nn-x1", "nn-h1", "nn-h2"],
      beforeSummary: { w11: prevState.w11, z1_0: prevState.z1[0] },
      afterSummary: { w11: nextState.w11, z1_0: nextState.z1[0] },
      stateSnapshot: { z1: nextState.z1, w11: nextState.w11 },
    },
    {
      transitionIndex: transitionBase + 1,
      stepIndex,
      timestampMs: now,
      phase: "activation",
      title: `Activation ${nextState.activation}(z) → a`,
      conceptId: "Activation functions",
      description: `Applied ${nextState.activation}: a1 = [${nextState.a1[0].toFixed(4)}, ${nextState.a1[1].toFixed(4)}].`,
      changedObjectIds: ["nn-h1", "nn-h2", "nn-act"],
      beforeSummary: { a1_0: prevState.a1[0], a1_1: prevState.a1[1] },
      afterSummary: { a1_0: nextState.a1[0], a1_1: nextState.a1[1] },
      stateSnapshot: { a1: nextState.a1, activation: nextState.activation },
    },
    {
      transitionIndex: transitionBase + 2,
      stepIndex,
      timestampMs: now,
      phase: "output_and_loss",
      title: `Output yHat = ${nextState.yHat.toFixed(4)} · MSE Loss = ${nextState.mseLoss.toFixed(5)}`,
      conceptId: "Loss calculation",
      description: prevState.enableTrainingStep
        ? `Gradient step (eta=${nextState.learningRate}) updated weights; Loss changed ${prevState.mseLoss.toFixed(5)} → ${nextState.mseLoss.toFixed(5)}.`
        : `Forward pass output yHat = ${nextState.yHat.toFixed(4)} vs target ${nextState.targetY} (MSE = ${nextState.mseLoss.toFixed(5)}).`,
      changedObjectIds: ["nn-out"],
      beforeSummary: { yHat: prevState.yHat, mseLoss: prevState.mseLoss },
      afterSummary: { yHat: nextState.yHat, mseLoss: nextState.mseLoss, epoch: nextState.epoch },
      stateSnapshot: { yHat: nextState.yHat, mseLoss: nextState.mseLoss, wo1: nextState.wo1 },
    },
  ];

  return { nextState, updatedParams, transitions, done: nextState.mseLoss < 0.0005 };
}

// ── C. GENETIC ALGORITHM SIMULATION (REAL DETERMINISTIC SEEDED EVOLUTION) ────────────────────

export interface GaChromosome {
  id: string;
  bits: string;
  fitness: number;
  selected: boolean;
  mutatedBitIndex: number | null;
}

export interface GeneticSimState {
  generation: number;
  populationSize: number;
  mutationRate: number;
  crossoverRate: number;
  selectionStrategy: "elitism_top2" | "tournament" | "roulette";
  fitnessFunction: "target_match" | "max_ones";
  targetBits: string;
  seed: number;
  rngState: number;
  population: GaChromosome[];
  selectedParents: [GaChromosome, GaChromosome];
  crossoverOffspring: [string, string];
  mutationsApplied: number;
  bestFitness: number;
  averageFitness: number;
  bestBits: string;
  fitnessHistory: Array<{ generation: number; bestFitness: number; averageFitness: number }>;
}

function nextLcg(state: number): { nextState: number; value: number } {
  const nextState = (1664525 * (state >>> 0) + 1013904223) >>> 0;
  return { nextState, value: nextState / 4294967296 };
}

function evaluateBitsFitness(bits: string, targetBits: string, fn: "target_match" | "max_ones"): number {
  let score = 0;
  for (let i = 0; i < bits.length; i++) {
    if (fn === "max_ones") {
      if (bits[i] === "1") score += 1;
    } else if (bits[i] === targetBits[i]) {
      score += 1;
    }
  }
  return Number(((score / bits.length) * 100).toFixed(1));
}

export function initGeneticSim(params: Record<string, number | string | boolean>): GeneticSimState {
  const populationSize = Math.max(4, Math.min(16, Math.round(Number(params.populationSize ?? 6))));
  const mutationRate = Math.max(0, Math.min(0.5, Number(params.mutationRate ?? 0.15)));
  const crossoverRate = Math.max(0.1, Math.min(1.0, Number(params.crossoverRate ?? 0.85)));
  const selectionStrategy: "elitism_top2" | "tournament" | "roulette" =
    params.selectionStrategy === "tournament" || params.selectionStrategy === "roulette"
      ? params.selectionStrategy
      : "elitism_top2";
  const fitnessFunction: "target_match" | "max_ones" =
    params.fitnessFunction === "max_ones" ? "max_ones" : "target_match";
  const targetBits = fitnessFunction === "max_ones" ? "111111" : "101101";
  const seed = Math.max(1, Math.round(Number(params.seed ?? 42)));

  let rngState = seed >>> 0;
  const population: GaChromosome[] = [];
  for (let i = 0; i < populationSize; i++) {
    let bits = "";
    for (let b = 0; b < 6; b++) {
      const r = nextLcg(rngState);
      rngState = r.nextState;
      // Bias slightly away from optimal at gen 0 so evolution is visibly observable
      bits += r.value < 0.35 ? "1" : "0";
    }
    population.push({
      id: `G0-I${i + 1}`,
      bits,
      fitness: evaluateBitsFitness(bits, targetBits, fitnessFunction),
      selected: false,
      mutatedBitIndex: null,
    });
  }

  const sorted = [...population].sort((a, b) => b.fitness - a.fitness);
  sorted[0]!.selected = true;
  sorted[1]!.selected = true;
  const bestFitness = sorted[0]!.fitness;
  const bestBits = sorted[0]!.bits;
  const averageFitness = Number((population.reduce((s, c) => s + c.fitness, 0) / population.length).toFixed(1));

  return {
    generation: 0,
    populationSize,
    mutationRate,
    crossoverRate,
    selectionStrategy,
    fitnessFunction,
    targetBits,
    seed,
    rngState,
    population,
    selectedParents: [sorted[0]!, sorted[1]!],
    crossoverOffspring: [
      sorted[0]!.bits.slice(0, 3) + sorted[1]!.bits.slice(3),
      sorted[1]!.bits.slice(0, 3) + sorted[0]!.bits.slice(3),
    ],
    mutationsApplied: 0,
    bestFitness,
    averageFitness,
    bestBits,
    fitnessHistory: [{ generation: 0, bestFitness, averageFitness }],
  };
}

export function stepGeneticSim(
  prevState: GeneticSimState,
  params: Record<string, number | string | boolean>,
  stepIndex: number,
  transitionBase: number
): { nextState: GeneticSimState; updatedParams: Record<string, number | string | boolean>; transitions: M82StateTransition[]; done: boolean } {
  const gen = prevState.generation + 1;
  const mutationRate = Math.max(0, Math.min(0.5, Number(params.mutationRate ?? prevState.mutationRate)));
  const crossoverRate = Math.max(0.1, Math.min(1.0, Number(params.crossoverRate ?? prevState.crossoverRate)));
  const selectionStrategy: "elitism_top2" | "tournament" | "roulette" =
    params.selectionStrategy === "tournament" || params.selectionStrategy === "roulette"
      ? params.selectionStrategy
      : "elitism_top2";
  const fitnessFunction: "target_match" | "max_ones" =
    params.fitnessFunction === "max_ones" ? "max_ones" : "target_match";
  const targetBits = fitnessFunction === "max_ones" ? "111111" : "101101";

  let rngState = prevState.rngState;
  const rand = () => {
    const r = nextLcg(rngState);
    rngState = r.nextState;
    return r.value;
  };

  const sorted = [...prevState.population].sort((a, b) => b.fitness - a.fitness);

  const pickParent = (): GaChromosome => {
    if (selectionStrategy === "tournament") {
      const a = prevState.population[Math.floor(rand() * prevState.population.length)]!;
      const b = prevState.population[Math.floor(rand() * prevState.population.length)]!;
      return a.fitness >= b.fitness ? a : b;
    }
    if (selectionStrategy === "roulette") {
      const total = prevState.population.reduce((s, c) => s + c.fitness + 1, 0);
      let spin = rand() * total;
      for (const c of prevState.population) {
        spin -= c.fitness + 1;
        if (spin <= 0) return c;
      }
      return sorted[0]!;
    }
    return sorted[0]!;
  };

  const p1: GaChromosome = selectionStrategy === "elitism_top2" ? { ...sorted[0]!, selected: true } : { ...pickParent(), selected: true };
  const p2: GaChromosome = selectionStrategy === "elitism_top2" ? { ...sorted[1]!, selected: true } : { ...pickParent(), selected: true };

  const cut = 1 + Math.floor(rand() * 5);
  const doCross = rand() <= crossoverRate;
  const c1Raw = doCross ? p1.bits.slice(0, cut) + p2.bits.slice(cut) : p1.bits;
  const c2Raw = doCross ? p2.bits.slice(0, cut) + p1.bits.slice(cut) : p2.bits;

  let mutationsApplied = 0;
  const mutate = (bits: string): { bits: string; idx: number | null } => {
    const arr = bits.split("");
    let idx: number | null = null;
    for (let i = 0; i < arr.length; i++) {
      if (rand() < mutationRate) {
        arr[i] = arr[i] === "1" ? "0" : "1";
        idx = i;
        mutationsApplied += 1;
      }
    }
    return { bits: arr.join(""), idx };
  };

  const nextPop: GaChromosome[] = [
    {
      id: `G${gen}-I1`,
      bits: sorted[0]!.bits, // Elitism keeps global best chromosome intact
      fitness: evaluateBitsFitness(sorted[0]!.bits, targetBits, fitnessFunction),
      selected: false,
      mutatedBitIndex: null,
    },
    {
      id: `G${gen}-I2`,
      bits: sorted[1]!.bits,
      fitness: evaluateBitsFitness(sorted[1]!.bits, targetBits, fitnessFunction),
      selected: false,
      mutatedBitIndex: null,
    },
  ];

  for (let i = 2; i < prevState.populationSize; i++) {
    const base = i % 2 === 0 ? c1Raw : c2Raw;
    const m = mutate(base);
    nextPop.push({
      id: `G${gen}-I${i + 1}`,
      bits: m.bits,
      fitness: evaluateBitsFitness(m.bits, targetBits, fitnessFunction),
      selected: false,
      mutatedBitIndex: m.idx,
    });
  }

  const nextSorted = [...nextPop].sort((a, b) => b.fitness - a.fitness);
  nextSorted[0]!.selected = true;
  nextSorted[1]!.selected = true;
  const bestFitness = nextSorted[0]!.fitness;
  const bestBits = nextSorted[0]!.bits;
  const averageFitness = Number((nextPop.reduce((s, c) => s + c.fitness, 0) / nextPop.length).toFixed(1));

  const nextState: GeneticSimState = {
    ...prevState,
    generation: gen,
    mutationRate,
    crossoverRate,
    selectionStrategy,
    fitnessFunction,
    targetBits,
    rngState,
    population: nextPop,
    selectedParents: [p1, p2],
    crossoverOffspring: [c1Raw, c2Raw],
    mutationsApplied,
    bestFitness,
    averageFitness,
    bestBits,
    fitnessHistory: [...prevState.fitnessHistory.slice(-29), { generation: gen, bestFitness, averageFitness }],
  };

  const now = Date.now();
  const transitions: M82StateTransition[] = [
    {
      transitionIndex: transitionBase,
      stepIndex,
      timestampMs: now,
      phase: "selection",
      title: `Gen ${gen} Selection (${selectionStrategy})`,
      conceptId: "Selection",
      description: `Selected parents ${p1.bits} (${p1.fitness}%) and ${p2.bits} (${p2.fitness}%).`,
      changedObjectIds: ["ga-pop", "ga-sel"],
      beforeSummary: { generation: prevState.generation, bestFitness: prevState.bestFitness },
      afterSummary: { parent1: p1.bits, parent2: p2.bits },
      stateSnapshot: { parent1: p1.bits, parent2: p2.bits },
    },
    {
      transitionIndex: transitionBase + 1,
      stepIndex,
      timestampMs: now,
      phase: "crossover_and_mutation",
      title: `Crossover (cut=${cut}) + Mutation (${mutationsApplied} flips)`,
      conceptId: "Mutation",
      description: `Offspring [${c1Raw}, ${c2Raw}] mutated (${mutationsApplied} bit flips at rate ${mutationRate}).`,
      changedObjectIds: ["ga-cross", "ga-mut"],
      beforeSummary: { mutationsApplied: prevState.mutationsApplied },
      afterSummary: { offspring1: c1Raw, offspring2: c2Raw, mutationsApplied },
      stateSnapshot: { crossoverOffspring: [c1Raw, c2Raw], mutationsApplied },
    },
    {
      transitionIndex: transitionBase + 2,
      stepIndex,
      timestampMs: now,
      phase: "next_generation",
      title: `Gen ${gen} Population: Best ${bestFitness}% · Avg ${averageFitness}%`,
      conceptId: "Fitness",
      description: `Generation ${gen} reached best=${bestFitness}% (${bestBits}) and avg=${averageFitness}%.`,
      changedObjectIds: ["ga-next", "ga-fit"],
      beforeSummary: { bestFitness: prevState.bestFitness, averageFitness: prevState.averageFitness },
      afterSummary: { generation: gen, bestFitness, averageFitness, bestBits },
      stateSnapshot: { generation: gen, bestFitness, averageFitness, bestBits },
    },
  ];

  return { nextState, updatedParams: { ...params }, transitions, done: bestFitness >= 100 };
}

// ── D. A* PATHFINDING SIMULATION (REAL 7x7 GRID SEARCH) ──────────────────────────────────────

export interface AStarNodeState {
  key: string;
  x: number;
  y: number;
  g: number;
  h: number;
  f: number;
  parentKey: string | null;
}

export interface AStarSimState {
  gridSize: number;
  start: { x: number; y: number };
  goal: { x: number; y: number };
  heuristic: "manhattan" | "euclidean";
  obstacles: string[];
  openSet: string[];
  closedSet: string[];
  gScores: Record<string, number>;
  hScores: Record<string, number>;
  fScores: Record<string, number>;
  cameFrom: Record<string, string>;
  currentNode: string | null;
  lastEvaluatedNeighbors: string[];
  reconstructedPath: string[];
  searchStatus: "searching" | "path_found" | "unreachable";
  stepCount: number;
  pathCost: number;
}

function cellKey(x: number, y: number): string {
  return `${x}:${y}`;
}

function parseCell(k: string): { x: number; y: number } {
  const [xs, ys] = k.split(":");
  return { x: Number(xs), y: Number(ys) };
}

function computeHeuristic(ax: number, ay: number, bx: number, by: number, kind: "manhattan" | "euclidean"): number {
  const dx = Math.abs(ax - bx);
  const dy = Math.abs(ay - by);
  if (kind === "euclidean") return Number(Math.hypot(dx, dy).toFixed(3));
  return dx + dy;
}

function parseObstacleList(raw: string, gridSize: number, startKey: string, goalKey: string): string[] {
  const set = new Set<string>();
  for (const token of raw.split(/[,\s;]+/).filter(Boolean)) {
    const m = /^(\d+):(\d+)$/.exec(token.trim());
    if (!m) continue;
    const x = Number(m[1]);
    const y = Number(m[2]);
    if (x >= 0 && x < gridSize && y >= 0 && y < gridSize) {
      const k = cellKey(x, y);
      if (k !== startKey && k !== goalKey) set.add(k);
    }
  }
  return Array.from(set).sort();
}

function tracePath(cameFrom: Record<string, string>, endKey: string): string[] {
  const path: string[] = [endKey];
  let cur = endKey;
  let guard = 0;
  while (cameFrom[cur] && guard < 100) {
    cur = cameFrom[cur]!;
    path.unshift(cur);
    guard += 1;
  }
  return path;
}

export function initAStarSim(params: Record<string, number | string | boolean>): AStarSimState {
  const gridSize = 7;
  const start = {
    x: Math.max(0, Math.min(gridSize - 1, Math.round(Number(params.startX ?? 0)))),
    y: Math.max(0, Math.min(gridSize - 1, Math.round(Number(params.startY ?? 0)))),
  };
  const goal = {
    x: Math.max(0, Math.min(gridSize - 1, Math.round(Number(params.goalX ?? 6)))),
    y: Math.max(0, Math.min(gridSize - 1, Math.round(Number(params.goalY ?? 6)))),
  };
  const heuristic: "manhattan" | "euclidean" = params.heuristic === "euclidean" ? "euclidean" : "manhattan";
  const startKey = cellKey(start.x, start.y);
  const goalKey = cellKey(goal.x, goal.y);
  const obstacles = parseObstacleList(String(params.obstacles ?? "2:0,2:1,2:2,2:3,4:3,4:4,4:5"), gridSize, startKey, goalKey);
  const h0 = computeHeuristic(start.x, start.y, goal.x, goal.y, heuristic);

  return {
    gridSize,
    start,
    goal,
    heuristic,
    obstacles,
    openSet: [startKey],
    closedSet: [],
    gScores: { [startKey]: 0 },
    hScores: { [startKey]: h0 },
    fScores: { [startKey]: h0 },
    cameFrom: {},
    currentNode: startKey,
    lastEvaluatedNeighbors: [],
    reconstructedPath: startKey === goalKey ? [startKey] : [],
    searchStatus: startKey === goalKey ? "path_found" : "searching",
    stepCount: 0,
    pathCost: 0,
  };
}

export function stepAStarSim(
  prevState: AStarSimState,
  params: Record<string, number | string | boolean>,
  stepIndex: number,
  transitionBase: number
): { nextState: AStarSimState; updatedParams: Record<string, number | string | boolean>; transitions: M82StateTransition[]; done: boolean } {
  if (prevState.searchStatus !== "searching") {
    return { nextState: prevState, updatedParams: { ...params }, transitions: [], done: true };
  }

  const now = Date.now();
  const obstacleSet = new Set(prevState.obstacles);
  const openSet = [...prevState.openSet];
  const closedSet = [...prevState.closedSet];
  const closedLookup = new Set(closedSet);
  const gScores = { ...prevState.gScores };
  const hScores = { ...prevState.hScores };
  const fScores = { ...prevState.fScores };
  const cameFrom = { ...prevState.cameFrom };
  const goalKey = cellKey(prevState.goal.x, prevState.goal.y);

  if (openSet.length === 0) {
    const nextState: AStarSimState = {
      ...prevState,
      currentNode: null,
      searchStatus: "unreachable",
      stepCount: prevState.stepCount + 1,
      reconstructedPath: [],
      pathCost: -1,
    };
    return {
      nextState,
      updatedParams: { ...params },
      transitions: [
        {
          transitionIndex: transitionBase,
          stepIndex,
          timestampMs: now,
          phase: "unreachable",
          title: "Open Set Empty — Goal Unreachable",
          conceptId: "Open set",
          description: "All reachable nodes have been expanded into the Closed Set; obstacles completely block the Goal.",
          changedObjectIds: ["astar-grid"],
          beforeSummary: { openSetCount: 0, searchStatus: "searching" },
          afterSummary: { openSetCount: 0, searchStatus: "unreachable" },
          stateSnapshot: { searchStatus: "unreachable", closedSetCount: closedSet.length },
        },
      ],
      done: true,
    };
  }

  // Deterministic lowest-f selection (tie-break by lower h, then lexicographic key)
  openSet.sort((a, b) => {
    const df = (fScores[a] ?? Infinity) - (fScores[b] ?? Infinity);
    if (Math.abs(df) > 1e-9) return df;
    const dh = (hScores[a] ?? Infinity) - (hScores[b] ?? Infinity);
    if (Math.abs(dh) > 1e-9) return dh;
    return a.localeCompare(b);
  });

  const currentKey = openSet.shift()!;
  closedSet.push(currentKey);
  closedLookup.add(currentKey);

  if (currentKey === goalKey) {
    const path = tracePath(cameFrom, goalKey);
    const pathCost = gScores[goalKey] ?? path.length - 1;
    const nextState: AStarSimState = {
      ...prevState,
      openSet,
      closedSet,
      gScores,
      hScores,
      fScores,
      cameFrom,
      currentNode: currentKey,
      lastEvaluatedNeighbors: [],
      reconstructedPath: path,
      searchStatus: "path_found",
      stepCount: prevState.stepCount + 1,
      pathCost,
    };
    return {
      nextState,
      updatedParams: { ...params },
      transitions: [
        {
          transitionIndex: transitionBase,
          stepIndex,
          timestampMs: now,
          phase: "path_reconstruction",
          title: `Goal Reached! Optimal Path Length = ${path.length - 1} steps`,
          conceptId: "Path reconstruction",
          description: `Expanded Goal (${goalKey}) with g=${pathCost}. Reconstructed shortest path: ${path.join(" → ")}.`,
          changedObjectIds: ["astar-grid", "astar-path"],
          beforeSummary: { currentNode: prevState.currentNode ?? "none", searchStatus: "searching" },
          afterSummary: { currentNode: currentKey, pathLength: path.length - 1, searchStatus: "path_found" },
          stateSnapshot: { reconstructedPath: path, pathCost },
        },
      ],
      done: true,
    };
  }

  const cur = parseCell(currentKey);
  const dirs = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ];
  const evaluatedNeighbors: string[] = [];

  for (const [dx, dy] of dirs) {
    const nx = cur.x + dx!;
    const ny = cur.y + dy!;
    if (nx < 0 || nx >= prevState.gridSize || ny < 0 || ny >= prevState.gridSize) continue;
    const nKey = cellKey(nx, ny);
    if (obstacleSet.has(nKey) || closedLookup.has(nKey)) continue;

    evaluatedNeighbors.push(nKey);
    const tentativeG = (gScores[currentKey] ?? 0) + 1;
    if (tentativeG < (gScores[nKey] ?? Infinity)) {
      cameFrom[nKey] = currentKey;
      gScores[nKey] = tentativeG;
      const h = computeHeuristic(nx, ny, prevState.goal.x, prevState.goal.y, prevState.heuristic);
      hScores[nKey] = h;
      fScores[nKey] = Number((tentativeG + h).toFixed(3));
      if (!openSet.includes(nKey)) openSet.push(nKey);
    }
  }

  const stillEmpty = openSet.length === 0;
  const partialPath = stillEmpty ? [] : tracePath(cameFrom, currentKey);
  const nextState: AStarSimState = {
    ...prevState,
    openSet,
    closedSet,
    gScores,
    hScores,
    fScores,
    cameFrom,
    currentNode: currentKey,
    lastEvaluatedNeighbors: evaluatedNeighbors,
    reconstructedPath: partialPath,
    searchStatus: stillEmpty ? "unreachable" : "searching",
    stepCount: prevState.stepCount + 1,
    pathCost: stillEmpty ? -1 : (gScores[currentKey] ?? 0),
  };

  const transitions: M82StateTransition[] = [
    {
      transitionIndex: transitionBase,
      stepIndex,
      timestampMs: now,
      phase: "node_expansion",
      title: `Expand (${currentKey}) · g=${gScores[currentKey]} h=${hScores[currentKey]} f=${fScores[currentKey]}`,
      conceptId: "Heuristic",
      description: `Popped lowest-f node (${currentKey}) from Open Set and evaluated neighbors [${evaluatedNeighbors.join(", ") || "none"}].`,
      changedObjectIds: ["astar-grid", "astar-open", "astar-closed"],
      beforeSummary: { openSetCount: prevState.openSet.length, closedSetCount: prevState.closedSet.length },
      afterSummary: { currentNode: currentKey, openSetCount: openSet.length, closedSetCount: closedSet.length },
      stateSnapshot: { currentNode: currentKey, f: fScores[currentKey], evaluatedNeighbors },
    },
  ];

  return { nextState, updatedParams: { ...params }, transitions, done: stillEmpty };
}

// ── E. KINEMATICS / SYSTEM DYNAMICS FALLBACK ENGINE ──────────────────────────────────────────

export interface KinematicsSimState {
  time: number;
  position: number;
  velocity: number;
  acceleration: number;
  kineticEnergy: number;
  mass: number;
  force: number;
  gravity: number;
  dt: number;
}

export function initKinematicsSim(params: Record<string, number | string | boolean>): KinematicsSimState {
  const mass = Math.max(0.1, Number(params.mass ?? 2));
  const force = Number(params.force ?? 10);
  const velocity = Number(params.velocity ?? 0);
  const gravity = Number(params.gravity ?? 9.81);
  const dt = Math.max(0.05, Number(params.dt ?? 0.5));
  const acceleration = r6(force / mass);
  const kineticEnergy = r6(0.5 * mass * velocity * velocity);
  return { time: 0, position: 0, velocity, acceleration, kineticEnergy, mass, force, gravity, dt };
}

export function stepKinematicsSim(
  prev: KinematicsSimState,
  params: Record<string, number | string | boolean>,
  stepIndex: number,
  transitionBase: number
): { nextState: KinematicsSimState; updatedParams: Record<string, number | string | boolean>; transitions: M82StateTransition[]; done: boolean } {
  const mass = Math.max(0.1, Number(params.mass ?? prev.mass));
  const force = Number(params.force ?? prev.force);
  const gravity = Number(params.gravity ?? prev.gravity);
  const dt = Math.max(0.05, Number(params.dt ?? prev.dt));
  const acceleration = r6(force / mass);
  const position = r6(prev.position + prev.velocity * dt + 0.5 * acceleration * dt * dt);
  const velocity = r6(prev.velocity + acceleration * dt);
  const time = r6(prev.time + dt);
  const kineticEnergy = r6(0.5 * mass * velocity * velocity);

  const nextState: KinematicsSimState = { time, position, velocity, acceleration, kineticEnergy, mass, force, gravity, dt };
  return {
    nextState,
    updatedParams: { ...params },
    transitions: [
      {
        transitionIndex: transitionBase,
        stepIndex,
        timestampMs: Date.now(),
        phase: "kinematic_integration",
        title: `t=${time}s · x=${position}m · v=${velocity}m/s · a=${acceleration}m/s²`,
        conceptId: "Kinematics",
        description: `Integrated a = F/m = ${acceleration} m/s² over dt=${dt}s -> KE = ${kineticEnergy} J.`,
        changedObjectIds: ["gen-core", "gen-mech", "gen-out"],
        beforeSummary: { time: prev.time, position: prev.position, velocity: prev.velocity },
        afterSummary: { time, position, velocity, acceleration, kineticEnergy },
        stateSnapshot: { time, position, velocity, acceleration, kineticEnergy },
      },
    ],
    done: false,
  };
}
