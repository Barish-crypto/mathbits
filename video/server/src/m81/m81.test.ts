import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { DatabaseSync } from "node:sqlite";
import {
  M81_VISUALIZATION_TYPES,
  M81InteractiveVisualizationEngine,
  buildCanonicalSemanticContext,
  computeBitcoinPowState,
  computeGeneticAlgorithmState,
  computeNeuralNetworkState,
  doubleSha256Hex,
  listM81VisualizationTypes,
  validateM81Visualization,
} from "./index.js";
import { computerSciencePlugin } from "../domains/plugins/computerScience.js";
import { handleM69V1Request } from "../m69/router.js";

function makeMockRes() {
  const out = { statusCode: 200, body: null as any };
  return {
    out,
    res: {
      status(code: number) {
        out.statusCode = code;
        return this;
      },
      json(data: unknown) {
        out.body = data;
      },
    },
  };
}

describe("M8.1 — Interactive Visualization Engine (Semantic-Driven)", () => {
  it("1. Visualization Type Registry exposes all 15 distinct visualization types with unique specs", () => {
    const types = listM81VisualizationTypes();
    assert.equal(types.length, 15);
    assert.equal(M81_VISUALIZATION_TYPES.length, 15);
    for (const t of types) {
      assert.ok(t.objectKinds.length >= 3, `${t.type} must define domain objectKinds`);
      assert.ok(t.allowedRelationshipKinds.length >= 2, `${t.type} must define meaningful relationships`);
      assert.ok(t.supportedInteractions.length >= 4, `${t.type} must support interactive controls`);
    }
  });

  it("2. MANDATORY SEMANTIC REGRESSION: Bitcoin vs Neural Network vs Genetic Algorithm produce 3 distinct structures & zero concept leakage", () => {
    const engine = new M81InteractiveVisualizationEngine();

    const btc = engine.createExperience({ topic: "Thuật toán Bitcoin" });
    const nn = engine.createExperience({ topic: "Mạng nơ-ron nhân tạo" });
    const ga = engine.createExperience({ topic: "Thuật toán di truyền" });

    // All three pass semantic validation
    assert.equal(btc.validation.passed, true, btc.validation.summary);
    assert.equal(nn.validation.passed, true, nn.validation.summary);
    assert.equal(ga.validation.passed, true, ga.validation.summary);

    // Distinct visualization structures & concepts
    assert.equal(btc.semanticContext.normalizedConceptId, "bitcoin_proof_of_work");
    assert.equal(btc.scene.visualizationType, "blockchain");
    assert.equal(nn.semanticContext.normalizedConceptId, "artificial_neural_network");
    assert.equal(nn.scene.visualizationType, "neural_network");
    assert.equal(ga.semanticContext.normalizedConceptId, "genetic_algorithm");
    assert.equal(ga.scene.visualizationType, "algorithm");

    // Bitcoin required concepts present & forbidden neural network concepts strictly absent
    const btcText = JSON.stringify(btc.scene).toLowerCase();
    for (const req of ["sha-256", "nonce", "proof of work", "difficulty target", "block header", "blockchain", "block validation"]) {
      assert.ok(btcText.includes(req), `Bitcoin scene must include ${req}`);
    }
    for (const forbidden of ["neural network", "artificial neuron", "backpropagation", "relu", "sigmoid"]) {
      assert.equal(btcText.includes(forbidden), false, `Bitcoin scene MUST NOT contain ${forbidden}`);
    }

    // Also verify M4.2 computerSciencePlugin regression guard: Bitcoin/Genetic must NOT map to neural_forward
    assert.equal(computerSciencePlugin.detectConcept("Thuật toán Bitcoin"), null);
    assert.equal(computerSciencePlugin.detectConcept("Thuật toán di truyền"), null);
    assert.equal(computerSciencePlugin.detectConcept("Mạng nơ-ron nhân tạo"), "neural_forward");
  });

  it("3. DEMO A — Bitcoin Proof of Work uses REAL SHA-256 computation & interactive nonce/mining transitions", () => {
    const engine = new M81InteractiveVisualizationEngine();
    const exp0 = engine.createExperience({ topic: "Thuật toán Bitcoin", params: { nonce: 0, difficultyZeros: 2 } });
    const state0 = exp0.scene.engineState as unknown as ReturnType<typeof computeBitcoinPowState>;
    const verifyHash = doubleSha256Hex(state0.serializedHeader);
    assert.equal(state0.doubleSha256, verifyHash.second, "Must compute real double SHA-256");

    // Changing nonce changes real SHA-256 hash immediately (avalanche effect)
    const exp1 = engine.applyInteraction(exp0, { action: "update_parameter", parameterKey: "nonce", parameterValue: 1 });
    const state1 = exp1.scene.engineState as unknown as ReturnType<typeof computeBitcoinPowState>;
    assert.notEqual(state1.doubleSha256, state0.doubleSha256);

    // Mining finds a genuinely valid nonce whose real double SHA-256 starts with "00"
    const mined = engine.applyInteraction(exp1, { action: "mine_next_valid_nonce" });
    const minedState = mined.scene.engineState as unknown as ReturnType<typeof computeBitcoinPowState>;
    assert.equal(minedState.isValidBlock, true);
    assert.ok(minedState.doubleSha256.startsWith("00"), `Expected 00 prefix, got ${minedState.doubleSha256}`);
    assert.equal(mined.validation.passed, true);
  });

  it("4. DEMO B — Neural Network interactive weight & activation adjustments update forward propagation accurately", () => {
    const engine = new M81InteractiveVisualizationEngine();
    const exp0 = engine.createExperience({ topic: "Mạng nơ-ron nhân tạo" });
    const s0 = exp0.scene.engineState as unknown as ReturnType<typeof computeNeuralNetworkState>;

    const exp1 = engine.applyInteraction(exp0, { action: "update_parameter", parameterKey: "w11", parameterValue: 1.8 });
    const s1 = exp1.scene.engineState as unknown as ReturnType<typeof computeNeuralNetworkState>;
    assert.ok(s1.z1[0] > s0.z1[0], "Increasing w11 with positive x0 must increase z1[0]");
    assert.notEqual(s1.yHat, s0.yHat, "Changing synaptic weight must change output yHat");

    const exp2 = engine.applyInteraction(exp1, { action: "update_parameter", parameterKey: "activation", parameterValue: "tanh" });
    const s2 = exp2.scene.engineState as unknown as ReturnType<typeof computeNeuralNetworkState>;
    assert.equal(s2.params.activation, "tanh");
    assert.notEqual(s2.a1[0], s1.a1[0]);
  });

  it("5. DEMO C — Genetic Algorithm interactive evolution executes selection, crossover, mutation & advances fitness", () => {
    const engine = new M81InteractiveVisualizationEngine();
    const g0 = engine.createExperience({ topic: "Thuật toán di truyền" });
    const s0 = g0.scene.engineState as unknown as ReturnType<typeof computeGeneticAlgorithmState>;
    assert.equal(s0.params.generation, 0);

    let cur = g0;
    for (let i = 0; i < 6; i++) {
      cur = engine.applyInteraction(cur, { action: "run_next_generation" });
    }
    const s6 = cur.scene.engineState as unknown as ReturnType<typeof computeGeneticAlgorithmState>;
    assert.equal(s6.params.generation, 6);
    assert.ok(s6.bestFitness >= s0.bestFitness, "Elitism guarantees non-decreasing best fitness");
    assert.equal(s6.generationHistory.length, 7);
  });

  it("6. Animation controls, camera zoom/pan, reset, deterministic cache & performance", () => {
    const engine = new M81InteractiveVisualizationEngine();
    const first = engine.createExperience({ topic: "Thuật toán Bitcoin" });
    assert.equal(first.cacheHit, false);

    const second = engine.createExperience({ topic: "Thuật toán Bitcoin" });
    assert.equal(second.cacheHit, true, "Deterministic visualization must hit cache on identical input");
    assert.ok(second.computeDurationMs < 50, `Expected fast cached retrieval, got ${second.computeDurationMs}ms`);

    const stepped = engine.applyInteraction(first, { action: "step_next" });
    assert.equal(stepped.scene.animations.currentStepIndex, 1);

    const zoomed = engine.applyInteraction(stepped, { action: "zoom_pan", camera: { zoom: 1.5, x: 20, y: 10 } });
    assert.equal(zoomed.scene.camera.zoom, 1.5);

    const reset = engine.applyInteraction(zoomed, { action: "reset" });
    assert.equal(reset.scene.animations.currentStepIndex, 0);
  });

  it("7. NEGATIVE & ERROR RECOVERY: rejects invalid/contradictory semantic context and blocks forbidden concept leaks", () => {
    const engine = new M81InteractiveVisualizationEngine();

    // Empty topic rejected by semantic gate
    const empty = engine.createExperience({ topic: "" });
    assert.equal(empty.validation.passed, false);
    assert.equal(empty.validation.status, "REJECTED");

    // Contradictory caller-supplied semantic context rejected
    const badSem = buildCanonicalSemanticContext("Contradictory topic", {
      sourceEngine: "caller_supplied",
      normalizedConceptId: "bad",
      primaryDomain: "test",
      knowledgeConcepts: ["Neural network training"],
      excludedConcepts: ["Neural network training"],
      requiredObjects: ["Neuron"],
      semanticConfidence: 0.9,
      visualizationType: "blockchain",
    });
    assert.equal(badSem.needsSemanticCorrection, true);

    // Beautiful but wrong visualization: Bitcoin semantic context paired with a scene containing "Artificial neurons" MUST FAIL
    const btc = engine.createExperience({ topic: "Thuật toán Bitcoin" });
    const corruptedScene = structuredClone(btc.scene);
    corruptedScene.objects.push({
      id: "rogue_neuron",
      kind: "input_neuron",
      label: "Artificial neurons",
      x: 10,
      y: 10,
      width: 100,
      height: 50,
      color: "#fff",
      properties: {},
      explanation: "Wrong concept injected",
      conceptRef: "Artificial neurons",
    });
    const gate = validateM81Visualization(btc.semanticContext, corruptedScene);
    assert.equal(gate.passed, false);
    assert.equal(gate.status, "REJECTED");
    assert.ok(gate.issues.some((i) => i.code === "M81_FORBIDDEN_CONCEPT_LEAK"));
  });

  it("8. API v1 integration (/api/v1/visualizations/*) enforces auth and serves live experiences", async () => {
    const db = new DatabaseSync(":memory:");
    const user = { id: "m81-user", role: "owner" as const, email: "u@local" };

    const rTypes = makeMockRes();
    await handleM69V1Request(db, { method: "GET", path: "/api/v1/visualizations/types", user }, rTypes.res);
    assert.equal(rTypes.out.statusCode, 200);
    assert.equal(rTypes.out.body.data.total, 15);

    const rCreate = makeMockRes();
    await handleM69V1Request(
      db,
      { method: "POST", path: "/api/v1/visualizations/create", user, body: { topic: "Thuật toán Bitcoin" } },
      rCreate.res
    );
    assert.equal(rCreate.out.statusCode, 200);
    assert.equal(rCreate.out.body.data.semanticContext.normalizedConceptId, "bitcoin_proof_of_work");

    const rBad = makeMockRes();
    await handleM69V1Request(
      db,
      { method: "POST", path: "/api/v1/visualizations/create", user, body: { topic: "" } },
      rBad.res
    );
    assert.equal(rBad.out.statusCode, 422);
    db.close();
  });
});
