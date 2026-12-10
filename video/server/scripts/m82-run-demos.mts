/**
 * M8.2 — Live Executable Simulation & Experiment Benchmark Runner
 * Runs all 4 flagship simulations + side-by-side experiment comparison + exports real JSON/CSV evidence.
 */
import fs from "node:fs";
import path from "node:path";
import { M82ExperimentManager, M82SimulationRuntime } from "../src/m82/index.js";

const outDir = path.resolve(process.cwd(), "data", "m82_demos");
fs.mkdirSync(outDir, { recursive: true });

const rt = new M82SimulationRuntime();
const mgr = new M82ExperimentManager({ storePath: path.join(outDir, "m82_demo_experiments.json"), runtime: rt });
mgr.clearAll();

// A. Bitcoin PoW (Difficulty 1 vs Difficulty 2)
const btc1 = mgr.createAndRunExperiment({
  name: "Bitcoin PoW (1 leading zero)",
  topic: "Thuật toán Bitcoin",
  parameters: { nonce: 0, difficultyZeros: 1, miningAttemptLimit: 1000 },
  steps: 200,
});
const btc2 = mgr.createAndRunExperiment({
  name: "Bitcoin PoW (2 leading zeros)",
  topic: "Thuật toán Bitcoin",
  parameters: { nonce: 0, difficultyZeros: 2, miningAttemptLimit: 3000 },
  steps: 2000,
});
const btcCmp = mgr.compareExperiments(btc1.experimentId, btc2.experimentId);

// B. Neural Network (ReLU vs Sigmoid training 12 epochs)
const nnRelu = mgr.createAndRunExperiment({
  name: "Neural Net (ReLU, lr=0.3)",
  topic: "Mạng nơ-ron nhân tạo",
  parameters: { w11: 0.6, learningRate: 0.3, activation: "relu", enableTrainingStep: true },
  steps: 12,
});
const nnSig = mgr.createAndRunExperiment({
  name: "Neural Net (Sigmoid, lr=0.3)",
  topic: "Mạng nơ-ron nhân tạo",
  parameters: { w11: 0.6, learningRate: 0.3, activation: "sigmoid", enableTrainingStep: true },
  steps: 12,
});
const nnCmp = mgr.compareExperiments(nnRelu.experimentId, nnSig.experimentId);

// C. Genetic Algorithm (Mutation 0.05 vs 0.20, fixed seed=42)
const gaLow = mgr.createAndRunExperiment({
  name: "Genetic Alg (mutation=0.05)",
  topic: "Thuật toán di truyền",
  parameters: { populationSize: 8, mutationRate: 0.05, seed: 42 },
  steps: 10,
});
const gaHigh = mgr.createAndRunExperiment({
  name: "Genetic Alg (mutation=0.20)",
  topic: "Thuật toán di truyền",
  parameters: { populationSize: 8, mutationRate: 0.2, seed: 42 },
  steps: 10,
});
const gaCmp = mgr.compareExperiments(gaLow.experimentId, gaHigh.experimentId);

// D. A* Pathfinding (Open vs Wall Obstacles vs Unreachable)
const astarOpen = mgr.createAndRunExperiment({
  name: "A* Open Grid",
  topic: "Thuật toán A* Pathfinding",
  parameters: { obstacles: "", heuristic: "manhattan" },
  steps: 100,
});
const astarWalled = mgr.createAndRunExperiment({
  name: "A* With Obstacles",
  topic: "Thuật toán A* Pathfinding",
  parameters: { obstacles: "2:0,2:1,2:2,2:3,4:3,4:4,4:5", heuristic: "manhattan" },
  steps: 100,
});
const astarBlocked = mgr.createAndRunExperiment({
  name: "A* Unreachable Goal",
  topic: "Thuật toán A* Pathfinding",
  parameters: { obstacles: "5:6,6:5", heuristic: "manhattan" },
  steps: 100,
});
const astarCmp = mgr.compareExperiments(astarOpen.experimentId, astarWalled.experimentId);

// Export real JSON & CSV artifacts
const btcCsv = mgr.exportExperiment(btc2.experimentId, "csv");
fs.writeFileSync(path.join(outDir, "bitcoin_pow_experiment.csv"), btcCsv.content, "utf-8");
const astarJson = mgr.exportExperiment(astarWalled.experimentId, "json");
fs.writeFileSync(path.join(outDir, "astar_experiment.json"), astarJson.content, "utf-8");

const summary = {
  bitcoin: {
    diff1: { nonce: btc1.observableOutputs.nonce, hash: String(btc1.observableOutputs.doubleSha256).slice(0, 16), durationMs: btc1.durationMs },
    diff2: { nonce: btc2.observableOutputs.nonce, hash: String(btc2.observableOutputs.doubleSha256).slice(0, 16), durationMs: btc2.durationMs },
    comparison: btcCmp.summary,
  },
  neuralNetwork: {
    relu: { yHat: nnRelu.observableOutputs.yHat, mseLoss: nnRelu.observableOutputs.mseLoss, durationMs: nnRelu.durationMs },
    sigmoid: { yHat: nnSig.observableOutputs.yHat, mseLoss: nnSig.observableOutputs.mseLoss, durationMs: nnSig.durationMs },
    comparison: nnCmp.summary,
  },
  geneticAlgorithm: {
    lowMut: { bestFitness: gaLow.observableOutputs.bestFitness, avg: gaLow.observableOutputs.averageFitness, durationMs: gaLow.durationMs },
    highMut: { bestFitness: gaHigh.observableOutputs.bestFitness, avg: gaHigh.observableOutputs.averageFitness, durationMs: gaHigh.durationMs },
    comparison: gaCmp.summary,
  },
  astar: {
    open: { status: astarOpen.observableOutputs.searchStatus, pathLength: astarOpen.observableOutputs.pathLength, closed: astarOpen.observableOutputs.closedSetCount, durationMs: astarOpen.durationMs },
    walled: { status: astarWalled.observableOutputs.searchStatus, pathLength: astarWalled.observableOutputs.pathLength, closed: astarWalled.observableOutputs.closedSetCount, durationMs: astarWalled.durationMs },
    unreachable: { status: astarBlocked.observableOutputs.searchStatus, pathLength: astarBlocked.observableOutputs.pathLength, durationMs: astarBlocked.durationMs },
    comparison: astarCmp.summary,
  },
};

fs.writeFileSync(path.join(outDir, "m82_demo_summary.json"), JSON.stringify(summary, null, 2), "utf-8");
console.log(JSON.stringify(summary, null, 2));
