/**
 * Master Campaign QA Benchmark & 13 Failure-Injection Test Suite
 *
 * Fast, deterministic, zero-network `node:test` suite executed under
 * `supreme-ai-orchestrator` (Skill 17 Universal QA Engineer + Skill 16 Universal Debugger).
 *
 * Covers:
 *  - 15-Topic Multi-Domain Benchmark (domain diversity >= 5, non-empty facts, zero cross-topic contamination)
 *  - All 13 Required Failure-Injection Tests using real production module functions
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, it } from "node:test";
import { pathToFileURL } from "node:url";

import { mathematicsPlugin } from "../domains/plugins/mathematics.js";
import { runSimulation } from "../layers/simulationEngine/sims.js";
import { buildM810SemanticTruth, buildTraceableRoutingPlan } from "../m810/skillRouter.js";
import { convertUnit, detectScienceExperimentForTopic } from "../m85/unitsAndValidation.js";
import { M87ExperienceComposerEngine } from "../m87/composerEngine.js";
import { buildSemanticExperiencePlan } from "../m87/templatesAndPlanner.js";
import { M88InteractiveExperienceQualityEngine, M88QualityReportStore } from "../m88/qualityEngine.js";
import { runControlledM88RepairLoop } from "../m88/repairLoop.js";
import { M88_VALIDATOR_REGISTRY } from "../m88/validators.js";
import { resolveDomainTheme } from "../m89/motionGraphics.js";
import { localizeMetricLabel, localizeMetricValue, localizeSceneContent, localizeTopicTitle, splitViralVietnameseCues } from "../m89/videoLocalization.js";
import { getViralHookLines, resolveViralVisualMode } from "../m89/viralMotionBridge.js";
import { DurableOverhaulStateManager, type OverhaulManifest, type OverhaulTaskRecord } from "../overhaul/overhaulStateManager.js";
import { evaluateFinalMp4Gate } from "../rendering/finalMp4Gate.js";
import { conductAutonomousResearch } from "./topicAndResearch.js";
import { resolveTikTokDomainHashtag } from "./tiktokIntegration.js";
import { runVisualFrameQa } from "./visualFrameQa.js";

function getValidator(validatorId: string) {
  const found = M88_VALIDATOR_REGISTRY.find((v) => v.validatorId === validatorId);
  assert.ok(found, `Expected validator "${validatorId}" to exist in M88_VALIDATOR_REGISTRY`);
  return found;
}

function makeIsolatedQualityEngine(tmpDir: string) {
  const composer = new M87ExperienceComposerEngine();
  const reportStore = new M88QualityReportStore(path.join(tmpDir, "m88_reports.json"));
  const engine = new M88InteractiveExperienceQualityEngine({ reportStore, composer });
  return { composer, engine };
}

// ─────────────────────────────────────────────────────────────────────────────
// 1. 15-TOPIC MULTI-DOMAIN BENCHMARK
// ─────────────────────────────────────────────────────────────────────────────

const BENCHMARK_15_TOPICS = [
  "Bitcoin Proof of Work",
  "Neural networks",
  "Backpropagation",
  "Fourier Transform",
  "Quantum entanglement",
  "Photosynthesis",
  "DNA replication",
  "Molecular orbitals",
  "Relativity",
  "Projectile motion",
  "Merge Sort",
  "Database indexing",
  "Blockchain consensus",
  "Natural selection",
  "Chemical bonding",
] as const;

describe("Master Campaign 15-Topic Multi-Domain Benchmark", () => {
  it("classifies all 15 topics across >= 5 distinct domains with non-empty research facts and zero cross-topic contamination", () => {
    const domains = new Set<string>();
    const results = new Map<
      string,
      {
        truth: ReturnType<typeof buildM810SemanticTruth>;
        research: ReturnType<typeof conductAutonomousResearch>;
      }
    >();

    for (const topic of BENCHMARK_15_TOPICS) {
      const truth = buildM810SemanticTruth(topic);
      const research = conductAutonomousResearch(truth);

      assert.ok(truth.domain && truth.domain.trim().length > 0, `Topic "${topic}" must resolve to a non-empty domain`);
      assert.ok(
        research.establishedFacts.length > 0,
        `conductAutonomousResearch("${topic}") must produce non-empty establishedFacts`
      );
      assert.equal(
        research.fabricatedCitations,
        false,
        `conductAutonomousResearch("${topic}") must never fabricate citations`
      );
      assert.ok(
        research.sourceProvenance.length > 0,
        `conductAutonomousResearch("${topic}") must record sourceProvenance`
      );

      domains.add(truth.domain);
      results.set(topic, { truth, research });
    }

    assert.ok(
      domains.size >= 5,
      `Expected >= 5 distinct domains across 15 benchmark topics, got ${domains.size}: [${[...domains].join(", ")}]`
    );

    // Zero cross-topic contamination & exact domain assertions
    const btc = results.get("Bitcoin Proof of Work")!;
    assert.equal(btc.truth.domain, "cryptography");
    const btcBlob = `${btc.truth.normalizedTopic} ${btc.research.establishedFacts.join(" ")}`.toLowerCase();
    assert.doesNotMatch(
      btcBlob,
      /neural\s*network|backpropagation|gradient\s*descent|perceptron/,
      "Bitcoin Proof of Work must never be contaminated with neural-network concepts"
    );

    for (const nnTopic of ["Neural networks", "Backpropagation"] as const) {
      const nn = results.get(nnTopic)!;
      assert.equal(nn.truth.domain, "ai", `"${nnTopic}" must classify into domain "ai"`);
      const nnBlob = `${nn.truth.normalizedTopic} ${nn.research.establishedFacts.join(" ")}`.toLowerCase();
      assert.doesNotMatch(
        nnBlob,
        /bitcoin|proof\s*of\s*work|sha-?256|merkle/,
        `"${nnTopic}" must never be contaminated with Bitcoin/SHA-256 concepts`
      );
    }

    assert.equal(
      results.get("Molecular orbitals")!.truth.domain,
      "chemistry",
      '"Molecular orbitals" must classify into "chemistry" (not hijacked by astronomy)'
    );
    assert.equal(
      results.get("Relativity")!.truth.domain,
      "physics",
      '"Relativity" must classify into "physics"'
    );
    assert.equal(
      results.get("Database indexing")!.truth.domain,
      "algorithms",
      '"Database indexing" must classify into "algorithms"'
    );
    assert.equal(results.get("Fourier Transform")!.truth.domain, "mathematics");
    assert.equal(results.get("Quantum entanglement")!.truth.domain, "physics");
    assert.equal(results.get("Photosynthesis")!.truth.domain, "biology");
    assert.equal(results.get("DNA replication")!.truth.domain, "biology");
    assert.equal(results.get("Projectile motion")!.truth.domain, "physics");
    assert.equal(results.get("Merge Sort")!.truth.domain, "algorithms");
    assert.equal(results.get("Natural selection")!.truth.domain, "biology");
    assert.equal(results.get("Chemical bonding")!.truth.domain, "chemistry");

    const blockchain = results.get("Blockchain consensus")!;
    const blockchainBlob = `${blockchain.truth.normalizedTopic} ${blockchain.research.establishedFacts.join(" ")}`.toLowerCase();
    assert.doesNotMatch(
      blockchainBlob,
      /neural\s*network|backpropagation|photosynthesis/,
      '"Blockchain consensus" must have zero cross-domain contamination'
    );
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// 2. ALL 13 REQUIRED FAILURE-INJECTION TESTS (REAL MODULE FUNCTIONS)
// ─────────────────────────────────────────────────────────────────────────────

describe("Master Campaign 13 Failure-Injection Tests", () => {
  it("(1) Wrong topic classification — Bitcoin vs Neural Network drift guard via M8.8 val_semantic_quality", async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "mc-fi-01-"));
    try {
      const { composer, engine } = makeIsolatedQualityEngine(tmpDir);
      const exp = await composer.composeFromTopic({ topic: "Bitcoin Proof of Work" });

      // Inject neural-network concept drift into a Bitcoin scene
      const mutated = structuredClone(exp);
      mutated.scenes[0]!.title = "Neural network backpropagation on neuron layer";
      mutated.scenes[0]!.narrationSegments[0]!.text =
        "Bitcoin mining uses gradient descent and neural network backpropagation to encrypt SHA-256.";

      const valSemantic = getValidator("val_semantic_quality");
      const semRes = valSemantic.run(mutated);
      assert.equal(semRes.status, "BLOCKED");
      assert.ok(
        semRes.issues.some((i) => i.code === "BITCOIN_NEURAL_SUBSTITUTION" && i.severity === "critical"),
        "Expected critical BITCOIN_NEURAL_SUBSTITUTION issue"
      );
      assert.ok(
        semRes.issues.some((i) => i.code === "SHA256_CALLED_ENCRYPTION" && i.severity === "critical"),
        "Expected critical SHA256_CALLED_ENCRYPTION issue"
      );

      const report = engine.evaluateExperience(mutated, { persist: false });
      assert.equal(report.releaseGate.decision, "BLOCKED");
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it("(2) Wrong domain routing — astronomy does not hijack Molecular orbitals & astronomy routes to physics-simulator", () => {
    const molTruth = buildM810SemanticTruth("Molecular orbitals");
    assert.equal(molTruth.domain, "chemistry", "Molecular orbitals must route to chemistry, not astronomy");
    assert.notEqual(molTruth.domain, "astronomy");

    const molSci = detectScienceExperimentForTopic("Molecular orbitals");
    assert.equal(molSci.matched, true);
    assert.equal(molSci.domain, "chemistry");

    const astroTruth = buildM810SemanticTruth("Solar System Orbits and Kepler Laws");
    assert.equal(astroTruth.domain, "astronomy");
    const astroPlan = buildTraceableRoutingPlan(astroTruth);
    const domainStep = astroPlan.find((s) => s.stepId === "route_domain_engine");
    assert.ok(domainStep, "Expected route_domain_engine step in astronomy routing plan");
    assert.equal(domainStep.selectedSkillId, "physics-simulator");
    assert.notEqual(domainStep.selectedSkillId, "algorithm-animator");
  });

  it("(3) Irrelevant visual selection — wrong modelId bound to scene triggers WRONG_MODEL_FOR_TOPIC in M8.8", async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "mc-fi-03-"));
    try {
      const { composer, engine } = makeIsolatedQualityEngine(tmpDir);
      const exp = await composer.composeFromTopic({ topic: "Bitcoin Proof of Work" });

      const mutated = structuredClone(exp);
      mutated.scenes[0]!.modelBinding = {
        modelId: "sim_neural_network_ff",
        engineSource: "m82_simulation",
        initialParameters: {},
        isExplanatoryIllustrationOnly: false,
      };
      mutated.scenes[0]!.visualComposition.primaryVisualElement = "Neuron Synapse Layers Diagram";

      const report = engine.evaluateExperience(mutated, { persist: false });
      const semRes = report.validatorResults.find((r) => r.validatorId === "val_semantic_quality");
      const visRes = report.validatorResults.find((r) => r.validatorId === "val_visual_semantic_consistency");

      assert.ok(
        semRes?.issues.some((i) => i.code === "WRONG_MODEL_FOR_TOPIC" && i.severity === "critical"),
        "Expected critical WRONG_MODEL_FOR_TOPIC in val_semantic_quality"
      );
      assert.ok(
        visRes?.issues.some((i) => i.code === "UNRELATED_VISUAL_OBJECT" && i.severity === "critical"),
        "Expected critical UNRELATED_VISUAL_OBJECT in val_visual_semantic_consistency"
      );
      assert.equal(report.releaseGate.decision, "BLOCKED");
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it("(4) Unsupported scientific claims — conductAutonomousResearch flags unmatched domain topics with uncertainties and passed=false guard", () => {
    const unmatchedTruth = buildM810SemanticTruth("Fictional Ether Phlogiston Chemistry");
    assert.equal(unmatchedTruth.domain, "chemistry");

    const research = conductAutonomousResearch(unmatchedTruth);
    assert.equal(research.fabricatedCitations, false);
    assert.ok(research.uncertainties.length > 0, "Expected explicit uncertainty recorded for unmatched topic");

    const guardCheck = research.domainVerificationChecks.find((c) => c.checkId.includes("unmatched_topic_guard"));
    assert.ok(guardCheck, "Expected unmatched_topic_guard verification check");
    assert.equal(guardCheck.passed, false, "Unmatched topic guard check must record passed: false");
  });

  it("(5) Incorrect mathematical formulas — mathematicsPlugin catches corrupted quadratic values & convertUnit verifies exact F <-> K", () => {
    const model = mathematicsPlugin.buildModel({ topic: "quadratic function", a: 1, b: -2, c: -3 });
    const states = mathematicsPlugin.generateStates(model, { stepCount: 6 });
    const frames = mathematicsPlugin.buildVisualization(model, states);

    // Clean model passes scientific consistency
    const cleanResult = mathematicsPlugin.validateScientificConsistency(model, states, frames);
    assert.equal(cleanResult.ok, true, "Valid quadratic model/states should pass consistency");

    // Corrupt y, y', and vertexX
    const corruptedModel = structuredClone(model);
    corruptedModel.parameters.vertexX = 999;
    const corruptedStates = structuredClone(states);
    corruptedStates[0]!.data.y = Number(corruptedStates[0]!.data.y) + 42;
    corruptedStates[0]!.data.yp = Number(corruptedStates[0]!.data.yp) - 17;

    const badResult = mathematicsPlugin.validateScientificConsistency(corruptedModel, corruptedStates, frames);
    assert.equal(badResult.ok, false, "Corrupted quadratic values must fail validateScientificConsistency");
    assert.ok(badResult.issues.some((i) => i.code === "MATH_Y_MISMATCH"));
    assert.ok(badResult.issues.some((i) => i.code === "MATH_DY_MISMATCH"));
    assert.ok(badResult.issues.some((i) => i.code === "MATH_VERTEX"));

    // Exact Fahrenheit <-> Kelvin conversions
    assert.equal(convertUnit(32, "F", "K"), 273.15);
    assert.equal(convertUnit(212, "F", "K"), 373.15);
    assert.equal(convertUnit(-40, "F", "K"), 233.15);
    assert.equal(convertUnit(273.15, "K", "F"), 32);
    assert.equal(convertUnit(373.15, "K", "F"), 212);
    assert.throws(() => convertUnit(10, "kg", "K"), /Incompatible or unsupported unit conversion/);
  });

  it("(6) Incorrect algorithm steps — forged 64-char hex SHA-256 triggers critical CORRUPTED_ALGORITHM_OUTPUT & linear search reaches found", async () => {
    const composer = new M87ExperienceComposerEngine();
    const exp = await composer.composeFromTopic({ topic: "Bitcoin Proof of Work" });

    const mutated = structuredClone(exp);
    const powSess = Object.values(mutated.controllerSessions).find((s) => s.modelId === "sim_bitcoin_pow");
    assert.ok(powSess, "Expected sim_bitcoin_pow controller session");
    powSess.outputs.doubleSha256 = "0".repeat(64);

    const valAlgo = getValidator("val_algorithm_correctness");
    const algoRes = valAlgo.run(mutated);
    assert.equal(algoRes.status, "BLOCKED");
    assert.ok(
      algoRes.issues.some((i) => i.code === "CORRUPTED_ALGORITHM_OUTPUT" && i.severity === "critical"),
      "Forged 64-char hex SHA-256 digest must trigger critical CORRUPTED_ALGORITHM_OUTPUT"
    );

    const linSim = runSimulation("linear_search", { shotCount: 12 });
    assert.equal(linSim.kind, "linear_search");
    assert.ok(
      linSim.frames.some((f) => f.label === "found"),
      'simulateLinearSearch must reach a frame with label === "found"'
    );
  });

  it("(7) Narration and visual mismatch — M8.7 editExperience resyncs durationSec narration/subtitles & reorderSceneIds updates entryCondition", async () => {
    const composer = new M87ExperienceComposerEngine();
    const exp = await composer.composeFromTopic({ topic: "Bitcoin Proof of Work" });
    assert.ok(exp.scenes.length >= 2, "Expected at least 2 scenes");

    const targetScene = exp.scenes[0]!;
    const newDuration = targetScene.durationSec === 10 ? 14 : 10;
    const edited = composer.editExperience(exp.experienceId, {
      updateScene: {
        sceneId: targetScene.sceneId,
        durationSec: newDuration,
      },
    });

    const updatedScene = edited.scenes.find((s) => s.sceneId === targetScene.sceneId)!;
    assert.equal(updatedScene.durationSec, newDuration);
    assert.ok(updatedScene.narrationSegments.length > 0);
    assert.ok(updatedScene.subtitleCues.length > 0);
    for (const cue of updatedScene.subtitleCues) {
      assert.ok(
        cue.endSec <= newDuration + 0.05,
        `Resynced subtitle cue endSec (${cue.endSec}) must stay within updated durationSec (${newDuration})`
      );
    }
    const expectedSum = Number(edited.scenes.reduce((acc, s) => acc + s.durationSec, 0).toFixed(3));
    assert.equal(edited.timeline.totalEstimatedDurationSec, expectedSum);

    // Reorder scenes and verify entryCondition updates accurately
    const reversedIds = [...edited.scenes.map((s) => s.sceneId)].reverse();
    const reordered = composer.editExperience(exp.experienceId, {
      reorderSceneIds: reversedIds,
    });

    assert.deepEqual(
      reordered.scenes.map((s) => s.sceneId),
      reversedIds
    );
    assert.equal(reordered.scenes[0]!.entryCondition, "experience_start");
    for (let i = 1; i < reordered.scenes.length; i++) {
      assert.equal(reordered.scenes[i]!.entryCondition, `after:${reordered.scenes[i - 1]!.sceneId}`);
    }
  });

  it("(8) Subtitle timing mismatch — M8.8 detects overflow/overlap and runControlledM88RepairLoop auto-repairs cleanly", async () => {
    const composer = new M87ExperienceComposerEngine();
    const exp = await composer.composeFromTopic({ topic: "Bitcoin Proof of Work" });

    const broken = structuredClone(exp);
    const sc0 = broken.scenes[0]!;
    sc0.subtitleCues = [
      {
        cueId: `${sc0.sceneId}-cue-1`,
        sceneId: sc0.sceneId,
        segmentId: sc0.narrationSegments[0]?.segmentId ?? `${sc0.sceneId}-nar-1`,
        text: "First subtitle cue overflowing scene duration",
        startSec: 0,
        endSec: sc0.durationSec + 8.5,
        safeZone: "bottom_center",
        preservesNotation: true,
      },
      {
        cueId: `${sc0.sceneId}-cue-2`,
        sceneId: sc0.sceneId,
        segmentId: sc0.narrationSegments[0]?.segmentId ?? `${sc0.sceneId}-nar-1`,
        text: "Second overlapping cue starting before previous ends",
        startSec: 1.0,
        endSec: sc0.durationSec + 4.0,
        safeZone: "bottom_center",
        preservesNotation: true,
      },
    ];

    const valSub = getValidator("val_subtitle_sync");
    const beforeRes = valSub.run(broken);
    assert.equal(beforeRes.status, "FAIL");
    assert.ok(beforeRes.issues.some((i) => i.code === "SUBTITLE_EXCEEDS_DURATION"));
    assert.ok(beforeRes.issues.some((i) => i.code === "SUBTITLE_OVERLAP"));

    const repaired = runControlledM88RepairLoop(broken, { maxIterations: 3 });
    assert.ok(repaired.repairHistory.length > 0, "Expected bounded repair history entries");
    assert.ok(
      repaired.repairHistory.some((r) => r.applied && r.resolved),
      "Expected at least one applied and verified-resolved subtitle repair"
    );
    // Original experience must remain preserved untouched
    assert.equal(repaired.originalExperience.scenes[0]!.subtitleCues[0]!.endSec, sc0.durationSec + 8.5);

    const afterRes = valSub.run(repaired.repairedExperience);
    assert.equal(afterRes.status, "PASS", "Repaired experience must pass val_subtitle_sync");
    assert.equal(afterRes.issues.length, 0);
  });

  it("(9) Missing artifacts — evaluateFinalMp4Gate and runVisualFrameQa never return PASSED on missing file", async () => {
    const missingPath = path.join(os.tmpdir(), `nonexistent-mc-video-${Date.now()}.mp4`);
    assert.equal(fs.existsSync(missingPath), false);

    const gateRes = await evaluateFinalMp4Gate({ videoPath: missingPath });
    assert.equal(gateRes.passed, false);
    assert.ok(gateRes.failReasons.length > 0, "Expected non-empty failReasons for missing MP4");

    const qaRes = await runVisualFrameQa({ mp4Path: missingPath, sceneCount: 3, durationSec: 18 });
    assert.notEqual(qaRes.status, "PASSED");
    assert.equal(qaRes.status, "SKIPPED");
    assert.ok(qaRes.warnings.length > 0);
  });

  it("(10) Corrupted render output — runVisualFrameQa and evaluateFinalMp4Gate never return PASSED on corrupt non-MP4 file", async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "mc-fi-10-"));
    try {
      const corruptPath = path.join(tmpDir, "corrupt_output.mp4");
      fs.writeFileSync(corruptPath, "CORRUPTED_NON_MP4_PAYLOAD_0000_INVALID_MOOV_ATOM", "utf8");

      const qaRes = await runVisualFrameQa({ mp4Path: corruptPath, sceneCount: 3, durationSec: 18 });
      assert.notEqual(qaRes.status, "PASSED", "Corrupt non-MP4 must never return PASSED from runVisualFrameQa");
      assert.ok(qaRes.warnings.length > 0);

      const gateRes = await evaluateFinalMp4Gate({ videoPath: corruptPath });
      assert.equal(gateRes.passed, false, "Corrupt non-MP4 must never pass evaluateFinalMp4Gate");
      assert.ok(gateRes.failReasons.length > 0);
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it("(11) Inflated quality scores — missing masteryHonestyNotice emits error & unknown interaction model emits critical", async () => {
    const composer = new M87ExperienceComposerEngine();
    const exp = await composer.composeFromTopic({ topic: "Bitcoin Proof of Work" });

    // (a) Missing masteryHonestyNotice
    const noNotice = structuredClone(exp);
    (noNotice.validation as { masteryHonestyNotice: string }).masteryHonestyNotice = "";
    const compRes = getValidator("val_experience_completeness").run(noNotice);
    assert.ok(
      compRes.issues.some((i) => i.code === "MISSING_MASTERY_HONESTY_NOTICE" && i.severity === "error"),
      "Missing masteryHonestyNotice must emit MISSING_MASTERY_HONESTY_NOTICE error"
    );

    // (b) Unknown interaction model
    const badModel = structuredClone(exp);
    assert.ok(badModel.activeControllerSessionId, "Expected activeControllerSessionId");
    badModel.controllerSessions[badModel.activeControllerSessionId]!.modelId = "unknown_fake_model_xyz";
    const intRes = getValidator("val_interaction_functionality").run(badModel);
    assert.equal(intRes.status, "BLOCKED");
    assert.ok(
      intRes.issues.some((i) => i.code === "UNKNOWN_INTERACTION_MODEL" && i.severity === "critical"),
      "Unknown interaction model must emit critical UNKNOWN_INTERACTION_MODEL"
    );
  });

  it("(12) False Skill execution receipts — execution-receipt rejects forged tokens, mock real_host_execution claims, and missing/mismatched receipts", async () => {
    const receiptModulePath = path.resolve(
      process.cwd(),
      "..",
      "..",
      ".cursor",
      "universal-education-ai",
      "src",
      "bridge",
      "execution-receipt.ts"
    );
    assert.ok(fs.existsSync(receiptModulePath), `Expected execution-receipt.ts at ${receiptModulePath}`);

    const receiptMod = (await import(pathToFileURL(receiptModulePath).href)) as {
      createExecutionReceipt: (opts: {
        execution_id: string;
        task_id: string;
        host_identifier: string;
        host_run_id: string;
        execution_mode: string;
        host_confirmation: string;
      }) => Record<string, unknown>;
      validateExecutionReceipt: (
        receipt: Record<string, unknown> | null | undefined,
        expected: { execution_id: string; task_id: string; requireReal?: boolean }
      ) => void;
      classifyRealVsMock: (
        mode: string,
        receipt: Record<string, unknown> | null | undefined,
        failed?: boolean
      ) => string;
    };

    // Forged host_confirmation token on real_native mode must throw FORGED
    assert.throws(
      () =>
        receiptMod.createExecutionReceipt({
          execution_id: "exec-1",
          task_id: "task-1",
          host_identifier: "cursor-host",
          host_run_id: "run-1",
          execution_mode: "real_native",
          host_confirmation: "FORGED_BY_PACKAGE",
        }),
      (err: unknown) => (err as { code?: string })?.code === "FORGED"
    );

    // Empty host_confirmation token on real_native mode must throw FORGED
    assert.throws(
      () =>
        receiptMod.createExecutionReceipt({
          execution_id: "exec-1",
          task_id: "task-1",
          host_identifier: "cursor-host",
          host_run_id: "run-1",
          execution_mode: "real_native",
          host_confirmation: "",
        }),
      (err: unknown) => (err as { code?: string })?.code === "FORGED"
    );

    // Fabricated mock receipt claiming real_host_execution=true must be rejected (MODE)
    const fabricatedMockReceipt = {
      receipt_id: "rcpt-fake",
      execution_id: "exec-2",
      task_id: "task-2",
      host_identifier: "local",
      host_run_id: "run-2",
      execution_mode: "mock",
      confirmed_at: new Date().toISOString(),
      host_confirmation: "nonreal:mock",
      real_host_execution: true,
    };
    assert.throws(
      () => receiptMod.validateExecutionReceipt(fabricatedMockReceipt, { execution_id: "exec-2", task_id: "task-2" }),
      (err: unknown) => (err as { code?: string })?.code === "MODE"
    );
    assert.equal(receiptMod.classifyRealVsMock("mock", fabricatedMockReceipt), "mock");

    // real_native receipt with nonreal:* confirmation must be rejected (FORGED)
    const forgedRealReceipt = {
      ...fabricatedMockReceipt,
      execution_mode: "real_native",
      host_confirmation: "nonreal:real_native",
      real_host_execution: true,
    };
    assert.throws(
      () => receiptMod.validateExecutionReceipt(forgedRealReceipt, { execution_id: "exec-2", task_id: "task-2", requireReal: true }),
      (err: unknown) => (err as { code?: string })?.code === "FORGED"
    );

    // Missing receipt when requireReal=true must be rejected (MISSING)
    assert.throws(
      () => receiptMod.validateExecutionReceipt(null, { execution_id: "exec-2", task_id: "task-2", requireReal: true }),
      (err: unknown) => (err as { code?: string })?.code === "MISSING"
    );
  });

  it("(13) Interrupted jobs and incomplete checkpoints — DurableOverhaulStateManager recovers interrupted task without losing verified tasks", () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "mc-fi-13-"));
    try {
      const repoRoot = path.join(tmpDir, "repo");
      const stateDir = path.join(tmpDir, "state");
      fs.mkdirSync(repoRoot, { recursive: true });
      const trackedFile = "src/module_a.ts";
      fs.mkdirSync(path.join(repoRoot, "src"), { recursive: true });
      fs.writeFileSync(path.join(repoRoot, trackedFile), "export const ok = true;\n", "utf8");

      const mgr = new DurableOverhaulStateManager({ stateDir, repoRoot });
      const now = new Date().toISOString();
      const manifest: OverhaulManifest = {
        schemaVersion: "overhaul.v1",
        mission: "Master Campaign Checkpoint Recovery Test",
        workspaceRoot: repoRoot,
        repoRoot,
        createdAt: now,
        initialGitState: {
          branch: "main",
          headCommit: "abc1234",
          workingTreeDirty: false,
          preExistingDirtyNote: "clean",
        },
        constraints: ["No fabricated verification"],
        acceptanceCriteria: ["Recover cleanly from interruption"],
        requiredReports: [],
      };
      const initialTasks: OverhaulTaskRecord[] = [
        {
          taskId: "T1",
          phaseId: "P1",
          description: "Implement module A",
          dependencies: [],
          assignedWorker: "worker-1",
          filesExpectedToChange: [trackedFile],
          actualFilesChanged: [],
          startState: "READY",
          state: "READY",
          testRequirements: ["unit"],
          verificationEvidence: [],
          lastCheckpointId: null,
          recoveryInstructions: "Run unit tests",
          updatedAt: now,
        },
        {
          taskId: "T2",
          phaseId: "P2",
          description: "Implement module B",
          dependencies: ["T1"],
          assignedWorker: "worker-2",
          filesExpectedToChange: ["src/module_b.ts"],
          actualFilesChanged: [],
          startState: "NOT_STARTED",
          state: "NOT_STARTED",
          testRequirements: ["integration"],
          verificationEvidence: [],
          lastCheckpointId: null,
          recoveryInstructions: "Resume module B",
          updatedAt: now,
        },
        {
          taskId: "T3",
          phaseId: "P3",
          description: "Final QA gate",
          dependencies: ["T2"],
          assignedWorker: "worker-3",
          filesExpectedToChange: [],
          actualFilesChanged: [],
          startState: "NOT_STARTED",
          state: "NOT_STARTED",
          testRequirements: ["e2e"],
          verificationEvidence: [],
          lastCheckpointId: null,
          recoveryInstructions: "Run final QA",
          updatedAt: now,
        },
      ];

      mgr.initIfNeeded(manifest, initialTasks);

      // Attempting to mark T1 VERIFIED without evidence must fail loudly
      assert.throws(() => mgr.updateTaskState("T1", "VERIFIED"), /VERIFICATION_EVIDENCE_REQUIRED/);

      // Complete and verify T1 with real passing evidence + save checkpoint
      mgr.updateTaskState("T1", "VERIFIED", {
        actualFilesChanged: [trackedFile],
        verificationEvidence: {
          verificationId: "ver-t1",
          command: "npx tsx --test src/module_a.test.ts",
          exitCode: 0,
          passed: 4,
          failed: 0,
          skipped: 0,
          timestamp: now,
        },
      });
      const ckpt = mgr.createCheckpoint({
        currentPhase: "P1",
        currentTaskId: "T1",
        modifiedFiles: [trackedFile],
        gitBranch: "main",
        gitHeadCommit: "abc1234",
        gitDiffSummary: "1 file changed",
        knownDefects: [],
        unresolvedQuestions: [],
        currentBlockers: [],
        exactNextAction: "Start T2",
      });
      assert.deepEqual(ckpt.completedTasks, ["T1"]);

      // Simulate T2 crashing mid-flight while RUNNING with an active RUNNING verification
      mgr.updateTaskState("T2", "RUNNING");
      mgr.recordTestExecution({
        verificationId: "ver-t2-inflight",
        taskId: "T2",
        command: "npx tsx --test src/module_b.test.ts",
        workingDirectory: repoRoot,
        status: "RUNNING",
        exitCode: null,
        outputArtifact: null,
        passed: 0,
        failed: 0,
        skipped: 0,
        timestamp: new Date().toISOString(),
        codeVersion: "abc1234",
      });

      // Reconcile & plan resume in a fresh manager instance
      const resumedMgr = new DurableOverhaulStateManager({ stateDir, repoRoot });
      const plan = resumedMgr.reconcileAndPlanResume();

      assert.equal(plan.authoritativeRepoChecked, true);
      assert.equal(plan.latestValidCheckpointId, ckpt.checkpointId);
      assert.deepEqual(plan.verifiedTasksSkipped, ["T1"], "Completed verified task T1 must be preserved");
      assert.ok(
        plan.reclassifiedTasks.some((r) => r.taskId === "T2" && r.from === "RUNNING" && r.to === "INTERRUPTED"),
        "In-flight task T2 must be reclassified from RUNNING to INTERRUPTED"
      );
      assert.ok(
        plan.interruptedTestsDetected.includes("ver-t2-inflight"),
        "Interrupted test execution must be recorded"
      );
      assert.equal(plan.nextTaskToResume, "T2", "Resume must pick earliest incomplete task T2");
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});

describe("DEF-AUD-01 Regression — Chemistry Orbitals vs Astronomy Orbits Full Downstream Pipeline", () => {
  const ASTRO_CONTAMINATION_RE = /solar\s*system|kepler|hệ\s*mặt\s*trời|sao\s*mộc|sao\s*thủy|thiên\s*văn/i;

  const CHEMISTRY_ORBITAL_TOPICS = [
    "Molecular Orbitals",
    "Atomic Orbitals",
    "Hybridization of Atomic Orbitals",
    "Orbital Hybridization",
    "Electron Orbitals",
  ] as const;

  const ASTRONOMY_ORBITAL_TOPICS = [
    "Solar System Orbits",
    "Kepler's Laws of Planetary Motion",
    "Planetary Orbital Mechanics",
  ] as const;

  it("routes all 5 chemistry orbital topics cleanly through M8.10 -> M8.7 -> M8.9 -> M8.11 with zero astronomy contamination", () => {
    for (const topic of CHEMISTRY_ORBITAL_TOPICS) {
      const truth = buildM810SemanticTruth(topic);
      assert.equal(truth.domain, "chemistry", `${topic}: M8.10 domain must be chemistry`);

      const research = conductAutonomousResearch(truth);
      assert.ok(research.establishedFacts.length >= 2, `${topic}: research must produce verified chemistry facts`);
      assert.ok(
        research.establishedFacts.some((fact) => /orbital|lcao|hybridization|σ|π/i.test(fact)),
        `${topic}: research facts must discuss atomic/molecular orbitals`
      );
      assert.ok(
        !ASTRO_CONTAMINATION_RE.test(research.establishedFacts.join(" ")),
        `${topic}: research facts must not contain astronomy contamination`
      );

      const plan = buildSemanticExperiencePlan(topic);
      assert.equal(plan.domain, "chemistry", `${topic}: M8.7 plan domain must be chemistry`);
      assert.equal(plan.templateId, "chemistry_demonstration", `${topic}: M8.7 templateId must be chemistry_demonstration`);
      assert.ok(
        !ASTRO_CONTAMINATION_RE.test(plan.title),
        `${topic}: M8.7 plan title "${plan.title}" must not contain astronomy contamination`
      );
      assert.deepEqual(
        plan.scenes.map((s) => s.sceneKey),
        ["chem_atomic_orbitals", "chem_molecular_bonding", "chem_orbital_hybridization"],
        `${topic}: M8.7 scenes must use chemistry orbital blueprint`
      );

      const theme = resolveDomainTheme(plan.domain, `${topic} ${plan.title}`, "vi");
      assert.equal(theme.badgeKey, "chemistry", `${topic}: M8.9 theme.badgeKey must be chemistry`);

      const visual = resolveViralVisualMode(topic, plan.title, plan.domain);
      assert.equal(visual.visualMode, "chemistry", `${topic}: M8.9 visualMode must be chemistry`);

      const localizedTitle = localizeTopicTitle(plan.title, topic, "vi");
      assert.match(localizedTitle, /obitan|phân tử/i, `${topic}: localized Vietnamese title must mention obitan/phân tử`);
      assert.ok(!ASTRO_CONTAMINATION_RE.test(localizedTitle), `${topic}: localized title must not contain astronomy words`);

      const hooks = getViralHookLines(topic, plan.title, "vi");
      assert.ok(hooks.length > 0, `${topic}: hooks must be non-empty`);
      assert.ok(!ASTRO_CONTAMINATION_RE.test(hooks.join(" ")), `${topic}: hooks must not contain astronomy words`);

      const fakeExp = {
        experienceId: "exp-def-aud-01",
        topic,
        title: plan.title,
        domain: plan.domain,
        scenes: plan.scenes.map((s, idx) => ({
          sceneId: `sc-${idx}`,
          sceneKey: s.sceneKey,
          orderIndex: idx,
          title: s.title,
          purpose: s.purpose,
          conceptsCovered: s.concepts,
          narrationScript: s.narrationScript,
          subtitleCues: [],
          durationSec: s.durationSec,
        })),
      } as unknown as Parameters<typeof localizeSceneContent>[1];

      for (let i = 0; i < plan.scenes.length; i++) {
        const sc = plan.scenes[i]!;
        assert.match(sc.narrationScript, /orbital|s\s+and\s+p|σ|π|hybrid/i, `${topic}: scene ${i} script must discuss orbitals`);
        const locScene = localizeSceneContent(fakeExp.scenes[i]!, fakeExp, i, "vi");
        const subtitleText = locScene.subtitleCues.map((c) => c.text).join(" ");
        const combined = `${locScene.title} ${locScene.purpose} ${subtitleText}`;
        assert.match(combined, /obitan|phân tử|liên kết|lai hóa/i, `${topic}: localized scene ${i} must discuss orbitals in Vietnamese`);
        assert.ok(!ASTRO_CONTAMINATION_RE.test(combined), `${topic}: localized scene ${i} must not contain astronomy words`);
      }
    }
  });

  it("preserves astronomy routing for all 3 planetary/Kepler orbital topics and keeps Bitcoin/Neural Network intact", () => {
    for (const topic of ASTRONOMY_ORBITAL_TOPICS) {
      const truth = buildM810SemanticTruth(topic);
      assert.equal(truth.domain, "astronomy", `${topic}: M8.10 domain must be astronomy`);

      const plan = buildSemanticExperiencePlan(topic);
      assert.equal(plan.domain, "astronomy", `${topic}: M8.7 plan domain must be astronomy`);

      const theme = resolveDomainTheme(plan.domain, `${topic} ${plan.title}`, "vi");
      assert.equal(theme.badgeKey, "astronomy", `${topic}: M8.9 theme.badgeKey must be astronomy`);

      const visual = resolveViralVisualMode(topic, plan.title, plan.domain);
      assert.equal(visual.visualMode, "astronomy", `${topic}: M8.9 visualMode must be astronomy`);
    }

    const btcTruth = buildM810SemanticTruth("Bitcoin Algorithm");
    assert.equal(btcTruth.domain, "cryptography", "Bitcoin Algorithm must resolve to cryptography");

    const nnTruth = buildM810SemanticTruth("Neural Network Architecture");
    assert.equal(nnTruth.domain, "ai", "Neural Network Architecture must resolve to ai");
  });

  it("DEF-FIN-01 & DEF-FIN-02: disambiguates Quantum Computing and grounds unseen academic topics with 3 scenes and honest badges", async () => {
    const qcTruth = buildM810SemanticTruth("Quantum Computing");
    assert.equal(qcTruth.domain, "computer_science");
    assert.equal(qcTruth.subdomain, "quantum_computing");

    const qcPlan = buildSemanticExperiencePlan("Quantum Computing");
    assert.ok(qcPlan.scenes.length >= 3, "Quantum Computing must have >= 3 scenes");

    const qcTitle = localizeTopicTitle(qcPlan.title, "Quantum Computing", "vi");
    assert.match(qcTitle, /Máy tính Lượng tử/i);
    assert.doesNotMatch(qcTitle, /Lưỡng tính sóng-hạt/i);

    const qcVisual = resolveViralVisualMode("Quantum Computing", qcPlan.title, qcPlan.domain);
    assert.equal(qcVisual.visualMode, "concept");

    const eigenTruth = buildM810SemanticTruth("Eigenvalues and Eigenvectors");
    assert.equal(eigenTruth.domain, "mathematics");

    const maxwellTruth = buildM810SemanticTruth("Maxwell's Equations");
    assert.equal(maxwellTruth.domain, "physics");

    const turingTruth = buildM810SemanticTruth("Turing Machine Halting Problem");
    assert.equal(turingTruth.domain, "computer_science");

    const plateTruth = buildM810SemanticTruth("Plate Tectonics Subduction");
    const platePlan = buildSemanticExperiencePlan("Plate Tectonics Subduction");
    assert.ok(platePlan.scenes.length >= 3, "Unseen academic topics must plan >= 3 scenes");
    const plateTheme = resolveDomainTheme(plateTruth.domain, "Plate Tectonics Subduction", "vi");
    assert.equal(plateTheme.badgeKey, "science", "Generic science topics must not default to algorithms badge");

    const academicTargets: Array<{ topic: string; expectedVi: RegExp; expectedCheckId: string }> = [
      { topic: "Quantum Computing", expectedVi: /Máy tính Lượng tử/i, expectedCheckId: "cs_quantum_computing_qubit_unitary" },
      { topic: "Eigenvalues and Eigenvectors", expectedVi: /Trị riêng & Vectơ riêng/i, expectedCheckId: "math_eigenvalues_characteristic_eq" },
      { topic: "Euler's Identity", expectedVi: /Đồng nhất thức Euler/i, expectedCheckId: "curated_stem_euler_identity_verified" },
      { topic: "Maxwell's Equations", expectedVi: /Phương trình Maxwell/i, expectedCheckId: "phys_maxwell_equations_em_wave" },
      { topic: "General Relativity", expectedVi: /Thuyết Tương đối Rộng/i, expectedCheckId: "phys_general_relativity_einstein_gps" },
      { topic: "Turing Machine Halting Problem", expectedVi: /Máy Turing & Bài toán Dừng/i, expectedCheckId: "cs_turing_halting_undecidability" },
      { topic: "Plate Tectonics Subduction", expectedVi: /Kiến tạo Mảng & Đới Hút chìm/i, expectedCheckId: "earth_plate_tectonics_subduction" },
    ];
    for (const target of academicTargets) {
      const truth = buildM810SemanticTruth(target.topic);
      const viTitle = localizeTopicTitle(target.topic, target.topic, "vi");
      assert.match(viTitle, target.expectedVi, `Expected localized Vietnamese title for ${target.topic}`);
      const hooks = getViralHookLines(target.topic, viTitle, "vi");
      assert.equal(hooks.length, 2, `Expected 2-line mobile-safe Vietnamese hook for ${target.topic}`);
      for (const line of hooks) {
        assert.ok(line.trim().length > 0 && line.length <= 38, `Hook line for ${target.topic} must be 1..38 chars (got ${line.length}: "${line}")`);
      }
      const research = conductAutonomousResearch(truth);
      assert.equal(research.fabricatedCitations, false);
      assert.ok(research.establishedFacts.length >= 3, `Expected >= 3 established facts for ${target.topic}`);
      assert.ok(
        research.domainVerificationChecks.some((c) => c.checkId === target.expectedCheckId && c.passed),
        `Expected passing verification check ${target.expectedCheckId} for ${target.topic}`
      );
    }

    // Wave 4: verify Scene 3 generic localization (gen_synthesis_applications) + CS TikTok hashtag
    const qcExp = await new M87ExperienceComposerEngine().composeFromTopic({
      topic: "Quantum Computing",
    });
    assert.ok(qcExp.scenes.length >= 3, "Quantum Computing composed experience must have >= 3 scenes");
    const sc3 = localizeSceneContent(qcExp.scenes[2]!, qcExp, 2, "vi");
    assert.match(sc3.title, /Tổng kết & Ứng dụng thực tế/i, "Scene 3 must localize gen_synthesis_applications to Vietnamese");
    assert.doesNotMatch(sc3.title, /Key Takeaway & Applications/i);
    assert.equal(resolveTikTokDomainHashtag("computer_science", "Quantum Computing", "vi"), "KhoaHocMayTinh");

    // Wave 5: verify Quantum Computing & Turing Machine resolve to computer_science badge (not physics/algorithms)
    const qcTheme = resolveDomainTheme("computer_science", "Quantum Computing", "vi");
    assert.equal(qcTheme.badgeKey, "computer_science");
    assert.equal(qcTheme.badge, "KHOA HỌC MÁY TÍNH");
    const turingTheme = resolveDomainTheme("computer_science", "Turing Machine Halting Problem", "vi");
    assert.equal(turingTheme.badgeKey, "computer_science");

    // Wave 6: verify Vietnamese telemetry metric labels for newly covered STEM domains
    assert.equal(localizeMetricLabel("qubits", "vi"), "SỐ QUBIT");
    assert.equal(localizeMetricLabel("eigenvalue", "vi"), "TRỊ RIÊNG (λ)");
    assert.equal(localizeMetricLabel("wavelength", "vi"), "BƯỚC SÓNG (λ)");
    assert.equal(localizeMetricLabel("plate_velocity", "vi"), "TỐC ĐỘ MẢNG (cm/năm)");
    assert.equal(localizeMetricValue("converged", "vi"), "HỘI TỤ");
    assert.equal(localizeMetricValue("subduction", "vi"), "HÚT CHÌM");

    // Wave 15: verify Vietnamese compound STEM nouns (e.g. "Máy tính Lượng tử") are never split mid-phrase across cues
    const qcCues = splitViralVietnameseCues(
      "Điều chỉnh các tham số của Máy tính Lượng tử để kiểm chứng giả thuyết khoa học.",
      6,
      54
    );
    assert.ok(qcCues.length >= 2);
    for (const c of qcCues) {
      assert.doesNotMatch(c.text, /\bMáy$/i, `Cue must not end on dangling compound prefix "Máy": "${c.text}"`);
      assert.doesNotMatch(c.text, /\bLượng$/i, `Cue must not end on dangling compound prefix "Lượng": "${c.text}"`);
    }

    // Regression m811_job_1797007718624_55a092 (Mandelbrot): never split "tí hon", "bán kính 2", or "giúp mô phỏng"
    const mandelCues = splitViralVietnameseCues(
      "Điểm nào lặp mãi không vượt bán kính 2 sẽ tô đen thành tập Mandelbrot! Phóng to đường biên lên 1 tỷ lần hay 10 mũ 100 lần, những hình xoắn ốc và bản sao Mandelbrot tí hon vẫn tiếp tục nở ra vô tận! Hình học Fractal của Benoit Mandelbrot giúp mô phỏng mây, núi, mạch máu, phổi người và thiết kế ăng-ten đa băng tần siêu nhỏ gọn!",
      18,
      68
    );
    for (const c of mandelCues) {
      assert.doesNotMatch(c.text, /\btí$/i, `Mandelbrot cue must not split "tí hon": "${c.text}"`);
      assert.doesNotMatch(c.text, /\bkính$/i, `Mandelbrot cue must not split "bán kính 2": "${c.text}"`);
      assert.doesNotMatch(c.text, /\bgiúp$/i, `Mandelbrot cue must not end on dangling verb "giúp": "${c.text}"`);
    }
  });
});
