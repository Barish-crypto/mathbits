import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, it } from "node:test";
import { runDomainPipeline } from "../domains/index.js";
import { evaluateSceneAt } from "../m44/sceneGraph.js";
import { buildScientificMotionScene, verifyScientificMotionSync } from "../m44/scientificMotion.js";
import {
  M5AutonomousIntelligenceSystem,
  M5ExperimentMemoryStore,
  M5ImmutableAuditLog,
  M5StrategyRegistry,
  M5_EXPLANATION_STRATEGIES,
  analyzeKnowledgeGaps,
  analyzeProductionIntelligence,
  appendResearchRevision,
  buildAutonomousProductionPlan,
  buildExplanationPlan,
  buildTenAgentContracts,
  checkAutonomousActionSafety,
  computeDependencyWaves,
  detectClaimContradictions,
  executeMultiAgentPlan,
  runAutonomousResearch,
  runIndependentQualityAudit,
  validateIndependentReviewReceipts,
  validateProductionPlanSchema,
} from "./index.js";

describe("M5 Autonomous Educational Video Intelligence System", () => {
  // ── Research Engine ──────────────────────────────────────────────────────
  describe("Phase B — Autonomous Research Engine", () => {
    it("decomposes mathematics derivative topic with consulted local sources & verified claims", () => {
      const pkg = runAutonomousResearch("Why does the derivative represent an instantaneous rate of change?");
      assert.equal(pkg.plan.domainId, "mathematics");
      assert.equal(pkg.plan.conceptId, "derivative_tangent");
      assert.ok(pkg.plan.subtopics.length >= 3);
      assert.ok(pkg.plan.researchQuestions.length >= 3);
      assert.ok(pkg.sources.every((s) => s.consulted));
      assert.ok(pkg.claims.some((c) => c.verificationStatus === "VERIFIED"));
    });

    it("never turns missing evidence on an unsupported topic into VERIFIED", () => {
      const pkg = runAutonomousResearch("Explain speculative quantum consciousness teleportation");
      assert.equal(pkg.sources.length, 0);
      assert.ok(pkg.claims.every((c) => c.verificationStatus === "UNVERIFIED"));
      assert.ok(pkg.plan.knownUncertainties.length > 0);
    });

    it("detects explicit claim contradictions and versions revisions without overwriting", () => {
      const pkg = runAutonomousResearch("How does conservation of energy work?");
      const extra = {
        ...pkg.claims[0]!,
        claimId: "claim-contra",
        claimText: "Total mechanical energy is not conserved and can be created out of nothing.",
        verificationStatus: "DISPUTED" as const,
      };
      const contradictions = detectClaimContradictions([...pkg.claims, extra]);
      assert.ok(contradictions.length >= 1);

      const v2 = appendResearchRevision(pkg, "Added contradictory claim for audit", [extra]);
      assert.equal(v2.revisions.length, pkg.revisions.length + 1);
      assert.ok(v2.contradictions.length >= 1);
    });
  });

  // ── Knowledge Gap Intelligence ───────────────────────────────────────────
  describe("Phase C — Knowledge Gap Detector", () => {
    it("blocks unsupported topics with zero consulted evidence", () => {
      const pkg = runAutonomousResearch("Speculative tachyon alchemy propulsion");
      const gapReport = analyzeKnowledgeGaps(pkg);
      assert.ok(gapReport.blockingGapCount > 0);
      assert.equal(gapReport.decision, "block_topic");
    });

    it("detects non-blocking explicit assumptions for photosynthesis and does not block production", () => {
      const pkg = runAutonomousResearch("How does photosynthesis convert light energy into chemical energy?");
      assert.equal(pkg.plan.domainId, "biology");
      assert.equal(pkg.plan.conceptId, "photosynthesis");
      const gapReport = analyzeKnowledgeGaps(pkg);
      assert.equal(gapReport.blockingGapCount, 0);
      assert.notEqual(gapReport.decision, "block_topic");
    });
  });

  // ── Explanation Planner ──────────────────────────────────────────────────
  describe("Phase D — Explanation Planner", () => {
    it("exposes all 11 strategies and preserves scientific meaning with epistemic labels", () => {
      assert.equal(M5_EXPLANATION_STRATEGIES.length, 11);
      const pkg = runAutonomousResearch("How does conservation of energy work?");
      const plan = buildExplanationPlan(pkg);
      assert.equal(plan.preservesScientificMeaning, true);
      assert.ok(plan.steps.length >= 3);
      assert.ok(plan.steps.some((s) => s.epistemicLabel === "established_fact" || s.epistemicLabel === "scientific_model"));
      assert.ok(plan.commonMisconceptions.length >= 1);
    });
  });

  // ── Production Planner ───────────────────────────────────────────────────
  describe("Phase E — Autonomous Production Planner", () => {
    it("produces schema-valid traceable decisions with alternatives and FREE budget", () => {
      const research = runAutonomousResearch("Why does the derivative represent an instantaneous rate of change?");
      const explanation = buildExplanationPlan(research);
      const prod = buildAutonomousProductionPlan({ research, explanation, variantTypes: ["scientific", "cinematic"] });
      const check = validateProductionPlanSchema(prod);
      assert.equal(check.ok, true);
      assert.equal(prod.resourceBudget.allowPaidProviders, false);
      assert.ok(prod.decisions.length >= 3);
      assert.ok(prod.decisions.every((d) => d.alternatives.length > 0 && d.reasoning.length > 5));
    });
  });

  // ── Multi-Agent Orchestrator ─────────────────────────────────────────────
  describe("Phase F — Multi-Agent Orchestration & Independent Review", () => {
    it("defines 10 specialized roles with acyclic dependency waves & honest local receipts", async () => {
      const contracts = buildTenAgentContracts("physics");
      assert.equal(contracts.length, 10);
      const waves = computeDependencyWaves(contracts);
      assert.ok(waves.length >= 5);

      const run = await executeMultiAgentPlan({ domainId: "physics", executionMode: "local_deterministic", taskHandlers: {} });
      assert.equal(run.receipts.length, 10);
      assert.equal(run.selfApprovalViolations, 0);
      assert.ok(run.receipts.every((r) => r.realHostSubagent === false && r.executionMode === "local_deterministic"));
    });

    it("flags self-approval violation if Research Agent approves its own scientific conclusions", () => {
      const res = validateIndependentReviewReceipts([
        {
          receiptId: "r1",
          taskId: "t1",
          role: "research_agent",
          canonicalSkillId: "algorithm-researcher",
          executionMode: "local_deterministic",
          realHostSubagent: false,
          status: "COMPLETED",
          startedAt: new Date().toISOString(),
          endedAt: new Date().toISOString(),
          durationMs: 1,
          outputArtifacts: [],
          reviewedByRole: "research_agent",
          reviewApproved: true,
          notes: "self-approval test",
        },
      ]);
      assert.equal(res.ok, false);
      assert.ok(res.selfApprovalViolations >= 1);
    });
  });

  // ── Production Intelligence & Strategy Optimization ──────────────────────
  describe("Phase G & H — Production Intelligence & Strategy Optimizer", () => {
    it("computes real metrics and explicitly keeps audienceAnalyticsConnected=false", () => {
      const intel = analyzeProductionIntelligence([
        {
          sourceMilestone: "m4.5",
          jobId: "j1",
          topic: "Derivative",
          domainId: "mathematics",
          conceptId: "derivative",
          variantType: "scientific",
          visualMethod: "3d_mathematical_graph",
          uses3D: true,
          qcVerdict: "PASS",
          warnings: [],
          failures: [],
          renderDurationMs: 25000,
          refinementIterations: 0,
          sha256: "abc",
        },
        {
          sourceMilestone: "m4.5",
          jobId: "j2",
          topic: "Energy",
          domainId: "physics",
          conceptId: "energy_conservation",
          variantType: "cinematic",
          visualMethod: "3d_spatial_simulation",
          uses3D: true,
          qcVerdict: "PASS_WITH_WARNINGS",
          warnings: ["freeze_warning: 1.5s"],
          failures: [],
          renderDurationMs: 31000,
          refinementIterations: 1,
          sha256: "def",
        },
      ]);
      assert.equal(intel.audienceAnalyticsConnected, false);
      assert.equal(intel.samplesAnalyzed, 2);
      assert.ok(intel.frequentQcFindings.some((p) => p.pattern.includes("freeze")));
    });

    it("refuses promotion on insufficient sample size or regression, promotes on >=3 strong samples, and rolls back", () => {
      const reg = new M5StrategyRegistry();
      const cand = reg.proposeExperimentalStrategy("Balanced Adaptive Pacing v1.1", {
        targetDurationSec: 52,
        motionBoost: 1.15,
      });
      assert.equal(cand.lane, "experimental");

      // Insufficient samples -> HOLD
      const smallExp = reg.evaluateControlledExperiment({
        candidateStrategyId: cand.strategyId,
        evaluationMetric: "evaluation_score",
        baselineSamples: [80],
        candidateSamples: [92],
      });
      assert.equal(smallExp.promotionDecision, "HOLD_INSUFFICIENT_EVIDENCE");
      assert.equal(reg.getActiveProductionStrategy().strategyId, "strat-prod-v1");

      // Regression -> REJECT_REGRESSION
      const badExp = reg.evaluateControlledExperiment({
        candidateStrategyId: cand.strategyId,
        evaluationMetric: "evaluation_score",
        baselineSamples: [85, 86, 84],
        candidateSamples: [70, 72, 71],
      });
      assert.equal(badExp.promotionDecision, "REJECT_REGRESSION");

      // Valid controlled experiment (>=3 samples, clear gain) -> PROMOTE + ROLLBACK
      const goodExp = reg.evaluateControlledExperiment({
        candidateStrategyId: cand.strategyId,
        evaluationMetric: "evaluation_score",
        baselineSamples: [80, 81, 79, 80],
        candidateSamples: [89, 91, 90, 88],
      });
      assert.equal(goodExp.promotionDecision, "PROMOTE");
      const promoted = reg.promoteCandidate(cand.strategyId, goodExp);
      assert.equal(promoted.ok, true);
      assert.equal(reg.getActiveProductionStrategy().strategyId, cand.strategyId);

      const rb = reg.rollbackProductionStrategy();
      assert.equal(rb.ok, true);
      assert.equal(reg.getActiveProductionStrategy().strategyId, "strat-prod-v1");
    });
  });

  // ── Experiment Memory, Safety & Audit Chain ──────────────────────────────
  describe("Phase I & L — Versioned Experiment Memory & Self-Improvement Safety", () => {
    it("persists append-only versioned memory including failed experiments", () => {
      const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "m5-mem-"));
      try {
        const store = new M5ExperimentMemoryStore(tmp);
        const r1 = store.record({
          experimentId: "exp-math-deriv",
          jobId: "job-1",
          topic: "Why does derivative work?",
          domainId: "mathematics",
          conceptId: "derivative",
          researchQuestion: "Secant limit",
          hypothesis: "3D tangent improves clarity",
          productionConfig: { fps: 30 },
          inputArtifacts: [],
          outputArtifacts: [],
          evaluationCriteria: ["QC pass"],
          outcome: "FAILED",
          qaVerdict: "FAILED",
          sha256: null,
          failures: ["subtitle_overlap"],
          limitations: [],
          evidenceBackedLessons: ["Keep failed attempt forever"],
        });
        const r2 = store.record({
          ...r1,
          jobId: "job-2",
          outcome: "SUCCESS",
          qaVerdict: "PASS",
          failures: [],
        });
        assert.equal(r1.memoryVersion, 1);
        assert.equal(r2.memoryVersion, 2);
        assert.equal(store.listAll().length, 2);
        assert.equal(store.getKnownFailurePatterns()[0]?.failure, "subtitle_overlap");
      } finally {
        fs.rmSync(tmp, { recursive: true, force: true });
      }
    });

    it("blocks forbidden self-improvement actions and detects audit chain tampering", () => {
      assert.equal(checkAutonomousActionSafety("modify_safety_rules").allowed, false);
      assert.equal(checkAutonomousActionSafety("delete_regression_tests").allowed, false);
      assert.equal(checkAutonomousActionSafety("invoke_paid_service").allowed, false);
      assert.equal(checkAutonomousActionSafety("git_push").allowed, false);
      assert.equal(checkAutonomousActionSafety("optimize_visual_strategy").allowed, true);

      const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "m5-audit-"));
      try {
        const log = new M5ImmutableAuditLog(tmp);
        log.append({ actor: "m5", action: "optimize_visual_strategy", target: "t1", allowed: true, reason: "ok" });
        log.append({ actor: "m5", action: "git_push", target: "repo", allowed: false, reason: "forbidden" });
        assert.equal(log.verifyHashChain().ok, true);

        const raw = fs.readFileSync(log.filePath, "utf8").replace("forbidden", "allowed_hack");
        fs.writeFileSync(log.filePath, raw, "utf8");
        assert.equal(log.verifyHashChain().ok, false);
      } finally {
        fs.rmSync(tmp, { recursive: true, force: true });
      }
    });
  });

  // ── M4.4 Extensions + End-to-End Dry Autonomous Workflow & Independent QA
  describe("Phase J, K & M4.4 Extensions — End-to-End Autonomy & Independent QA", () => {
    it("verifies new M4.4 3D scientific motion scenes for energy_conservation and photosynthesis", () => {
      const physRes = runDomainPipeline("How does conservation of energy work?");
      const bioRes = runDomainPipeline("How does photosynthesis convert light energy into chemical energy?");
      assert.ok(physRes.ok && physRes.model);
      assert.ok(bioRes.ok && bioRes.model);

      const phys = buildScientificMotionScene({
        sceneId: "test-energy",
        model: physRes.model,
        states: physRes.states,
        durationSec: 52,
        fps: 30,
      });
      const bio = buildScientificMotionScene({
        sceneId: "test-photo",
        model: bioRes.model,
        states: bioRes.states,
        durationSec: 52,
        fps: 30,
      });
      const sample = (spec: ReturnType<typeof buildScientificMotionScene>) =>
        [0, 10, 26, 40, 51].map((t) => spec.evaluateDynamicAt(t, evaluateSceneAt(spec.scene, t)));

      assert.equal(verifyScientificMotionSync(physRes.model, sample(phys)).ok, true);
      assert.equal(verifyScientificMotionSync(bioRes.model, sample(bio)).ok, true);
    });

    it("executes full 16-stage autonomous workflow (dry-plan), supports resume/cancel, and enforces Independent QA NOT_VERIFIED for human items", async () => {
      const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "m5-e2e-"));
      const sys = new M5AutonomousIntelligenceSystem({ rootDir: tmp, m45RootDir: path.join(tmp, "m45") });
      try {
        const run = await sys.runAutonomousWorkflow({
          topic: "How does conservation of energy work?",
          runMediaRender: false,
          enableRefinement: false,
        });
        assert.equal(run.status, "COMPLETED");
        assert.equal(run.domainId, "physics");
        assert.equal(run.conceptId, "energy_conservation");
        assert.ok(run.artifactManifest.length >= 15);
        assert.equal(run.independentQa?.humanReviewStatus, "NOT_VERIFIED");
        assert.equal(run.independentQa?.overallAutomatedVerdict, "NOT_VERIFIED");

        // Technical blocker check when MP4 is required but absent
        const strictQa = runIndependentQualityAudit(run, { requireRenderedMp4: true });
        assert.equal(strictQa.hasHardBlocker, true);
        assert.equal(strictQa.overallAutomatedVerdict, "FAILED");

        // Resume idempotency & cancellation
        const resumed = await sys.runAutonomousWorkflow({ topic: run.topic, runMediaRender: false }, run.jobId);
        assert.equal(resumed.jobId, run.jobId);
        const cancelled = sys.requestCancel(run.jobId);
        assert.equal(cancelled?.cancelRequested, true);

        // Blocking topic stops at Stage 4 (evidence_verification)
        const blocked = await sys.runAutonomousWorkflow({
          topic: "Unverified perpetual motion tachyon drive",
          runMediaRender: false,
        });
        assert.equal(blocked.status, "BLOCKED");
        assert.equal(sys.memory.listAll().length, 2);
      } finally {
        sys.close();
        fs.rmSync(tmp, { recursive: true, force: true });
      }
    });
  });
});
