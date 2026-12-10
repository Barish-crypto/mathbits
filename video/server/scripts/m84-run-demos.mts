/**
 * M8.4 — Real 6-Laboratory Demonstrations Runner
 * Executes all 6 required real interactive demonstrations and persists verifiable evidence JSON.
 */
import fs from "node:fs";
import path from "node:path";
import {
  benchmarkM84Algorithms,
  compareM84Algorithms,
  evaluateM84MathModule,
  evaluateSafeExpression,
  executeM84Algorithm,
  inspectBitcoinCryptoLab,
} from "../src/m84/index.js";

const outDir = path.resolve(process.cwd(), "data", "m84_demos");
fs.mkdirSync(outDir, { recursive: true });

// 1. Sorting Algorithm Laboratory
const demo1Sorting = {
  demo: "1. Sorting Algorithm Laboratory",
  mergeSortTrace: executeM84Algorithm("merge_sort", { array: [38, 27, 43, 3, 9, 82, 10] }),
  sideBySideComparison: compareM84Algorithms({
    algorithmIds: ["bubble_sort", "merge_sort", "quick_sort"],
    input: { array: [38, 27, 43, 3, 9, 82, 10] },
  }),
  multiSizeBenchmark: benchmarkM84Algorithms({
    algorithmIds: ["bubble_sort", "merge_sort", "quick_sort"],
    sizes: [10, 25, 50, 100],
    seed: 2026,
  }),
};

// 2. Graph Search Laboratory
const demo2Graph = {
  demo: "2. Graph Search Laboratory",
  dijkstra: executeM84Algorithm("dijkstra", { start: "A", goal: "E" }),
  bfsVsDfs: compareM84Algorithms({
    algorithmIds: ["bfs", "dfs"],
    input: { graph: { A: ["B", "C"], B: ["D", "E"], C: ["F"], D: [], E: ["F"], F: [] }, start: "A", goal: "F" },
  }),
  aStar: executeM84Algorithm("a_star", { startX: 0, startY: 0, goalX: 6, goalY: 6 }),
};

// 3. Binary Search Tree Laboratory
const demo3Bst = {
  demo: "3. Binary Search Tree Laboratory",
  bst: executeM84Algorithm("ds_bst", { insert: [50, 30, 70, 20, 40, 60, 80], search: 60 }),
  hashTable: executeM84Algorithm("ds_hash_table", { bucketCount: 7, keys: ["alpha", "beta", "gamma", "delta", "hash", "nonce", "block"] }),
};

// 4. Mathematical Function Laboratory
const demo4Math = {
  demo: "4. Mathematical Function Laboratory",
  safeExpression: evaluateSafeExpression("2*x^2 - 3*x + 1", { x: 4 }),
  quadratic: evaluateM84MathModule("quadratic_equation", { a: 1, b: -3, c: 2 }),
  matrixTransform: evaluateM84MathModule("matrix_operations", { m11: 2, m12: 1, m21: 1, m22: 3, vx: 1, vy: 2 }),
};

// 5. Calculus Visualization Laboratory
const demo5Calculus = {
  demo: "5. Calculus Visualization Laboratory",
  derivative: evaluateM84MathModule("derivative_visualization", { expression: "x^3 - 3*x", x: 1.5 }),
  integral: evaluateM84MathModule("integral_visualization", { expression: "x^2", a: 0, b: 3, intervals: 30 }),
};

// 6. Bitcoin Cryptography Laboratory
const demo6Crypto = {
  demo: "6. Bitcoin Cryptography Laboratory",
  cryptoInspection: inspectBitcoinCryptoLab({
    inputText: "MathBits M8.4 Bitcoin Cryptography Lab",
    nonce: 0,
    difficultyZeros: 2,
    rsaMessage: 65,
  }),
};

const manifest = {
  generatedAt: new Date().toISOString(),
  demoCount: 6,
  allVerified:
    demo1Sorting.mergeSortTrace.verified &&
    demo2Graph.dijkstra.verified &&
    demo3Bst.bst.verified &&
    demo4Math.quadratic.numericalVerification.verified &&
    demo5Calculus.derivative.numericalVerification.verified &&
    demo5Calculus.integral.numericalVerification.verified &&
    demo6Crypto.cryptoInspection.rsaDemo.roundTripVerified,
  summary: {
    sortingSorted: (demo1Sorting.mergeSortTrace.output as { sorted: number[] }).sorted,
    benchmarkAtN100: demo1Sorting.multiSizeBenchmark.series.map((s) => ({
      algo: s.algorithmId,
      comparisonsAt100: s.points[s.points.length - 1]!.comparisons,
      durationMs: s.points[s.points.length - 1]!.durationMs,
    })),
    dijkstraPath: (demo2Graph.dijkstra.output as { path: string[]; goalDistance: number }).path,
    dijkstraDistance: (demo2Graph.dijkstra.output as { goalDistance: number }).goalDistance,
    bstInorder: (demo3Bst.bst.output as { inorder: number[] }).inorder,
    safeExprAt4: demo4Math.safeExpression.value,
    quadraticRoots: demo4Math.quadratic.result.roots,
    derivativeAt1_5: demo5Calculus.derivative.result.derivative,
    integralX2_0To3: demo5Calculus.integral.result.area,
    sha256Hex: demo6Crypto.cryptoInspection.sha256Inspection.hex,
    merkleRoot: demo6Crypto.cryptoInspection.merkleTree.merkleRoot,
    rsaRoundTrip: demo6Crypto.cryptoInspection.rsaDemo.roundTripVerified,
  },
};

fs.writeFileSync(path.join(outDir, "m84_demos_manifest.json"), JSON.stringify(manifest, null, 2), "utf8");
console.log(JSON.stringify(manifest, null, 2));
