import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { detectDomain, getDomainPlugin } from "../domains/registry.js";
import type { M43QualityReport, M43ScientificClaim } from "../m43/types.js";
import { buildScientificMotionScene, verifyScientificMotionSync } from "../m44/scientificMotion.js";
import { evaluateSceneAt } from "../m44/sceneGraph.js";
import {
  M45AIDirector,
  M45ResourceTracker,
  M45_NARRATIVE_STRUCTURES,
  auditCanonicalSkillsOnDisk,
  buildCinematicPlan,
  buildNarrativePlan,
  buildRepairPlan,
  buildVariantConfigs,
  compareVariants,
  composeAdaptiveTimeline,
  evaluateVariant,
  planVisualStrategy,
  runBoundedRefinementLoop,
  splitSceneInComposition,
  validateCinematicPlan,
  validateCompositionIntegrity,
  validateNarrativePlan,
  verifyVariantsDifferMeaningfully,
} from "./index.js";
import type { M45VariantOutput } from "./types.js";

function makeClaim(id: string, text: string): M43ScientificClaim {
  return {
    claimId: id,
    claimText: text,
    domain: "mathematics",
    sourceReferences: ["M4.2"],
    evidenceType: "computational_simulation",
    confidence: 0.95,
    verificationStatus: "VERIFIED",
    isIdealizedModel: true,
    assumptions: [text],
    excludeFromNarration: false,
    relatedScriptSegmentId: null,
    relatedStoryboardSceneId: null,
    relatedVisualizationRef: null,
  };
}

describe("M4.5 — AI Director & Adaptive Video Intelligence Engine", () => {
  describe("Prerequisite M4.2 & M4.4 scientific models for Exp A, B, C", () => {
    it("resolves and validates derivative_tangent, spacetime_curvature, and protein_synthesis models + M4.4 motion scenes", () => {
      const topics = [
        { topic: "Understanding derivatives geometrically", expectedDomain: "mathematics", expectedConcept: "derivative_tangent" },
        { topic: "Einstein's spacetime curvature", expectedDomain: "physics", expectedConcept: "spacetime_curvature" },
        { topic: "How a cell produces proteins", expectedDomain: "biology", expectedConcept: "protein_synthesis" },
      ] as const;
      for (const t of topics) {
        const res = detectDomain(t.topic);
        assert.equal(res.domainId, t.expectedDomain);
        assert.equal(res.conceptId, t.expectedConcept);
        const plugin = getDomainPlugin(res.domainId!)!;
        const model = plugin.buildModel({ topic: t.topic, conceptId: res.conceptId!, concept: res.conceptId! });
        const states = plugin.generateStates(model, { stepCount: 12 });
        const frames = plugin.buildVisualization(model, states);
        const sciRes = plugin.validateScientificConsistency(model, states, frames);
        assert.equal(sciRes.ok, true, `Unexpected scientific issues for ${t.expectedConcept}: ${sciRes.issues.map((i) => i.message).join("; ")}`);
        const m44Scene = buildScientificMotionScene({
          sceneId: `test-${t.expectedConcept}`,
          model,
          states,
          frames,
          aspectRatio: "vertical_9x16",
          durationSec: 52,
          fps: 30,
          directorOverrides: { variantStyle: "cinematic", motionBoost: 1.2 },
        });
        const samples = [0, 13, 26, 39, 51].map((sec) => {
          const base = evaluateSceneAt(m44Scene.scene, sec);
          return m44Scene.evaluateDynamicAt(sec, base);
        });
        const sync = verifyScientificMotionSync(model, samples);
        assert.equal(sync.ok, true, `M4.4 sync failed for ${t.expectedConcept}: ${sync.errors.join("; ")}`);
      }
    });
  });

  describe("Phase B — AI Director Core (Decision Contract & Fallback)", () => {
    it("produces structured machine-readable DirectorPlan with traceable decisions", () => {
      const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "m45-plan-"));
      const director = new M45AIDirector({ rootDir: tmp });
      try {
        const res = director.createDirectorPlan({
          topic: "Understanding derivatives geometrically",
          variantTypes: ["scientific", "cinematic"],
          targetDurationSec: 52,
        });
        assert.equal(res.ok, true);
        assert.ok(res.plan);
        assert.equal(res.plan.domainId, "mathematics");
        assert.equal(res.plan.conceptId, "derivative_tangent");
        assert.ok(res.plan.decisions.length >= 5);
        for (const d of res.plan.decisions) {
          assert.ok(d.decisionId);
          assert.ok(d.inputEvidence.length > 0);
          assert.ok(d.selectedStrategy.length > 0);
          assert.ok(d.alternativesConsidered.length > 0);
          assert.ok(d.rationale.length > 0);
          assert.ok(d.uncertaintyNote.length > 0);
          assert.ok(d.confidence > 0 && d.confidence <= 1);
        }
      } finally {
        director.close();
        fs.rmSync(tmp, { recursive: true, force: true });
      }
    });

    it("falls back honestly to UNSUPPORTED for domains without verified M4.2 models", () => {
      const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "m45-unsup-"));
      const director = new M45AIDirector({ rootDir: tmp });
      try {
        const res = director.createDirectorPlan({ topic: "Keynesian fiscal multiplier in macroeconomics" });
        assert.equal(res.ok, false);
        assert.equal(res.unsupportedDomain, true);
      } finally {
        director.close();
        fs.rmSync(tmp, { recursive: true, force: true });
      }
    });
  });

  describe("Phase C — Narrative Intelligence Engine", () => {
    it("supports all 8 canonical narrative structures and validates progression", () => {
      assert.equal(Object.keys(M45_NARRATIVE_STRUCTURES).length, 8);
      const plugin = getDomainPlugin("physics")!;
      const model = plugin.buildModel({ topic: "Einstein's spacetime curvature", concept: "spacetime_curvature" });
      const claims = model.assumptions.map((a, i) => makeClaim(`c-${i + 1}`, a));
      const plan = buildNarrativePlan({
        planId: "nar-test",
        topic: "Einstein's spacetime curvature",
        domainId: "physics",
        conceptId: "spacetime_curvature",
        model,
        claims,
      });
      const val = validateNarrativePlan(plan, new Set(claims.map((c) => c.claimId)));
      assert.equal(val.ok, true, `Narrative errors: ${val.errors.join("; ")}`);
      assert.equal(plan.scenes.length, 4);
      assert.ok(plan.furtherQuestions.length >= 2);
    });

    it("detects repetitive narration and unknown/unverified claim references", () => {
      const plugin = getDomainPlugin("mathematics")!;
      const model = plugin.buildModel({ topic: "Understanding derivatives geometrically", concept: "derivative_tangent" });
      const plan = buildNarrativePlan({
        planId: "nar-dup",
        topic: "Understanding derivatives geometrically",
        domainId: "mathematics",
        conceptId: "derivative_tangent",
        model,
        claims: [makeClaim("c-1", "f'(x)=2x-2")],
      });
      plan.scenes[1]!.narrationDraft = plan.scenes[0]!.narrationDraft;
      plan.scenes[2]!.claimIds = ["unverified-claim-999"];
      const val = validateNarrativePlan(plan, new Set(["c-1"]));
      assert.equal(val.ok, false);
      assert.ok(val.errors.some((e) => e.includes("repetitive")));
      assert.ok(val.errors.some((e) => e.includes("unverified-claim-999")));
    });
  });

  describe("Phase D & E — Visual Planner & Cinematic Directing Engine", () => {
    it("selects 2D over decorative 3D for planar calculus, and 3D for spacetime curvature", () => {
      const mathModel = getDomainPlugin("mathematics")!.buildModel({ topic: "Understanding derivatives geometrically", concept: "derivative_tangent" });
      const mathNar = buildNarrativePlan({ planId: "n1", topic: "derivatives", domainId: "mathematics", conceptId: "derivative_tangent", model: mathModel, claims: [] });
      const mathVis = planVisualStrategy({ topic: "derivatives", model: mathModel, narrative: mathNar });
      assert.equal(mathVis.uses3D, false);
      assert.equal(mathVis.primaryMethod, "2d_geometric_construction");

      const physModel = getDomainPlugin("physics")!.buildModel({ topic: "Einstein's spacetime curvature", concept: "spacetime_curvature" });
      const physNar = buildNarrativePlan({ planId: "n2", topic: "spacetime", domainId: "physics", conceptId: "spacetime_curvature", model: physModel, claims: [] });
      const physVis = planVisualStrategy({ topic: "spacetime", model: physModel, narrative: physNar });
      assert.equal(physVis.uses3D, true);
      assert.equal(physVis.primaryMethod, "3d_curved_manifold_analogy");

      const cin = buildCinematicPlan({ planId: "c1", narrative: physNar, visualStrategy: physVis, variantType: "cinematic" });
      const cinVal = validateCinematicPlan(cin);
      assert.equal(cinVal.ok, true);
      assert.equal(cin.shots.length, physNar.scenes.length);
    });
  });

  describe("Phase F & G — Adaptive Scene Composer & Multi-Variant Generation", () => {
    it("maintains contiguous timeline + subtitle bounds and preserves claims when splitting scenes", () => {
      const model = getDomainPlugin("biology")!.buildModel({ topic: "How a cell produces proteins", concept: "protein_synthesis" });
      const claims = [makeClaim("bio-c1", "DNA->RNA->Protein")];
      const nar = buildNarrativePlan({ planId: "nb", topic: "protein synthesis", domainId: "biology", conceptId: "protein_synthesis", model, claims });
      const vis = planVisualStrategy({ topic: "protein synthesis", model, narrative: nar });
      const cin = buildCinematicPlan({ planId: "cb", narrative: nar, visualStrategy: vis, variantType: "scientific" });
      const comp = composeAdaptiveTimeline({ compositionId: "comp-1", narrative: nar, cinematic: cin, targetDurationSec: 52, fps: 30 });
      assert.equal(validateCompositionIntegrity(comp).ok, true);

      const split = splitSceneInComposition(comp, "scene-2");
      assert.equal(split.scenes.length, comp.scenes.length + 1);
      assert.equal(validateCompositionIntegrity(split).ok, true);
      assert.ok(split.preservedClaimIds.includes("bio-c1"));
    });

    it("generates meaningfully distinct variants under resource limits", () => {
      const variants = buildVariantConfigs({
        domainId: "mathematics",
        conceptId: "derivative_tangent",
        requestedTypes: ["scientific", "cinematic", "conceptual", "documentary"],
        maxVariants: 3,
      });
      assert.equal(variants.length, 3);
      const diff = verifyVariantsDifferMeaningfully(variants);
      assert.equal(diff.ok, true);
      assert.ok(diff.pairDiffs.every((p) => p.diffDimensions.length >= 2));
    });
  });

  describe("Phase H, I, J — Evaluation, Bounded Refinement & Comparison", () => {
    it("treats scientific accuracy errors as non-compensable hard blockers and UNREPAIRABLE autonomously", async () => {
      const model = getDomainPlugin("mathematics")!.buildModel({ topic: "Understanding derivatives geometrically", concept: "derivative_tangent" });
      const claims = [makeClaim("c1", "f'(x)=2x-2")];
      const nar = buildNarrativePlan({ planId: "n", topic: "derivatives", domainId: "mathematics", conceptId: "derivative_tangent", model, claims });
      const vis = planVisualStrategy({ topic: "derivatives", model, narrative: nar });
      const cin = buildCinematicPlan({ planId: "c", narrative: nar, visualStrategy: vis, variantType: "cinematic" });
      const comp = composeAdaptiveTimeline({ compositionId: "cp", narrative: nar, cinematic: cin, targetDurationSec: 52, fps: 30 });

      const evalBroken = evaluateVariant({
        evaluationId: "ev-broken",
        variantId: "var-broken",
        narrative: nar,
        visualStrategy: vis,
        cinematic: cin,
        composition: comp,
        validClaimIds: new Set(["c1"]),
        scientificConsistencyIssues: ["Slope mismatch f'(x) != 2x-2"],
      });
      assert.equal(evalBroken.hasHardBlocker, true);
      assert.equal(evalBroken.automatedVerdict, "FAILED");
      assert.equal(evalBroken.humanReviewStatus, "NOT_VERIFIED");
      assert.ok(evalBroken.humanNotVerifiedItems.length >= 4);

      const refRes = await runBoundedRefinementLoop({
        initialJobId: "j0",
        initialMp4Path: null,
        initialSha256: null,
        initialConfig: buildVariantConfigs({ domainId: "mathematics", conceptId: "derivative_tangent", requestedTypes: ["cinematic"], maxVariants: 1 })[0]!,
        initialComposition: comp,
        initialEvaluation: evalBroken,
        maxIterations: 2,
        budgetRemainingMs: () => 60000,
        applyAndReEvaluate: async () => {
          throw new Error("Should not attempt autonomous mutation on scientific hard blocker");
        },
      });
      assert.equal(refRes.stopReason, "UNREPAIRABLE");
      assert.equal(refRes.iterationsRun, 0);

      const evalClean = evaluateVariant({
        evaluationId: "ev-clean",
        variantId: "var-clean",
        narrative: nar,
        visualStrategy: vis,
        cinematic: cin,
        composition: comp,
        validClaimIds: new Set(["c1"]),
        scientificConsistencyIssues: [],
      });
      const dummyVar = (id: string, vt: "cinematic" | "scientific", ev: typeof evalClean): M45VariantOutput => ({
        variantId: id,
        variantType: vt,
        config: buildVariantConfigs({ domainId: "mathematics", conceptId: "derivative_tangent", requestedTypes: [vt], maxVariants: 1 })[0]!,
        m43JobId: id,
        status: "COMPLETED",
        narrative: nar,
        visualStrategy: vis,
        cinematicPlan: cin,
        composition: comp,
        finalVideo: null,
        renderMetrics: null,
        qcReport: null,
        evaluation: ev,
        refinement: null,
        traceabilityPath: null,
      });
      const cmp = compareVariants([
        dummyVar("var-cin-broken", "cinematic", evalBroken),
        dummyVar("var-sci-clean", "scientific", evalClean),
      ]);
      assert.equal(cmp.recommendedVariantId, "var-sci-clean");
      assert.equal(cmp.entries[0]!.disqualifiedByHardBlocker, true);
      assert.equal(cmp.entries[0]!.weightedScore, 0);
    });

    it("executes bounded refinement on auto-fixable warnings and tracks before/after improvement", async () => {
      const model = getDomainPlugin("mathematics")!.buildModel({ topic: "Understanding derivatives geometrically", concept: "derivative_tangent" });
      const claims = [makeClaim("c1", "f'(x)=2x-2")];
      const nar = buildNarrativePlan({ planId: "n", topic: "derivatives", domainId: "mathematics", conceptId: "derivative_tangent", model, claims });
      const vis = planVisualStrategy({ topic: "derivatives", model, narrative: nar });
      const cin = buildCinematicPlan({ planId: "c", narrative: nar, visualStrategy: vis, variantType: "scientific" });
      const comp = composeAdaptiveTimeline({ compositionId: "cp", narrative: nar, cinematic: cin, targetDurationSec: 52, fps: 30 });

      const fakeQcWarn: M43QualityReport = {
        version: "m4.3",
        jobId: "j1",
        outputPath: "/tmp/a.mp4",
        automatedVerdict: "WARNING",
        overallVerdict: "NOT_VERIFIED",
        checks: [
          { id: "ffprobe_resolution", category: "video", status: "PASS", detail: "1080x1920", automated: true },
          { id: "ffmpeg_freezedetect", category: "video", status: "WARNING", detail: "2 freeze segments detected", automated: true },
        ],
        warnings: ["2 freeze segments detected"],
        failures: [],
        notVerifiedItems: ["Human pedagogy review"],
        ffprobe: null,
        generatedAt: new Date().toISOString(),
      };
      const before = evaluateVariant({
        evaluationId: "ev-b",
        variantId: "v1",
        narrative: nar,
        visualStrategy: vis,
        cinematic: cin,
        composition: comp,
        validClaimIds: new Set(["c1"]),
        qcReport: fakeQcWarn,
      });
      assert.ok(buildRepairPlan(before).some((a) => a.repairKind === "motion_boost"));

      const fakeQcClean: M43QualityReport = {
        ...fakeQcWarn,
        jobId: "j2",
        automatedVerdict: "PASS",
        warnings: [],
        checks: [
          { id: "ffprobe_resolution", category: "video", status: "PASS", detail: "1080x1920", automated: true },
          { id: "ffmpeg_freezedetect", category: "video", status: "PASS", detail: "0 freeze segments detected", automated: true },
        ],
      };

      const ref = await runBoundedRefinementLoop({
        initialJobId: "j1",
        initialMp4Path: "/tmp/a.mp4",
        initialSha256: "aaa",
        initialConfig: buildVariantConfigs({ domainId: "mathematics", conceptId: "derivative_tangent", requestedTypes: ["scientific"], maxVariants: 1 })[0]!,
        initialComposition: comp,
        initialEvaluation: before,
        maxIterations: 2,
        budgetRemainingMs: () => 60000,
        applyAndReEvaluate: async ({ nextComposition }) => ({
          jobId: "j2",
          mp4Path: "/tmp/b.mp4",
          sha256: "bbb",
          freezeSegments: 0,
          evaluation: evaluateVariant({
            evaluationId: "ev-a",
            variantId: "v1",
            narrative: nar,
            visualStrategy: vis,
            cinematic: cin,
            composition: nextComposition,
            validClaimIds: new Set(["c1"]),
            qcReport: fakeQcClean,
          }),
        }),
      });
      assert.equal(ref.stopReason, "PASS");
      assert.equal(ref.iterationsRun, 1);
      assert.equal(ref.iterations[0]!.improved, true);
      assert.ok(ref.afterEvaluation.automatedScore > ref.beforeEvaluation.automatedScore);
      assert.equal(ref.finalJobId, "j2");
    });
  });

  describe("Phase K & M — Skill Audit & Resource Intelligence", () => {
    it("verifies all 15 canonical skills on disk and enforces FREE/LOCAL-FIRST resource budget", () => {
      const audit = auditCanonicalSkillsOnDisk();
      assert.equal(audit.totalCanonical, 15);
      assert.equal(audit.presentCount, 15, `Missing skills: ${audit.missing.join(", ")}`);

      const tracker = new M45ResourceTracker({ maxVariants: 2, allowPaidProviders: true });
      assert.equal(tracker.budget.allowPaidProviders, false);
      assert.equal(tracker.canRenderAnotherVariant(), true);
      tracker.recordRender({ durationMs: 12000, renderedFrames: 1200, cachedFrames: 360, assetBytes: 1_500_000 });
      tracker.recordRender({ durationMs: 14000, renderedFrames: 1200, cachedFrames: 360, assetBytes: 1_600_000 });
      assert.equal(tracker.canRenderAnotherVariant(), false);
      const snap = tracker.snapshot();
      assert.equal(snap.gpuUsed, false);
      assert.equal(snap.gpuTimeMs, null);
      assert.equal(snap.paidProviderCalls, 0);
      assert.equal(snap.variantsRendered, 2);
      assert.ok(snap.cacheHitRate > 0.2);
    });
  });

  describe("End-to-End Dry Production (No Media Render)", () => {
    it("runs full multi-variant planning, evaluation, comparison, and persistence", async () => {
      const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "m45-e2e-dry-"));
      const director = new M45AIDirector({ rootDir: tmp });
      try {
        const job = await director.runProduction({
          topic: "Understanding derivatives geometrically",
          variantTypes: ["scientific", "cinematic"],
          runMediaRender: false,
          enableRefinement: false,
        });
        assert.equal(job.status, "COMPLETED");
        assert.equal(job.variants.length, 2);
        assert.ok(job.comparison);
        assert.ok(job.selectedVariantId);
        assert.ok(director.getJob(job.directorJobId));
      } finally {
        director.close();
        fs.rmSync(tmp, { recursive: true, force: true });
      }
    });
  });
});
