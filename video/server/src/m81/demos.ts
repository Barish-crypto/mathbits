/**
 * M8.1 — Real Deterministic Computation Engines for the 3 Mandatory Interactive Demonstrations:
 *   A. Bitcoin Proof-of-Work (REAL Node crypto SHA-256 double hash!)
 *   B. Artificial Neural Network (REAL 2->2->1 forward propagation with adjustable weights/activation!)
 *   C. Genetic Algorithm (REAL evolutionary population with fitness, selection, crossover, mutation!)
 */
import crypto from "node:crypto";

// ── A. BITCOIN PROOF OF WORK (REAL DOUBLE SHA-256) ───────────────────────────────────────────

export interface BitcoinPowParams {
  blockNumber: number;
  prevHash: string;
  merkleRoot: string;
  timestamp: number;
  difficultyZeros: number; // 1..4 leading hex zeros for interactive responsiveness
  nonce: number;
}

export interface BitcoinPowState {
  params: BitcoinPowParams;
  serializedHeader: string;
  firstSha256: string;
  doubleSha256: string;
  targetPrefix: string;
  targetHex: string;
  leadingZeros: number;
  isValidBlock: boolean;
  attemptsChecked: number;
  history: Array<{ nonce: number; hashPrefix: string; valid: boolean }>;
}

export function doubleSha256Hex(payload: string): { first: string; second: string } {
  const firstBuf = crypto.createHash("sha256").update(payload, "utf-8").digest();
  const secondBuf = crypto.createHash("sha256").update(firstBuf).digest();
  return { first: firstBuf.toString("hex"), second: secondBuf.toString("hex") };
}

export function countLeadingHexZeros(hex: string): number {
  let count = 0;
  for (const ch of hex) {
    if (ch === "0") count += 1;
    else break;
  }
  return count;
}

export function computeBitcoinPowState(
  partial?: Partial<BitcoinPowParams>,
  priorHistory: Array<{ nonce: number; hashPrefix: string; valid: boolean }> = []
): BitcoinPowState {
  const difficultyZeros = Math.max(1, Math.min(4, Math.round(Number(partial?.difficultyZeros ?? 2))));
  const params: BitcoinPowParams = {
    blockNumber: Math.max(1, Math.round(Number(partial?.blockNumber ?? 840000))),
    prevHash: String(partial?.prevHash ?? "0000000000000000000320283a032748cef8bc2789c245297cfa8673e24d2391"),
    merkleRoot: String(partial?.merkleRoot ?? "4a5e1e4baab89f3a32518a88c31bc87f618f76673e2cc77ab2127b7afdeda33b"),
    timestamp: Math.round(Number(partial?.timestamp ?? 1713571767)),
    difficultyZeros,
    nonce: Math.max(0, Math.round(Number(partial?.nonce ?? 0))),
  };
  const serializedHeader = `${params.blockNumber}|${params.prevHash}|${params.merkleRoot}|${params.timestamp}|${params.difficultyZeros}|${params.nonce}`;
  const { first, second } = doubleSha256Hex(serializedHeader);
  const targetPrefix = "0".repeat(difficultyZeros);
  const targetHex = targetPrefix + "f".repeat(64 - difficultyZeros);
  const leadingZeros = countLeadingHexZeros(second);
  const isValidBlock = second.startsWith(targetPrefix);

  const nextEntry = { nonce: params.nonce, hashPrefix: second.slice(0, 12), valid: isValidBlock };
  const history = [...priorHistory.filter((h) => h.nonce !== params.nonce).slice(-7), nextEntry];

  return {
    params,
    serializedHeader,
    firstSha256: first,
    doubleSha256: second,
    targetPrefix,
    targetHex,
    leadingZeros,
    isValidBlock,
    attemptsChecked: history.length,
    history,
  };
}

export function mineNextValidBitcoinNonce(
  partial: Partial<BitcoinPowParams>,
  maxIterations = 100_000
): BitcoinPowState {
  const startNonce = Math.max(0, Math.round(Number(partial.nonce ?? 0)));
  const difficultyZeros = Math.max(1, Math.min(4, Math.round(Number(partial.difficultyZeros ?? 2))));
  const targetPrefix = "0".repeat(difficultyZeros);
  const blockNumber = Math.max(1, Math.round(Number(partial.blockNumber ?? 840000)));
  const prevHash = String(partial.prevHash ?? "0000000000000000000320283a032748cef8bc2789c245297cfa8673e24d2391");
  const merkleRoot = String(partial.merkleRoot ?? "4a5e1e4baab89f3a32518a88c31bc87f618f76673e2cc77ab2127b7afdeda33b");
  const timestamp = Math.round(Number(partial.timestamp ?? 1713571767));

  const sampleHistory: Array<{ nonce: number; hashPrefix: string; valid: boolean }> = [];
  for (let i = 1; i <= maxIterations; i++) {
    const candidateNonce = startNonce + i;
    const header = `${blockNumber}|${prevHash}|${merkleRoot}|${timestamp}|${difficultyZeros}|${candidateNonce}`;
    const { second } = doubleSha256Hex(header);
    const valid = second.startsWith(targetPrefix);
    if (sampleHistory.length < 6 || valid) {
      sampleHistory.push({ nonce: candidateNonce, hashPrefix: second.slice(0, 12), valid });
    }
    if (valid) {
      const state = computeBitcoinPowState(
        { blockNumber, prevHash, merkleRoot, timestamp, difficultyZeros, nonce: candidateNonce },
        sampleHistory.slice(0, -1)
      );
      state.attemptsChecked = i;
      return state;
    }
  }
  return computeBitcoinPowState({ ...partial, nonce: startNonce + maxIterations }, sampleHistory);
}

// ── B. ARTIFICIAL NEURAL NETWORK (REAL 2->2->1 FORWARD PROPAGATION) ──────────────────────────

export interface NeuralNetworkParams {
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
  activation: "relu" | "sigmoid" | "tanh";
}

export interface NeuralNetworkState {
  params: NeuralNetworkParams;
  z1: [number, number];
  a1: [number, number];
  zOut: number;
  yHat: number;
}

function applyActivation(z: number, fn: "relu" | "sigmoid" | "tanh"): number {
  if (fn === "relu") return Math.max(0, z);
  if (fn === "tanh") return Math.tanh(z);
  return 1 / (1 + Math.exp(-z));
}

export function computeNeuralNetworkState(partial?: Partial<NeuralNetworkParams>): NeuralNetworkState {
  const params: NeuralNetworkParams = {
    x0: Number(partial?.x0 ?? 1.0),
    x1: Number(partial?.x1 ?? 0.5),
    w11: Number(partial?.w11 ?? 0.6),
    w12: Number(partial?.w12 ?? -0.4),
    w21: Number(partial?.w21 ?? 0.3),
    w22: Number(partial?.w22 ?? 0.8),
    b1: Number(partial?.b1 ?? 0.1),
    b2: Number(partial?.b2 ?? -0.15),
    wo1: Number(partial?.wo1 ?? 0.7),
    wo2: Number(partial?.wo2 ?? -0.5),
    bo: Number(partial?.bo ?? 0.05),
    activation:
      partial?.activation === "sigmoid" || partial?.activation === "tanh" ? partial.activation : "relu",
  };

  const z1_0 = Number((params.w11 * params.x0 + params.w12 * params.x1 + params.b1).toFixed(4));
  const z1_1 = Number((params.w21 * params.x0 + params.w22 * params.x1 + params.b2).toFixed(4));
  const a1_0 = Number(applyActivation(z1_0, params.activation).toFixed(4));
  const a1_1 = Number(applyActivation(z1_1, params.activation).toFixed(4));
  const zOut = Number((params.wo1 * a1_0 + params.wo2 * a1_1 + params.bo).toFixed(4));
  const yHat = Number((1 / (1 + Math.exp(-zOut))).toFixed(4));

  return {
    params,
    z1: [z1_0, z1_1],
    a1: [a1_0, a1_1],
    zOut,
    yHat,
  };
}

// ── C. GENETIC ALGORITHM (REAL EVOLUTIONARY OPTIMIZATION) ────────────────────────────────────

export interface GeneticIndividual {
  id: string;
  bits: string; // 6-bit chromosome (0..63), target = "111111" (or peak fitness)
  decimalValue: number;
  fitness: number; // number of matching bits vs target "101101" (0..6) + normalized score
  selected?: boolean;
  mutatedBitIndex?: number | null;
}

export interface GeneticAlgorithmParams {
  targetBits: string;
  mutationRate: number; // 0..0.5
  crossoverPoint: number; // 1..5
  generation: number;
  seed: number;
}

export interface GeneticAlgorithmState {
  params: GeneticAlgorithmParams;
  population: GeneticIndividual[];
  selectedParents: [GeneticIndividual, GeneticIndividual];
  crossoverOffspring: [string, string];
  bestFitness: number;
  averageFitness: number;
  generationHistory: Array<{ generation: number; bestFitness: number; avgFitness: number }>;
}

function lcg(seed: number): () => number {
  let s = (seed >>> 0) || 1337;
  return () => {
    s = (1664525 * s + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function scoreChromosome(bits: string, target: string): number {
  let matches = 0;
  for (let i = 0; i < target.length; i++) {
    if (bits[i] === target[i]) matches += 1;
  }
  return Number(((matches / target.length) * 100).toFixed(1));
}

function makeIndividual(id: string, bits: string, target: string, mutatedBitIndex: number | null = null): GeneticIndividual {
  return {
    id,
    bits,
    decimalValue: parseInt(bits, 2),
    fitness: scoreChromosome(bits, target),
    mutatedBitIndex,
  };
}

export function computeGeneticAlgorithmState(
  partial?: Partial<GeneticAlgorithmParams>
): GeneticAlgorithmState {
  const targetBits = /^[01]{6}$/.test(String(partial?.targetBits ?? ""))
    ? String(partial!.targetBits)
    : "101101";
  const mutationRate = Math.max(0, Math.min(0.5, Number(partial?.mutationRate ?? 0.15)));
  const crossoverPoint = Math.max(1, Math.min(5, Math.round(Number(partial?.crossoverPoint ?? 3))));
  const targetGen = Math.max(0, Math.min(30, Math.round(Number(partial?.generation ?? 0))));
  const seed = Math.round(Number(partial?.seed ?? 42));

  const rand = lcg(seed);
  const initialBits = ["000100", "011000", "100010", "001110", "110000", "010011"];
  let pop: GeneticIndividual[] = initialBits.map((b, idx) => makeIndividual(`G0-I${idx + 1}`, b, targetBits));
  const generationHistory: Array<{ generation: number; bestFitness: number; avgFitness: number }> = [];

  const summarize = (list: GeneticIndividual[], gen: number) => {
    const best = Math.max(...list.map((i) => i.fitness));
    const avg = Number((list.reduce((acc, i) => acc + i.fitness, 0) / list.length).toFixed(1));
    generationHistory.push({ generation: gen, bestFitness: best, avgFitness: avg });
    return { best, avg };
  };

  let stats = summarize(pop, 0);
  let parents: [GeneticIndividual, GeneticIndividual] = [pop[0]!, pop[1]!];
  let offspringPair: [string, string] = [pop[0]!.bits, pop[1]!.bits];

  for (let g = 1; g <= targetGen; g++) {
    const sorted = [...pop].sort((a, b) => b.fitness - a.fitness);
    const p1 = { ...sorted[0]!, selected: true };
    const p2 = { ...sorted[1]!, selected: true };
    parents = [p1, p2];

    const c1Raw = p1.bits.slice(0, crossoverPoint) + p2.bits.slice(crossoverPoint);
    const c2Raw = p2.bits.slice(0, crossoverPoint) + p1.bits.slice(crossoverPoint);
    offspringPair = [c1Raw, c2Raw];

    const mutateBits = (bits: string): { bits: string; bitIdx: number | null } => {
      const arr = bits.split("");
      let mutated: number | null = null;
      for (let i = 0; i < arr.length; i++) {
        if (rand() < mutationRate) {
          arr[i] = arr[i] === "1" ? "0" : "1";
          mutated = i;
        }
      }
      return { bits: arr.join(""), bitIdx: mutated };
    };

    const nextPop: GeneticIndividual[] = [
      makeIndividual(`G${g}-I1`, p1.bits, targetBits, null), // Elitism preserves best parent
      makeIndividual(`G${g}-I2`, p2.bits, targetBits, null),
    ];

    for (let k = 0; k < 4; k++) {
      const base = k % 2 === 0 ? c1Raw : c2Raw;
      const m = mutateBits(base);
      nextPop.push(makeIndividual(`G${g}-I${k + 3}`, m.bits, targetBits, m.bitIdx));
    }

    pop = nextPop;
    stats = summarize(pop, g);
  }

  const finalSorted = [...pop].sort((a, b) => b.fitness - a.fitness);
  finalSorted[0]!.selected = true;
  finalSorted[1]!.selected = true;
  if (targetGen === 0) {
    parents = [finalSorted[0]!, finalSorted[1]!];
    offspringPair = [
      parents[0].bits.slice(0, crossoverPoint) + parents[1].bits.slice(crossoverPoint),
      parents[1].bits.slice(0, crossoverPoint) + parents[0].bits.slice(crossoverPoint),
    ];
  }

  return {
    params: { targetBits, mutationRate, crossoverPoint, generation: targetGen, seed },
    population: pop,
    selectedParents: parents,
    crossoverOffspring: offspringPair,
    bestFitness: stats.best,
    averageFitness: stats.avg,
    generationHistory,
  };
}
