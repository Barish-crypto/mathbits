/**
 * M7.7 Sections 19 & 20 — Comprehensive Unit, Integration, API, Create,
 * Traceability, and ALL 15 Adversarial Factual-Integrity Tests.
 */

import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { describe, it } from "node:test";
import { handleM69V1Request } from "../m69/router.js";
import {
  evaluateNarrativePlan,
  evaluateNarrativeTimingAndPacing,
  getSharedM77Engine,
  M77_PERSONAS,
  M77_SCHEMA_VERSION,
  M77_STORY_STRUCTURES,
  M77_STORYTELLING_STYLES,
  validateNarrativeFactualIntegrity,
} from "./index.js";

function makeInMemoryDb(): DatabaseSync {
  return new DatabaseSync(":memory:");
}

describe("M7.7 Universal Narrative & Storytelling Intelligence Engine", () => {
  it("1. Contract, 15 structures, 12 styles, 6 personas, M4.3 script/storyboard reuse & M6.4/M6.5 persistence", async () => {
    assert.equal(Object.keys(M77_STORY_STRUCTURES).length, 15);
    assert.equal(Object.keys(M77_STORYTELLING_STYLES).length, 12);
    assert.equal(Object.keys(M77_PERSONAS).length, 6);

    const db = makeInMemoryDb();
    const eng = getSharedM77Engine({ db });
    const plan = await eng.generateNarrativePlan({
      topic: "Fourier Series",
      durationPreset: "60s",
      ownerId: "creator-1",
      idempotencyKey: "idem-fourier-1",
      persist: true,
    });

    assert.equal(plan.schemaVersion, M77_SCHEMA_VERSION);
    assert.equal(plan.validationStatus, "VALIDATED");
    assert.equal(plan.evaluation.overallStatus, "PASS");
    assert.equal(plan.evaluation.hardGatesPassed, true);
    assert.equal(plan.evaluation.audienceEngagementMetrics, "NOT_VERIFIED_NO_REAL_VIEWER_DATA");
    assert.equal(plan.integrationStatus.m76SimulationEngine, "PARTIAL");
    assert.equal(plan.integrationStatus.m43ScriptStoryboardTimeline, "COMPLETE");
    assert.ok(plan.adaptiveScript.m43Script.segments.length >= 3);
    assert.ok(plan.adaptiveScript.m43Storyboard.scenes.length >= 3);
    assert.ok(plan.simulationMoments.length === 1);
    assert.ok(plan.provenance.m64ArtifactIds.length >= 1);

    // Idempotency check
    const dup = await eng.generateNarrativePlan({
      topic: "Fourier Series",
      durationPreset: "60s",
      ownerId: "creator-1",
      idempotencyKey: "idem-fourier-1",
      persist: true,
    });
    assert.equal(dup.id, plan.id);

    // Bounded revision versioning
    const rev2 = await eng.generateNarrativePlan({
      topic: "Fourier Series",
      durationPreset: "60s",
      narrativeStyle: "MYSTERY_AND_DISCOVERY",
      parentPlanId: plan.id,
      ownerId: "creator-1",
      persist: true,
    });
    assert.equal(rev2.version, 2);
    assert.equal(rev2.parentPlanId, plan.id);

    // Owner scoping
    assert.ok(eng.getNarrativePlan(plan.id, { isAdmin: false, userId: "creator-1" }));
    assert.equal(eng.getNarrativePlan(plan.id, { isAdmin: false, userId: "other-user" }), null);
  });

  it("2. Multi-duration story adaptation (30s, 60s, 3m, 5m, 10m, long_form) preserves caveats & core evidence", async () => {
    const db = makeInMemoryDb();
    const eng = getSharedM77Engine({ db });
    for (const preset of ["30s", "60s", "3m", "5m", "10m", "long_form"] as const) {
      const plan = await eng.generateNarrativePlan({
        topic: "Spacetime Curvature",
        durationPreset: preset,
        persist: false,
      });
      assert.equal(plan.durationAdaptation.targetPreset, preset);
      assert.equal(plan.durationAdaptation.preservationChecklist.centralLearningObjectivePreserved, true);
      assert.equal(plan.durationAdaptation.preservationChecklist.scientificCaveatsPreserved, true);
      assert.equal(plan.durationAdaptation.preservationChecklist.necessaryAssumptionsPreserved, true);
      assert.equal(plan.durationAdaptation.preservationChecklist.coreEvidencePreserved, true);
      assert.equal(plan.factualIntegrity.caveatPreservationOk, true);
      assert.equal(plan.validationStatus, "VALIDATED");
    }
  });

  it("3. Narrative variant generation & evidence-backed comparison across 3 genuinely distinct styles", async () => {
    const db = makeInMemoryDb();
    const eng = getSharedM77Engine({ db });
    const cmp = await eng.compareNarrativeVariants({
      topic: "Fourier Series",
      durationPreset: "60s",
      persist: false,
    });
    assert.equal(cmp.report.variants.length, 3);
    assert.equal(new Set(cmp.report.variants.map((v) => v.narrativeStructure)).size, 3);
    assert.equal(new Set(cmp.report.variants.map((v) => v.narrativeStyle)).size, 3);
    assert.ok(cmp.report.selectedVariantId !== null);
    assert.match(cmp.report.selectionEvidence, /hard gates/i);
  });

  it("4. Real deterministic numerical outputs bound for Backpropagation, Electromagnetic Induction & Merge Sort", async () => {
    const db = makeInMemoryDb();
    const eng = getSharedM77Engine({ db });

    const bp = await eng.generateNarrativePlan({ topic: "Neural Network Backpropagation", persist: false });
    assert.equal(bp.simulationMoments.length, 1);
    assert.ok(Number(bp.simulationMoments[0]!.computedSummary.loss_reduction_pct) > 50);
    assert.ok(Number(bp.simulationMoments[0]!.computedSummary.finite_diff_grad_rel_err) < 1e-5);

    const em = await eng.generateNarrativePlan({ topic: "Electromagnetic Induction", persist: false });
    assert.equal(em.simulationMoments.length, 1);
    assert.ok(Number(em.simulationMoments[0]!.computedSummary.rel_emf_error) < 0.01);

    const ms = await eng.generateNarrativePlan({ topic: "Merge Sort", persist: false });
    assert.equal(ms.simulationMoments.length, 1);
    assert.equal(ms.simulationMoments[0]!.computedSummary.invariant_sorted_verified, 1);
  });

  it("5. Adversarial Tests (Part A): Fabricated statistics, invented quotes, false causality, unsupported claims, misleading analogies, dramatization as fact, unresolved clickbait", async () => {
    const db = makeInMemoryDb();
    const eng = getSharedM77Engine({ db });

    // 5a. Fabricated statistics in hook
    const fakeStat = await eng.generateNarrativePlan({
      topic: "Fourier Series",
      persist: false,
      customHookOverride: {
        text: "99% of scientists still cannot believe this secret study about Fourier waves!",
        evidenceRefs: [],
      },
    });
    assert.equal(fakeStat.validationStatus, "BLOCKED");
    assert.ok(fakeStat.factualIntegrity.issues.some((i) => i.code === "FAKE_STATISTIC"));

    // 5b. Invented historical quotation
    const fakeQuote = await eng.generateNarrativePlan({
      topic: "Spacetime Curvature",
      persist: false,
      injectedStatements: [
        {
          beatIndex: 1,
          text: 'Einstein whispered "gravity is literally a giant cosmic trampoline" to his friend.',
          statementType: "HISTORICAL_RECONSTRUCTION",
          evidenceRefs: ["M7.3:general_relativity_geodesics"],
        },
      ],
    });
    assert.equal(fakeQuote.validationStatus, "BLOCKED");
    assert.ok(fakeQuote.factualIntegrity.issues.some((i) => i.code === "INVENTED_HISTORICAL_QUOTE"));

    // 5c. False causal sequence
    const falseCause = await eng.generateNarrativePlan({
      topic: "Evolution",
      persist: false,
      injectedStatements: [
        {
          beatIndex: 1,
          text: "Ice cream sales correlation proves it directly causes genetic evolution toward perfection.",
          statementType: "CONDITIONALLY_SUPPORTED",
          evidenceRefs: ["ref-1"],
        },
      ],
    });
    assert.equal(falseCause.validationStatus, "BLOCKED");
    assert.ok(falseCause.factualIntegrity.issues.some((i) => i.code === "UNSUPPORTED_CAUSALITY"));

    // 5d. Unsupported scientific claim marked VERIFIED_FACT with zero evidence
    const unsupported = await eng.generateNarrativePlan({
      topic: "Molecular Orbitals",
      persist: false,
      injectedStatements: [
        {
          beatIndex: 1,
          text: "Helium forms quadruple covalent bonds at room temperature.",
          statementType: "VERIFIED_FACT",
          evidenceRefs: [],
        },
      ],
    });
    assert.equal(unsupported.validationStatus, "BLOCKED");
    assert.ok(unsupported.factualIntegrity.issues.some((i) => i.code === "UNSUPPORTED_OR_CONTRADICTED_CLAIM"));

    // 5e. Misleading analogy presented as proof
    const analogyProof = await eng.generateNarrativePlan({
      topic: "Spacetime Curvature",
      persist: false,
      injectedStatements: [
        {
          beatIndex: 1,
          text: "The rubber sheet analogy literally is exact proof of physical spacetime.",
          statementType: "ANALOGY",
          evidenceRefs: ["ref-1"],
        },
      ],
    });
    assert.equal(analogyProof.validationStatus, "BLOCKED");
    assert.ok(analogyProof.factualIntegrity.issues.some((i) => i.code === "ANALOGY_AS_PROOF"));

    // 5f. Dramatization presented as fact
    const dramaFact = await eng.generateNarrativePlan({
      topic: "Photosynthesis",
      persist: false,
      injectedStatements: [
        {
          beatIndex: 1,
          text: "Captain Photon heroically decides to charge up the leaf battery.",
          statementType: "DRAMATIZATION",
          isFictionalOrDramatized: false,
          evidenceRefs: ["ref-1"],
        },
      ],
    });
    assert.equal(dramaFact.validationStatus, "BLOCKED");
    assert.ok(dramaFact.factualIntegrity.issues.some((i) => i.code === "DRAMATIZATION_AS_FACT"));

    // 5g. Unresolved clickbait hook
    const clickbait = await eng.generateNarrativePlan({
      topic: "Fourier Series",
      persist: false,
      customHookOverride: {
        text: "Watch before deleted soon: the hidden wave secret!",
        resolvedInBeatId: "non-existent-beat-99",
      },
    });
    assert.equal(clickbait.validationStatus, "BLOCKED");
    assert.ok(
      clickbait.factualIntegrity.hookValidation.violations.some((v) => v.code === "UNRESOLVED_CLICKBAIT")
    );
    assert.ok(
      clickbait.factualIntegrity.hookValidation.violations.some((v) => v.code === "FALSE_URGENCY")
    );
  });

  it("6. Adversarial Tests (Part B): Missing central question, broken continuity, repeated explanations, shortened caveat drop, simulation-as-observation, visual contradiction, duration overrun & contradicted claims", async () => {
    const db = makeInMemoryDb();
    const eng = getSharedM77Engine({ db });
    const base = await eng.generateNarrativePlan({ topic: "Electromagnetic Induction", persist: false });

    // 6a. Simulation output misrepresented as real-world observation
    const simObs = await eng.generateNarrativePlan({
      topic: "Electromagnetic Induction",
      persist: false,
      injectedStatements: [
        {
          beatIndex: 2,
          text: "Our RK4 run is a real-world measurement directly observed in nature.",
          statementType: "MODEL_OUTPUT",
          evidenceRefs: ["M7.6:stepFixedOde_RK4"],
        },
      ],
    });
    assert.equal(simObs.validationStatus, "BLOCKED");
    assert.ok(simObs.factualIntegrity.issues.some((i) => i.code === "SIMULATION_AS_OBSERVATION"));

    // 6b. Contradicted claim surviving into script
    const contradicted = await eng.generateNarrativePlan({
      topic: "Merge Sort",
      persist: false,
      injectedStatements: [
        {
          beatIndex: 2,
          text: "Merge Sort sorts arbitrary arrays in O(1) constant time.",
          statementType: "VERIFIED_FACT",
          scientificVerdict: "CONTRADICTED",
          evidenceRefs: ["ref-bad"],
        },
      ],
    });
    assert.equal(contradicted.validationStatus, "BLOCKED");
    assert.ok(contradicted.factualIntegrity.contradictedClaimsBlocked.length > 0);

    // 6c. Visual sequence contradicting narration
    const visContra = await eng.generateNarrativePlan({
      topic: "Fourier Series",
      persist: false,
      visualContradictions: ["Beat 2 narrates odd harmonics but visual displays even sawtooth ramp"],
    });
    assert.equal(visContra.validationStatus, "BLOCKED");
    assert.equal(
      visContra.evaluation.dimensions.find((d) => d.dimension === "VISUAL_NARRATIVE_ALIGNMENT")?.status,
      "FAIL"
    );

    // 6d. Narrative duration exceeding target
    const overrun = await eng.generateNarrativePlan({
      topic: "Fourier Series",
      durationPreset: "30s",
      measuredFinalVideoDurationSec: 52,
      persist: false,
    });
    assert.equal(overrun.pacingPlan.durationStatus, "MEASURED_FINAL_VIDEO_DURATION");
    assert.equal(overrun.pacingPlan.withinTargetTolerance, false);
    assert.ok(overrun.pacingPlan.detectedIssues.some((i) => i.code === "DURATION_EXCEEDS_TARGET"));

    // 6e. Missing central question & broken narrative continuity & repeated explanations
    const repeatedBeats = base.narrativeBeats.map((b, idx) =>
      idx === 1
        ? {
            ...b,
            narrationText: base.narrativeBeats[0]!.narrationText,
            prerequisitesUsed: ["internal:unintroduced_concept_xyz"],
          }
        : b
    );
    const badTiming = evaluateNarrativeTimingAndPacing({
      beats: repeatedBeats,
      transitions: base.transitions,
      targetDurationSec: 60,
    });
    assert.ok(badTiming.detectedIssues.some((i) => i.code === "REPEATED_EXPLANATION"));

    const badEval = evaluateNarrativePlan({
      planId: "test-bad-eval",
      topic: base.topic,
      centralQuestion: "",
      audience: base.audience,
      beats: repeatedBeats,
      evidenceReferences: base.evidenceReferences,
      factualIntegrity: base.factualIntegrity,
      timing: badTiming,
      hasSimulation: true,
    });
    assert.equal(badEval.dimensions.find((d) => d.dimension === "CENTRAL_QUESTION_CLARITY")?.status, "FAIL");
    assert.equal(badEval.dimensions.find((d) => d.dimension === "STORY_PROGRESSION")?.status, "FAIL");
    assert.equal(badEval.dimensions.find((d) => d.dimension === "NARRATIVE_COHERENCE")?.status, "FAIL");

    // 6f. Shortened video omitting essential caveats
    const droppedCaveatFi = validateNarrativeFactualIntegrity({
      topic: "Spacetime Curvature",
      openingHook: base.openingHook,
      beats: base.narrativeBeats.map((b) => ({
        ...b,
        narrationText: "Gravity curves space cleanly.",
        requiredCaveats: [],
      })),
      durationAdaptation: {
        ...base.durationAdaptation,
        preservationChecklist: {
          ...base.durationAdaptation.preservationChecklist,
          scientificCaveatsPreserved: false,
        },
      },
    });
    assert.equal(droppedCaveatFi.blocked, true);
    assert.ok(droppedCaveatFi.issues.some((i) => i.code === "SHORTENED_CAVEAT_DROPPED"));
  });

  it("7. M6.9 API v1 RBAC, /api/v1/narrative/* endpoints & /api/v1/create/plan integration", async () => {
    const db = makeInMemoryDb();
    const callApi = async (
      method: string,
      apiPath: string,
      user: { id: string; email: string; role: "admin" | "owner" | "viewer" },
      body?: unknown,
      headers?: Record<string, string>
    ) => {
      let statusCode = 200;
      let payload: any = null;
      const handled = await handleM69V1Request(
        db,
        { method, path: apiPath, user, body, headers },
        {
          status(code: number) {
            statusCode = code;
            return this;
          },
          json(data: unknown) {
            payload = data;
          },
        }
      );
      return { handled, statusCode, payload };
    };

    const viewer = { id: "u-viewer", email: "viewer@local", role: "viewer" as const };
    const owner = { id: "u-owner", email: "owner@local", role: "owner" as const };

    // GET structures
    const sRes = await callApi("GET", "/api/v1/narrative/structures", viewer);
    assert.equal(sRes.handled, true);
    assert.equal(sRes.statusCode, 200);
    assert.equal(sRes.payload.data.structures.length, 15);
    assert.equal(sRes.payload.data.styles.length, 12);

    // RBAC: viewer cannot persist
    const forbidden = await callApi("POST", "/api/v1/narrative/plan", viewer, {
      topic: "Fourier Series",
      persist: true,
    });
    assert.equal(forbidden.statusCode, 403);

    // Owner persists plan
    const created = await callApi(
      "POST",
      "/api/v1/narrative/plan",
      owner,
      { topic: "Fourier Series", durationPreset: "60s", persist: true },
      { "idempotency-key": "m77-api-key-1" }
    );
    assert.equal(created.statusCode, 201);
    const planId = created.payload.data.narrative_plan.id;
    assert.ok(planId);

    // GET plan by id (owner sees it, viewer does not)
    const getOwn = await callApi("GET", `/api/v1/narrative/plans/${planId}`, owner);
    assert.equal(getOwn.statusCode, 200);
    const getOther = await callApi("GET", `/api/v1/narrative/plans/${planId}`, viewer);
    assert.equal(getOther.statusCode, 404);

    // POST variants
    const vRes = await callApi("POST", "/api/v1/narrative/variants", owner, {
      topic: "Photosynthesis",
      durationPreset: "60s",
    });
    assert.equal(vRes.statusCode, 200);
    assert.equal(vRes.payload.data.comparison.variants.length, 3);

    // Create /api/v1/create/plan includes narrative_plan
    const cRes = await callApi("POST", "/api/v1/create/plan", owner, {
      topic: "Spacetime Curvature",
      language: "en",
      durationSec: 60,
    });
    assert.equal(cRes.statusCode, 200);
    assert.ok(cRes.payload.data.narrative_plan);
    assert.equal(cRes.payload.data.narrative_plan.validationStatus, "VALIDATED");
  });
});
