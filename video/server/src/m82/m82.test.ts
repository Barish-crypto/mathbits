import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  M82_SIMULATION_TYPES,
  M82ExperimentManager,
  M82SimulationRuntime,
  listM82SimulationDefinitions,
  sha256Hex,
  validateM82Simulation,
  type AStarSimState,
  type BitcoinSimState,
  type GeneticSimState,
  type NeuralSimState,
} from "./index.js";
import { handleM69V1Request, type M69ApiResponse } from "../m69/router.js";

function makeMockRes() {
  let statusCode = 200;
  let body: any = null;
  const res: M69ApiResponse = {
    status(code: number) {
      statusCode = code;
      return this;
    },
    json(data: unknown) {
      body = data;
    },
  };
  return { res, get: () => ({ statusCode, body }) };
}

describe("M8.2 — Interactive Simulation Engine", () => {
  it("1. Simulation Registry exposes all 15 distinct simulation types & selects via canonical semantic context", () => {
    const defs = listM82SimulationDefinitions();
    assert.equal(defs.length, 15);
    assert.equal(M82_SIMULATION_TYPES.length, 15);

    const rt = new M82SimulationRuntime();
    const btc = rt.createSession({ topic: "Thuật toán Bitcoin" });
    const nn = rt.createSession({ topic: "Mạng nơ-ron nhân tạo" });
    const ga = rt.createSession({ topic: "Thuật toán di truyền" });
    const astar = rt.createSession({ topic: "Thuật toán A* Pathfinding" });

    assert.equal(btc.simulationId, "sim_bitcoin_pow");
    assert.equal(nn.simulationId, "sim_neural_network_ff");
    assert.equal(ga.simulationId, "sim_genetic_algorithm");
    assert.equal(astar.simulationId, "sim_astar_pathfinding");
    assert.equal(btc.validation.passed, true);
    assert.equal(nn.validation.passed, true);
    assert.equal(ga.validation.passed, true);
    assert.equal(astar.validation.passed, true);
  });

  it("2. BITCOIN: verifies SHA-256 against NIST FIPS 180-4 test vectors, avalanche effect & real proof discovery", () => {
    // Official NIST FIPS 180-4 SHA-256 test vectors
    assert.equal(
      sha256Hex(""),
      "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855"
    );
    assert.equal(
      sha256Hex("abc"),
      "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad"
    );

    const rt = new M82SimulationRuntime();
    const s0 = rt.createSession({
      topic: "Thuật toán Bitcoin",
      parameters: { nonce: 0, difficultyZeros: 2, miningAttemptLimit: 2000 },
    });
    assert.ok(s0.simplifiedEducationalNotice && s0.simplifiedEducationalNotice.includes("Simplified"));
    const st0 = s0.currentState as unknown as BitcoinSimState;

    const s1 = rt.controlSession(s0.sessionId, { action: "step_forward" });
    const st1 = s1.currentState as unknown as BitcoinSimState;
    assert.equal(st1.nonce, 1);
    assert.notEqual(st1.doubleSha256, st0.doubleSha256);
    assert.ok(st1.avalancheBitsChanged > 50, `Expected real avalanche (>50 bits flipped), got ${st1.avalancheBitsChanged}`);
    assert.ok(s1.transitions.some((t) => t.phase === "nonce_modification"));
    assert.ok(s1.transitions.some((t) => t.phase === "hash_computation"));
    assert.ok(s1.transitions.some((t) => t.phase === "block_validation"));

    const mined = rt.controlSession(s0.sessionId, { action: "run_steps", steps: 1500 });
    const stMined = mined.currentState as unknown as BitcoinSimState;
    assert.equal(stMined.isValidBlock, true);
    assert.ok(stMined.doubleSha256.startsWith("00"));
    assert.equal(mined.status, "COMPLETED");
    assert.equal(mined.validation.status, "VALID");
  });

  it("3. NEURAL NETWORK: verifies forward propagation against independently calculated math & real gradient training", () => {
    const rt = new M82SimulationRuntime();
    const s0 = rt.createSession({
      topic: "Mạng nơ-ron nhân tạo",
      parameters: { x0: 1.0, x1: 0.5, w11: 0.6, w22: 0.8, b1: 0.1, wo1: 0.7, targetY: 1.0, learningRate: 0.3, activation: "relu", enableTrainingStep: true },
    });
    const st0 = s0.currentState as unknown as NeuralSimState;

    // Independent manual verification:
    // z1_0 = 0.6*1.0 + (-0.4)*0.5 + 0.1 = 0.5 -> relu = 0.5
    // z1_1 = 0.3*1.0 + 0.8*0.5 + (-0.15) = 0.55 -> relu = 0.55
    // zOut = 0.7*0.5 + (-0.5)*0.55 + 0.05 = 0.125
    // yHat = 1 / (1 + exp(-0.125)) = 0.53120937...
    // mseLoss = 0.5 * (yHat - 1)^2 = 0.1098823...
    assert.ok(Math.abs(st0.z1[0] - 0.5) < 1e-5);
    assert.ok(Math.abs(st0.a1[0] - 0.5) < 1e-5);
    assert.ok(Math.abs(st0.z1[1] - 0.55) < 1e-5);
    assert.ok(Math.abs(st0.zOut - 0.125) < 1e-5);
    const expectedYHat = 1 / (1 + Math.exp(-0.125));
    const expectedLoss = 0.5 * (expectedYHat - 1) ** 2;
    assert.ok(Math.abs(st0.yHat - expectedYHat) < 1e-4);
    assert.ok(Math.abs(st0.mseLoss - expectedLoss) < 1e-4);

    // Weight modification updates actual computation immediately
    const sMod = rt.controlSession(s0.sessionId, {
      action: "update_parameters",
      parameters: { w11: 1.6 },
    });
    const stMod = sMod.currentState as unknown as NeuralSimState;
    assert.ok(Math.abs(stMod.z1[0] - 1.5) < 1e-5);
    assert.ok(stMod.yHat > st0.yHat);

    // Training steps decrease MSE loss
    const trained = rt.controlSession(s0.sessionId, { action: "run_steps", steps: 10 });
    const stTrained = trained.currentState as unknown as NeuralSimState;
    assert.ok(stTrained.mseLoss < stMod.mseLoss, `Expected training to reduce MSE (${stTrained.mseLoss} < ${stMod.mseLoss})`);
    assert.equal(trained.validation.passed, true);
  });

  it("4. GENETIC ALGORITHM: verifies deterministic seed reproducibility, selection, crossover, mutation & fitness improvement", () => {
    const rt = new M82SimulationRuntime();
    const a0 = rt.createSession({
      topic: "Thuật toán di truyền",
      parameters: { populationSize: 8, mutationRate: 0.15, crossoverRate: 0.9, selectionStrategy: "elitism_top2", seed: 1234 },
    });
    const b0 = rt.createSession({
      topic: "Thuật toán di truyền",
      parameters: { populationSize: 8, mutationRate: 0.15, crossoverRate: 0.9, selectionStrategy: "elitism_top2", seed: 1234 },
    });

    const aFinal = rt.controlSession(a0.sessionId, { action: "run_steps", steps: 10 });
    const bFinal = rt.controlSession(b0.sessionId, { action: "run_steps", steps: 10 });

    const gaA = aFinal.currentState as unknown as GeneticSimState;
    const gaB = bFinal.currentState as unknown as GeneticSimState;
    const gaInit = a0.currentState as unknown as GeneticSimState;

    assert.deepEqual(gaA.population, gaB.population, "Identical seed must produce 100% reproducible evolution");
    assert.equal(gaA.bestFitness, gaB.bestFitness);
    assert.ok(gaA.bestFitness >= gaInit.bestFitness, "Elitism must guarantee non-decreasing best fitness");
    assert.ok(gaA.generation >= 1);
    assert.equal(aFinal.validation.status, "VALID");
  });

  it("5. A* PATHFINDING: verifies exact optimal path on open grid, obstacle detour, and unreachable goal handling", () => {
    const rt = new M82SimulationRuntime();

    // Open grid (0,0) -> (6,6): exact Manhattan optimal length is 12 steps (13 cells)
    const open = rt.createSession({
      topic: "Thuật toán A* Pathfinding",
      parameters: { startX: 0, startY: 0, goalX: 6, goalY: 6, obstacles: "", heuristic: "manhattan" },
    });
    const openDone = rt.controlSession(open.sessionId, { action: "run_steps", steps: 100 });
    const stOpen = openDone.currentState as unknown as AStarSimState;
    assert.equal(stOpen.searchStatus, "path_found");
    assert.equal(stOpen.reconstructedPath.length - 1, 12);
    assert.equal(openDone.validation.status, "VALID");

    // Grid with obstacles forces valid obstacle-free detour
    const walled = rt.createSession({
      topic: "Thuật toán A* Pathfinding",
      parameters: { startX: 0, startY: 0, goalX: 6, goalY: 6, obstacles: "2:0,2:1,2:2,2:3,2:4,2:5", heuristic: "manhattan" },
    });
    const wallDone = rt.controlSession(walled.sessionId, { action: "run_steps", steps: 150 });
    const stWall = wallDone.currentState as unknown as AStarSimState;
    assert.equal(stWall.searchStatus, "path_found");
    assert.ok(stWall.reconstructedPath.every((cell) => !stWall.obstacles.includes(cell)));
    assert.equal(wallDone.validation.status, "VALID");

    // Completely boxed-in Goal (6,6) via obstacles at 5:6 and 6:5 terminates cleanly as unreachable
    const blocked = rt.createSession({
      topic: "Thuật toán A* Pathfinding",
      parameters: { startX: 0, startY: 0, goalX: 6, goalY: 6, obstacles: "5:6,6:5", heuristic: "manhattan" },
    });
    const blockedDone = rt.controlSession(blocked.sessionId, { action: "run_steps", steps: 150 });
    const stBlocked = blockedDone.currentState as unknown as AStarSimState;
    assert.equal(stBlocked.searchStatus, "unreachable");
    assert.equal(stBlocked.reconstructedPath.length, 0);
    assert.equal(blockedDone.status, "COMPLETED");
  });

  it("6. Runtime lifecycle: step backward, replay, reset, cancel, pause/resume & invalid parameter handling", () => {
    const rt = new M82SimulationRuntime();
    const s0 = rt.createSession({ topic: "Thuật toán Bitcoin", parameters: { nonce: 10, difficultyZeros: 3 } });
    const s1 = rt.controlSession(s0.sessionId, { action: "step_forward" });
    const s2 = rt.controlSession(s0.sessionId, { action: "step_forward" });
    assert.equal(s2.stepIndex, 2);
    assert.equal((s2.currentState as unknown as BitcoinSimState).nonce, 12);

    const back = rt.controlSession(s0.sessionId, { action: "step_backward" });
    assert.equal(back.stepIndex, 1);
    assert.equal((back.currentState as unknown as BitcoinSimState).nonce, 11);

    const replayed = rt.controlSession(s0.sessionId, { action: "replay", replayToStep: 0 });
    assert.equal(replayed.stepIndex, 0);
    assert.equal((replayed.currentState as unknown as BitcoinSimState).nonce, 10);

    const badParam = rt.controlSession(s0.sessionId, { action: "update_parameters", parameters: { difficultyZeros: 99 } });
    assert.equal(badParam.parameters.difficultyZeros, 4); // clamped safely
    assert.ok(badParam.validation.issues.some((i) => i.code === "M82_INVALID_PARAMETER"));

    const reset = rt.controlSession(s0.sessionId, { action: "reset" });
    assert.equal(reset.stepIndex, 0);
    assert.equal((reset.currentState as unknown as BitcoinSimState).nonce, 10);

    const cancelled = rt.controlSession(s0.sessionId, { action: "cancel" });
    assert.equal(cancelled.status, "CANCELLED");
  });

  it("7. Experiment Manager: create, persist, repeat, side-by-side comparison & JSON/CSV export", () => {
    const tmpStore = path.join(os.tmpdir(), `m82_exp_${Date.now()}.json`);
    const mgr = new M82ExperimentManager({ storePath: tmpStore });

    const exp1 = mgr.createAndRunExperiment({
      name: "BTC Difficulty 1",
      topic: "Thuật toán Bitcoin",
      parameters: { nonce: 0, difficultyZeros: 1, miningAttemptLimit: 500 },
      steps: 200,
    });
    const exp2 = mgr.createAndRunExperiment({
      name: "BTC Difficulty 2",
      topic: "Thuật toán Bitcoin",
      parameters: { nonce: 0, difficultyZeros: 2, miningAttemptLimit: 2000 },
      steps: 1500,
    });

    assert.equal(exp1.observableOutputs.isValidBlock, true);
    assert.equal(exp2.observableOutputs.isValidBlock, true);

    const cmp = mgr.compareExperiments(exp1.experimentId, exp2.experimentId);
    assert.equal(cmp.sameSimulationType, true);
    assert.ok(cmp.parameterDiffs.some((d) => d.key === "difficultyZeros"));
    assert.ok(cmp.outputDiffs.length > 0);

    const repeated = mgr.repeatExperiment(exp1.experimentId);
    assert.equal(repeated.observableOutputs.doubleSha256, exp1.observableOutputs.doubleSha256);

    const jsonExp = mgr.exportExperiment(exp1.experimentId, "json");
    assert.equal(JSON.parse(jsonExp.content).experimentId, exp1.experimentId);

    const csvExp = mgr.exportExperiment(exp1.experimentId, "csv");
    assert.ok(csvExp.content.includes("section,key,value"));
    assert.ok(csvExp.content.includes(exp1.experimentId));

    try { fs.unlinkSync(tmpStore); } catch { /* ignore */ }
  });

  it("8. Semantic & Mathematical Validation blocks fabricated hashes and invalid semantic context", () => {
    const rt = new M82SimulationRuntime();
    const invalid = rt.createSession({ topic: "" });
    assert.equal(invalid.validation.passed, false);
    assert.equal(invalid.validation.status, "REJECTED");

    const validBtc = rt.createSession({ topic: "Thuật toán Bitcoin" });
    const tamperedState = { ...(validBtc.currentState as Record<string, unknown>), doubleSha256: "0000000000000000fakehash0000000000000000000000000000000000000000" };
    const report = validateM82Simulation({
      definition: listM82SimulationDefinitions().find((d) => d.simulationId === "sim_bitcoin_pow")!,
      semantic: validBtc.semanticContext,
      currentState: tamperedState,
      visualScene: validBtc.visualScene,
    });
    assert.equal(report.passed, false);
    assert.equal(report.status, "REJECTED");
    assert.ok(report.issues.some((i) => i.code === "M82_FABRICATED_SHA256_DETECTED"));
  });

  it("9. API v1 (/api/v1/simulations/*) enforces auth and executes real simulation & experiment flows", async () => {
    const db = new DatabaseSync(":memory:");
    const user = { id: "m82-tester", role: "owner" as const, email: "m82@local" };

    // 1. Unauthenticated blocked with 401
    const unauth = makeMockRes();
    await handleM69V1Request(db, { method: "GET", path: "/api/v1/simulations/registry", headers: {} }, unauth.res);
    assert.equal(unauth.get().statusCode, 401);

    // 2. Registry
    const reg = makeMockRes();
    await handleM69V1Request(db, { method: "GET", path: "/api/v1/simulations/registry", user }, reg.res);
    assert.equal(reg.get().statusCode, 200);
    assert.equal(reg.get().body.data.total, 15);

    // 3. Create A* session & run to completion via control endpoint
    const created = makeMockRes();
    await handleM69V1Request(
      db,
      { method: "POST", path: "/api/v1/simulations/sessions", user, body: { topic: "Thuật toán A* Pathfinding" } },
      created.res
    );
    assert.equal(created.get().statusCode, 201);
    const sid = created.get().body.data.sessionId as string;

    const controlled = makeMockRes();
    await handleM69V1Request(
      db,
      { method: "POST", path: `/api/v1/simulations/sessions/${sid}/control`, user, body: { action: "run_steps", steps: 80 } },
      controlled.res
    );
    assert.equal(controlled.get().statusCode, 200);
    assert.equal(controlled.get().body.data.observableOutputs.searchStatus, "path_found");

    // 4. Invalid empty topic blocked with 422
    const bad = makeMockRes();
    await handleM69V1Request(
      db,
      { method: "POST", path: "/api/v1/simulations/sessions", user, body: { topic: "" } },
      bad.res
    );
    assert.equal(bad.get().statusCode, 422);

    // 5. Create & export experiment via API v1
    const expRes = makeMockRes();
    await handleM69V1Request(
      db,
      { method: "POST", path: "/api/v1/simulations/experiments", user, body: { name: "API A* Test", topic: "Thuật toán A* Pathfinding", steps: 80 } },
      expRes.res
    );
    assert.equal(expRes.get().statusCode, 201);
    const eid = expRes.get().body.data.experimentId as string;

    const exportRes = makeMockRes();
    await handleM69V1Request(
      db,
      { method: "GET", path: `/api/v1/simulations/experiments/${eid}/export`, query: { format: "csv" }, user },
      exportRes.res
    );
    assert.equal(exportRes.get().statusCode, 200);
    assert.ok(String(exportRes.get().body.data.content).includes("path_found"));
    db.close();
  });
});
