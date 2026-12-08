/**
 * M25 Adaptive Creative Learning — unit + E2E scenario tests.
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, before, describe, it } from "node:test";
import { expectedAgentCount } from "../agents/agentRegistry.js";
import { PRODUCTION_PROMPT_HISTORY, PRODUCTION_PROMPT_VERSION } from "../prompts/productionPrompts.js";
import {
  assertLearningNoThirteenthAgent,
  LEARNING_AGENT_MAP,
  learningAgentMappingRecord,
} from "./agentMapping.js";
import { AdaptiveLearningCore } from "./adaptiveLearningCore.js";
import { AudienceLearningEngine } from "./audienceLearning.js";
import { createLearningExperiment, listLearningExperiments } from "./experiments.js";
import { LearningGovernanceEngine } from "./learningGovernance.js";
import { PromptVersionControl } from "./promptVersionControl.js";
import {
  LEARNING_DATA_ROOT,
  clearPromptOverride,
  listPackages,
  loadLearningMemory,
  loadPackage,
} from "./store.js";
import { LEARNING_ENGINE_VERSION, type LearningPackage } from "./types.js";

const tmpRoot = path.join(os.tmpdir(), `m25-learning-${process.pid}`);

describe("M25 agents invariant", () => {
  it("maps onto exactly 9 agents — no 10th", () => {
    assert.equal(expectedAgentCount(), 9);
    assertLearningNoThirteenthAgent();
    const map = learningAgentMappingRecord();
    assert.equal(map.orchestrate, "ManagerAgent");
    assert.equal(map.feedbackInterpretation, "QAInspectorAgent");
    assert.equal(map.publish, "GrowthOptimizerAgent");
    assert.ok(Object.keys(LEARNING_AGENT_MAP).length >= 12);
  });
});

describe("M25 honesty", () => {
  it("audience defaults to NOT_CONNECTED without metrics", () => {
    const report = new AudienceLearningEngine().learn({});
    assert.equal(report.connectionStatus, "NOT_CONNECTED");
    assert.equal(report.tikTokAnalytics, "NOT_CONNECTED");
    assert.equal(report.engagementMetrics, null);
    assert.equal(report.predictedViews, null);
    assert.equal(report.predictedEngagement, null);
  });

  it("governance forbids secret-looking payloads", () => {
    const g = new LearningGovernanceEngine();
    assert.throws(() => g.assertNoSecrets({ token: "sk-abc123secret" }), /secrets/i);
    g.assertNoSecrets({ topic: "safe topic", mode: "OBSERVE" });
  });

  it("never claims model weight training on packages", async () => {
    const pkg = await new AdaptiveLearningCore().learn({
      topic: "m25 honesty",
      mode: "OBSERVE",
      persist: false,
      createExperiment: false,
    });
    assert.equal(pkg.modelWeightTraining, false);
    assert.equal(pkg.trainingClaim, "none");
    assert.equal(pkg.spendCents, 0);
    assert.equal(pkg.feedback.modelWeightTraining, false);
    assert.equal(pkg.evaluation.modelWeightTraining, false);
    assert.equal(pkg.optimization.modelWeightTraining, false);
    assert.equal(pkg.promptVersions.modelWeightTraining, false);
  });
});

describe("M25 modes", () => {
  it("OBSERVE emits observe_only actions", async () => {
    const pkg = await new AdaptiveLearningCore().learn({
      topic: "observe mode",
      mode: "OBSERVE",
      persist: false,
      createExperiment: false,
    });
    assert.equal(pkg.mode, "OBSERVE");
    assert.ok(pkg.optimization.actions.every((a) => a.kind === "observe_only" || !a.applied));
    assert.ok(pkg.optimization.actions.some((a) => a.kind === "observe_only"));
  });

  it("RECOMMEND emits evidence-backed recommendations without apply", async () => {
    const pkg = await new AdaptiveLearningCore().learn({
      topic: "recommend mode",
      mode: "RECOMMEND",
      visualPassed: false,
      qaOverall: "FAIL",
      persist: false,
      createExperiment: false,
    });
    assert.equal(pkg.mode, "RECOMMEND");
    assert.ok(pkg.optimization.actions.some((a) => a.kind === "recommend"));
    assert.ok(pkg.optimization.actions.filter((a) => a.kind === "recommend").every((a) => !a.applied));
  });

  it("GUARDED can rollback prompt template version without weight training", async () => {
    clearPromptOverride();
    const before = new PromptVersionControl().activeVersion();
    assert.equal(before, PRODUCTION_PROMPT_VERSION);
    const target = PRODUCTION_PROMPT_HISTORY.find((v) => v !== before);
    assert.ok(target);

    const pkg = await new AdaptiveLearningCore().learn({
      topic: "guarded rollback",
      mode: "GUARDED",
      applyGuardedPromptRollback: true,
      guardedPromptTargetVersion: target,
      persist: false,
      createExperiment: false,
    });
    assert.equal(pkg.mode, "GUARDED");
    assert.equal(pkg.promptVersions.activeVersion, target);
    assert.equal(pkg.promptVersions.overriddenByLearning, true);
    assert.equal(pkg.promptVersions.modelWeightTraining, false);
    assert.ok(pkg.optimization.actions.some((a) => a.kind === "guarded_apply" && a.applied));

    // restore catalog for other tests
    new PromptVersionControl().clearOverride();
    assert.equal(new PromptVersionControl().activeVersion(), PRODUCTION_PROMPT_VERSION);
  });
});

describe("M25 experiments + memory", () => {
  it("creates experiments without fabricated significance", () => {
    const exp = createLearningExperiment({
      name: "m25 test exp",
      hypothesis: "A beats B eventually",
      variants: [
        { label: "A", controlledVars: { x: 1 } },
        { label: "B", controlledVars: { x: 2 } },
      ],
      metricsSource: "none",
    });
    assert.equal(exp.fabricatedResults, false);
    assert.equal(exp.significance, "NOT_APPLICABLE");
    assert.ok(listLearningExperiments().some((e) => e.id === exp.id));
  });

  it("persists package + memory from real gate evidence", async () => {
    const pkg = await new AdaptiveLearningCore().learn({
      topic: "persist memory",
      mode: "RECOMMEND",
      visualPassed: false,
      audioPassed: true,
      contentPassed: false,
      productionSuccess: false,
      hooks: {
        cinematicPackageId: "cin-test",
        cinematicPreset: "PREVIEW",
        continuityPackageId: "cont-test",
        continuityValid: true,
        strategyPackageId: "strat-test",
        strategyThesis: "editorial only",
      },
      persist: true,
      createExperiment: true,
    });
    assert.equal(pkg.engineVersion, LEARNING_ENGINE_VERSION);
    const loaded = loadPackage(pkg.id);
    assert.ok(loaded);
    assert.equal(loaded!.id, pkg.id);
    assert.ok(listPackages().some((p) => p.id === pkg.id));
    assert.ok(pkg.memoryAppended.length >= 1);
    assert.ok(loadLearningMemory().length >= 1);
    assert.ok(pkg.hooks.some((h) => h.milestone === "M24"));
    assert.ok(pkg.hooks.some((h) => h.milestone === "M23"));
    assert.ok(pkg.hooks.some((h) => h.milestone === "M22"));
  });
});

describe("M25 E2E learning cycle", () => {
  it("end-to-end OBSERVE→RECOMMEND with M22–M24 hooks and honesty flags", async () => {
    const core = new AdaptiveLearningCore();
    const observe = await core.learn({
      topic: "e2e adaptive learning",
      mode: "OBSERVE",
      jobId: "job-m25-e2e",
      persist: true,
      createExperiment: false,
      hooks: { promptSourceUsed: "local_library" },
    });
    assert.equal(observe.audience.tikTokAnalytics, "NOT_CONNECTED");
    assert.equal(observe.modelWeightTraining, false);

    const recommend = await core.learn({
      topic: "e2e adaptive learning",
      mode: "RECOMMEND",
      jobId: "job-m25-e2e",
      visualPassed: false,
      qaOverall: "FAIL",
      creativeFeedbackItems: [
        {
          code: "hook_weak",
          message: "Hook too generic",
          suggestedAction: "Use concrete pain in first 18 words",
        },
      ],
      hooks: {
        cinematicPackageId: "cin-e2e",
        cinematicPreset: "STANDARD",
        cinematicEncodeClaim: "cpu-libx264",
        continuityPackageId: "cont-e2e",
        continuityValid: false,
        strategyPackageId: "strat-e2e",
        qaOverall: "FAIL",
      },
      persist: true,
      createExperiment: true,
    });

    assert.ok(recommend.optimization.actions.some((a) => a.kind === "recommend"));
    assert.equal(recommend.spendCents, 0);
    assert.equal(recommend.trainingClaim, "none");
    assert.equal(recommend.audience.engagementMetrics, null);
    assert.ok(recommend.experiments.length >= 1);
    assert.ok(recommend.experiments.every((e) => e.fabricatedResults === false));
    assert.ok(recommend.limitations.some((l) => /weight training/i.test(l)));

    // store roundtrip shape
    const round: LearningPackage = loadPackage(recommend.id)!;
    assert.equal(round.agentMapping.orchestrate, "ManagerAgent");
    assert.equal(expectedAgentCount(), 9);
  });
});

describe("M25 store hygiene", () => {
  before(() => {
    fs.mkdirSync(tmpRoot, { recursive: true });
  });
  after(() => {
    // leave LEARNING_DATA_ROOT (gitignored) — only clean tmp
    try {
      fs.rmSync(tmpRoot, { recursive: true, force: true });
    } catch {
      /* ignore */
    }
  });

  it("savePackage writes under data/learning", () => {
    assert.ok(LEARNING_DATA_ROOT.includes(`${path.sep}data${path.sep}learning`));
  });
});
