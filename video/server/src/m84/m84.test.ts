import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { describe, it } from "node:test";
import {
  benchmarkM84Algorithms,
  compareM84Algorithms,
  evaluateM84MathModule,
  evaluateSafeExpression,
  executeM84Algorithm,
  hexToBinary256,
  inspectBitcoinCryptoLab,
  listM84Algorithms,
  M84ExperimentStore,
  modPowBigInt,
  numericalDerivativeSafe,
  numericalIntegralSimpsonSafe,
  runEducationalRsaDemo,
} from "./index.js";
import { handleM69V1Request, type M69ApiResponse } from "../m69/router.js";

describe("M8.4 Interactive Algorithm & Mathematics Lab", () => {
  it("registers all 36 required algorithms across all 6 categories with complete metadata", () => {
    const all = listM84Algorithms();
    assert.equal(all.length, 36);
    const categories = new Set(all.map((a) => a.category));
    assert.deepEqual(
      categories,
      new Set(["sorting", "searching", "graph", "data_structures", "cryptography", "optimization"])
    );
    for (const def of all) {
      assert.ok(def.algorithmId);
      assert.ok(def.complexity.timeWorst);
      assert.ok(def.correctnessInvariants.length > 0);
      assert.ok(def.educationalExplanation.length > 10);
    }
  });

  it("verifies all 6 sorting algorithms across empty, duplicates, negatives, sorted, and random arrays", () => {
    const sortIds = ["bubble_sort", "selection_sort", "insertion_sort", "merge_sort", "quick_sort", "heap_sort"];
    const datasets: number[][] = [
      [],
      [7],
      [5, 2, 5, 1, 2, 5, 0],
      [-10, -3, -50, 0, 4, -3, 12],
      [1, 2, 3, 4, 5, 6],
      [99, -4, 18, 42, 7, 7, -100, 3, 25, 14],
    ];

    for (const id of sortIds) {
      for (const arr of datasets) {
        const res = executeM84Algorithm(id, { array: arr });
        assert.equal(res.verified, true, `${id} failed verification on [${arr.join(",")}]`);
        const expected = [...arr].sort((a, b) => a - b);
        assert.deepEqual((res.output as { sorted: number[] }).sorted, expected, `${id} output mismatch`);
        if (arr.length > 1) {
          assert.ok(res.comparisons > 0, `${id} must record real comparisons`);
        }
      }
    }
  });

  it("verifies Linear Search and Binary Search on present, absent, boundary, and duplicate targets", () => {
    const sorted = [2, 5, 5, 11, 18, 25, 42];
    for (const algo of ["linear_search", "binary_search"]) {
      // First element boundary
      const first = executeM84Algorithm(algo, { array: sorted, target: 2 });
      assert.equal(first.verified, true);
      assert.equal((first.output as { foundIndex: number }).foundIndex, 0);

      // Last element boundary
      const last = executeM84Algorithm(algo, { array: sorted, target: 42 });
      assert.equal(last.verified, true);
      assert.equal((last.output as { foundIndex: number }).foundIndex, 6);

      // Duplicate value
      const dup = executeM84Algorithm(algo, { array: sorted, target: 5 });
      assert.equal(dup.verified, true);
      assert.ok([1, 2].includes((dup.output as { foundIndex: number }).foundIndex));

      // Absent target
      const absent = executeM84Algorithm(algo, { array: sorted, target: 99 });
      assert.equal(absent.verified, true);
      assert.equal((absent.output as { foundIndex: number }).foundIndex, -1);
    }
  });

  it("verifies Graph algorithms on cycles, disconnected nodes, unreachable targets, and weighted edges", () => {
    // Cycle + disconnected node Z
    const cyclicGraph = { A: ["B"], B: ["C"], C: ["A"], Z: [] };
    const bfsRes = executeM84Algorithm("bfs", { graph: cyclicGraph, start: "A", goal: "Z" });
    assert.equal(bfsRes.verified, true);
    assert.equal((bfsRes.output as { goalReached: boolean }).goalReached, false);
    assert.deepEqual((bfsRes.output as { order: string[] }).order, ["A", "B", "C"]);

    const dfsRes = executeM84Algorithm("dfs", { graph: cyclicGraph, start: "A", goal: "C" });
    assert.equal(dfsRes.verified, true);
    assert.equal((dfsRes.output as { goalReached: boolean }).goalReached, true);

    // Dijkstra shortest path verification
    const dijk = executeM84Algorithm("dijkstra", { start: "A", goal: "E" });
    assert.equal(dijk.verified, true);
    assert.equal((dijk.output as { goalDistance: number }).goalDistance, 10); // A->C(2)->B(1)->D(5)->E(2) = 10
    assert.deepEqual((dijk.output as { path: string[] }).path, ["A", "C", "B", "D", "E"]);

    // Dijkstra rejects negative weights cleanly
    assert.throws(() =>
      executeM84Algorithm("dijkstra", { edges: [{ from: "A", to: "B", weight: -3 }], start: "A" })
    );

    // Bellman-Ford handles negative weights and detects negative cycle
    const bfCycle = executeM84Algorithm("bellman_ford", {
      nodes: ["A", "B", "C"],
      edges: [
        { from: "A", to: "B", weight: 1 },
        { from: "B", to: "C", weight: -3 },
        { from: "C", to: "A", weight: 1 },
      ],
      start: "A",
    });
    assert.equal((bfCycle.output as { hasNegativeCycle: boolean }).hasNegativeCycle, true);

    // Prim & Kruskal agree on exact MST weight
    const prim = executeM84Algorithm("prim", {});
    const kruskal = executeM84Algorithm("kruskal", {});
    assert.equal(
      (prim.output as { totalWeight: number }).totalWeight,
      (kruskal.output as { totalWeight: number }).totalWeight
    );
    assert.equal((kruskal.output as { totalWeight: number }).totalWeight, 10);

    // Topological sort detects cycles vs valid DAG
    const topoDag = executeM84Algorithm("topological_sort", {});
    assert.equal((topoDag.output as { hasCycle: boolean }).hasCycle, false);
    const topoCycle = executeM84Algorithm("topological_sort", {
      nodes: ["X", "Y"],
      edges: [{ from: "X", to: "Y" }, { from: "Y", to: "X" }],
    });
    assert.equal((topoCycle.output as { hasCycle: boolean }).hasCycle, true);

    // A* search integration with M8.2
    const astar = executeM84Algorithm("a_star", {});
    assert.equal(astar.verified, true);
  });

  it("verifies interactive Data Structures (BST 50,30,70,20,40,60,80, Hash Table collisions, Stack, Heap, Trie)", () => {
    const bst = executeM84Algorithm("ds_bst", {
      insert: [50, 30, 70, 20, 40, 60, 80],
      delete: [20],
      search: 60,
    });
    assert.equal(bst.verified, true);
    const bstOut = bst.output as { inorder: number[]; found: boolean; nodes: Array<{ key: number }> };
    assert.deepEqual(bstOut.inorder, [30, 40, 50, 60, 70, 80]);
    assert.equal(bstOut.found, true);
    assert.equal(bstOut.nodes.length, 6);

    const hash = executeM84Algorithm("ds_hash_table", {
      bucketCount: 3,
      keys: ["a", "b", "c", "d", "e"],
    });
    assert.equal(hash.verified, true);
    assert.ok((hash.output as { collisionCount: number }).collisionCount >= 2);

    const stack = executeM84Algorithm("ds_stack", {
      ops: [{ op: "push", value: 1 }, { op: "push", value: 2 }, { op: "pop" }, { op: "push", value: 3 }],
    });
    assert.deepEqual((stack.output as { stack: number[]; popped: number[] }).stack, [1, 3]);
    assert.deepEqual((stack.output as { popped: number[] }).popped, [2]);

    const heap = executeM84Algorithm("ds_heap", { values: [9, 2, 7, 1, 5], extractCount: 3 });
    assert.deepEqual((heap.output as { extracted: number[] }).extracted, [1, 2, 5]);

    const trie = executeM84Algorithm("ds_trie", { words: ["block", "bitcoin", "binary", "hash"], prefix: "bi" });
    assert.deepEqual((trie.output as { matches: string[] }).matches.sort(), ["binary", "bitcoin"]);
  });

  it("verifies Mathematics Engine against independently hand-computed exact values", () => {
    const gcd = evaluateM84MathModule("gcd_euclidean", { a: 252, b: 105 });
    assert.equal(gcd.result.gcd, 21);
    assert.equal(gcd.numericalVerification.verified, true);

    const pf = evaluateM84MathModule("prime_factorization", { n: 360 });
    assert.deepEqual(pf.result.factors, [2, 2, 2, 3, 3, 5]);

    assert.equal(modPowBigInt(5n, 117n, 19n), 1n);

    const fib = evaluateM84MathModule("fibonacci_sequence", { count: 8 });
    assert.deepEqual(fib.result.sequence, [0, 1, 1, 2, 3, 5, 8, 13]);

    const quad = evaluateM84MathModule("quadratic_equation", { a: 1, b: -3, c: 2 });
    assert.deepEqual(quad.result.roots, [1, 2]);
    assert.equal(quad.numericalVerification.verified, true);

    const mat = evaluateM84MathModule("matrix_operations", { m11: 2, m12: 1, m21: 1, m22: 3, vx: 1, vy: 2 });
    assert.equal(mat.result.determinant, 5);
    assert.deepEqual(mat.result.transformedVector, [4, 7]);

    // Derivative of x^3 - 3*x at x = 1.5 -> 3*(1.5)^2 - 3 = 3.75
    const deriv = numericalDerivativeSafe("x^3 - 3*x", 1.5);
    assert.ok(Math.abs(deriv.derivative - 3.75) < 1e-4, `Expected 3.75, got ${deriv.derivative}`);

    // Definite integral of x^2 from 0 to 3 -> 3^3 / 3 = 9.0
    const integ = numericalIntegralSimpsonSafe("x^2", 0, 3, 30);
    assert.ok(Math.abs(integ.area - 9.0) < 1e-5, `Expected 9.0, got ${integ.area}`);

    const stats = evaluateM84MathModule("descriptive_stats", { samples: [2, 4, 4, 4, 5, 5, 7, 9] });
    assert.equal(stats.result.mean, 5);
    assert.equal(stats.result.variance, 4);
    assert.equal(stats.result.stdDev, 2);

    const geom = evaluateM84MathModule("geometric_2d_transform", { angleDeg: 90, scale: 2 });
    assert.equal(geom.numericalVerification.verified, true);
  });

  it("verifies Safe Expression Parser security — zero eval/Function & rejects all injection/DoS attacks", () => {
    const ok = evaluateSafeExpression("2*x^2 + sin(0) + sqrt(16) - 1", { x: 3 });
    assert.equal(ok.value, 21);
    assert.equal(ok.parserType, "recursive_descent_safe_ast");

    const maliciousInputs = [
      "eval('1+1')",
      "Function('return process')()",
      "process.exit(1)",
      "require('fs')",
      "__proto__.polluted",
      "constructor.constructor('return 1')()",
      "1; alert(1)",
      "\"string\"",
      "x[0]",
      "a".repeat(250),
      "(".repeat(30) + "1" + ")".repeat(30),
      "1 ++* 2",
      "1 / 0",
    ];

    for (const bad of maliciousInputs) {
      assert.throws(() => evaluateSafeExpression(bad, { x: 2 }), `Security failure: parser accepted "${bad.slice(0, 30)}"`);
    }
  });

  it("verifies Cryptography Lab: NIST SHA-256 vectors, 256-bit binary, Merkle root, RSA round-trip, and Hashing != Encryption", () => {
    // NIST FIPS 180-4 test vectors
    const emptyLab = inspectBitcoinCryptoLab({ inputText: "" });
    assert.equal(
      emptyLab.sha256Inspection.hex,
      "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855"
    );
    assert.equal(emptyLab.sha256Inspection.bitLength, 256);
    assert.equal(hexToBinary256(emptyLab.sha256Inspection.hex).length, 256);

    const abcLab = inspectBitcoinCryptoLab({ inputText: "abc" });
    assert.equal(
      abcLab.sha256Inspection.hex,
      "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad"
    );
    assert.match(abcLab.conceptDistinctions.hashing, /NOT encryption/i);
    assert.match(abcLab.simplifiedMiningNotice, /simplified/i);
    assert.equal(abcLab.merkleTree.merkleRoot.length, 64);

    const rsa = runEducationalRsaDemo({ p: 61, q: 53, e: 17, message: 65 });
    assert.equal(rsa.modulusN, 3233);
    assert.equal(rsa.ciphertext, 2790);
    assert.equal(rsa.decryptedMessage, 65);
    assert.equal(rsa.roundTripVerified, true);
  });

  it("verifies Algorithm Comparison, Reproducible Benchmarks, Optimization, Semantic Isolation & JSON/CSV Export", () => {
    const cmp = compareM84Algorithms({
      algorithmIds: ["bubble_sort", "merge_sort", "quick_sort"],
      input: { array: [42, 17, 9, 88, 3, 21, 55, 11] },
    });
    assert.equal(cmp.outputsMatch, true);
    assert.equal(cmp.runs.length, 3);
    assert.match(cmp.empiricalVsAsymptoticNote, /Big-O/i);

    const bench = benchmarkM84Algorithms({
      algorithmIds: ["bubble_sort", "merge_sort"],
      sizes: [10, 30, 60],
      seed: 2026,
    });
    assert.equal(bench.series.length, 2);
    const bubble60 = bench.series[0]!.points[2]!.comparisons;
    const merge60 = bench.series[1]!.points[2]!.comparisons;
    assert.ok(bubble60 > merge60, `Expected Bubble (${bubble60}) > Merge (${merge60}) comparisons at n=60`);

    // Gradient Descent comparison (good lr vs small lr)
    const gdGood = executeM84Algorithm("opt_gradient_descent", { a: 1, b: -4, c: 5, startX: 8, learningRate: 0.2, iterations: 25 });
    assert.equal((gdGood.output as { converged: boolean }).converged, true);

    // Dynamic programming 0/1 knapsack + Greedy interval selection
    const dp = executeM84Algorithm("opt_dynamic_programming", { weights: [2, 3, 4, 5], values: [3, 4, 5, 6], capacity: 5 });
    assert.equal((dp.output as { maxValue: number }).maxValue, 7);
    const greedy = executeM84Algorithm("opt_greedy", {});
    assert.equal(greedy.verified, true);

    // Semantic regression: Bitcoin != Genetic != A*
    const btcExec = executeM84Algorithm("crypto_sha256", {});
    const gaExec = executeM84Algorithm("opt_genetic_algorithm", {});
    assert.equal(btcExec.semanticContext.normalizedConceptId, "bitcoin_proof_of_work");
    assert.equal(gaExec.semanticContext.normalizedConceptId, "genetic_algorithm");

    // Persistence + JSON/CSV export
    const tmpFile = path.join(os.tmpdir(), `m84-exp-${Date.now()}.json`);
    const store = new M84ExperimentStore(tmpFile);
    const saved = store.create({
      name: "Sort Compare Test",
      kind: "comparison",
      algorithmIds: ["bubble_sort", "merge_sort"],
      input: { size: 8 },
      resultSummary: { outputsMatch: true, winner: cmp.winnerByComparisons },
    });
    const expJson = store.exportExperiment(saved.experimentId, "json");
    const expCsv = store.exportExperiment(saved.experimentId, "csv");
    assert.ok(expJson.body.includes(saved.experimentId));
    assert.ok(expCsv.body.includes("experimentId"));
    if (fs.existsSync(tmpFile)) fs.unlinkSync(tmpFile);
  });

  it("serves all live M6.9 API v1 /api/v1/lab/* endpoints with canonical envelopes", async () => {
    const db = new DatabaseSync(":memory:");
    const user = { id: "m84-tester", email: "m84@local", role: "admin" as const };
    const call = async (method: string, reqPath: string, body?: Record<string, unknown>) => {
      let status = 200;
      let payload: any = null;
      const res: M69ApiResponse = {
        status(s: number) { status = s; return this; },
        json(j: unknown) { payload = j; },
      };
      await handleM69V1Request(db, { method, path: reqPath, user, body }, res);
      return { status, payload };
    };

    const list = await call("GET", "/api/v1/lab/algorithms");
    assert.equal(list.status, 200);
    assert.equal(list.payload.data.total, 36);

    const exec = await call("POST", "/api/v1/lab/algorithms/execute", {
      algorithmId: "merge_sort",
      input: { array: [9, 1, 5, 2] },
    });
    assert.equal(exec.status, 200);
    assert.deepEqual(exec.payload.data.output.sorted, [1, 2, 5, 9]);

    const unsafeExpr = await call("POST", "/api/v1/lab/expression/evaluate", {
      expression: "eval('process.exit(1)')",
    });
    assert.equal(unsafeExpr.status, 400);
    assert.equal(unsafeExpr.payload.success, false);

    const cryptoRes = await call("POST", "/api/v1/lab/crypto/inspect", { inputText: "abc", nonce: 0, difficultyZeros: 2 });
    assert.equal(cryptoRes.status, 200);
    assert.equal(
      cryptoRes.payload.data.sha256Inspection.hex,
      "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad"
    );
    db.close();
  });
});
