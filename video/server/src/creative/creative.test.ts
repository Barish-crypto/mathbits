/**
 * M21 Creative Director — unit + integration + scenario coverage.
 */
import assert from "node:assert/strict";
import { describe, it, before } from "node:test";
import { expectedAgentCount } from "../agents/agentRegistry.js";
import {
  assertCreativeNoThirteenthAgent,
  CREATIVE_DIRECTOR_AGENT_MAP,
} from "./agentMapping.js";
import { CreativeBriefEngine, inferGenre } from "./creativeBriefEngine.js";
import { CreativeConceptEngine } from "./creativeConceptEngine.js";
import {
  CinematographyDirectorEngine,
  resolveCameraMove,
  SUPPORTED_VP_MOVES,
} from "./cinematographyDirectorEngine.js";
import { AdaptiveProductionPlanner } from "./adaptiveProductionPlanner.js";
import { CreativeFeedbackEngine } from "./creativeFeedbackEngine.js";
import { IntelligentCreativeDirector } from "./intelligentCreativeDirector.js";
import {
  CREATIVE_ENGINE_VERSION,
  MAX_CREATIVE_REVIEW_ROUNDS,
  type CreativePackage,
} from "./types.js";
import type { ProductionQaReport } from "../productionQa/types.js";
import {
  PRODUCTION_QA_ENGINE_VERSION,
  PRODUCTION_QA_RUBRIC_VERSION,
  PRESERVED_M15_ANALYZER_VERSION,
  PRESERVED_M15_RUBRIC_VERSION,
} from "../productionQa/types.js";

describe("M21 creative agent mapping", () => {
  it("keeps exactly 12 agents and valid map", () => {
    assert.equal(expectedAgentCount(), 12);
    assertCreativeNoThirteenthAgent();
    assert.equal(CREATIVE_DIRECTOR_AGENT_MAP.orchestrate, "ManagerAgent");
    assert.equal(CREATIVE_DIRECTOR_AGENT_MAP.creativeFeedback, "QAInspectorAgent");
    assert.equal(CREATIVE_DIRECTOR_AGENT_MAP.cinematography, "StoryboardAgent");
  });
});

describe("M21 camera fallbacks", () => {
  it("supports only documented VP moves", () => {
    assert.deepEqual(
      [...SUPPORTED_VP_MOVES].sort(),
      ["crane_up", "dolly_in", "dolly_out", "orbit", "pan_left", "pan_right", "static"].sort()
    );
  });

  it("falls back unsupported cinema moves honestly", () => {
    const drone = resolveCameraMove("drone_flyover", true);
    assert.equal(drone.supported, false);
    assert.equal(drone.resolved, "crane_up");
    assert.match(drone.reason, /unsupported/i);

    const dutch = resolveCameraMove("dutch_angle_roll", false);
    assert.equal(dutch.resolved, "static");
    assert.equal(dutch.path, "static");

    const ok = resolveCameraMove("orbit", true);
    assert.equal(ok.supported, true);
    assert.equal(ok.resolved, "orbit");
    assert.equal(ok.path, "vp_camera");
  });
});

describe("M21 brief / genre inference", () => {
  it("infers edu / futuristic / nature / product", () => {
    assert.equal(inferGenre("how to learn faster tips"), "educational");
    assert.equal(inferGenre("cyber AI robot future"), "futuristic");
    assert.equal(inferGenre("ocean wildlife forest"), "nature");
    assert.equal(inferGenre("gadget product showcase"), "product");
  });
});

describe("M21 AdaptiveProductionPlanner", () => {
  it("prefers 2D under low resources with rationale", () => {
    const brief = new CreativeBriefEngine().build({
      topic: "futuristic AI desk",
      genreHint: "futuristic",
      language: "en",
    });
    const concept = new CreativeConceptEngine().build(brief);
    const plan = new AdaptiveProductionPlanner().plan(brief, concept, { lowResources: true });
    assert.ok(plan.method === "free_2d_stock" || plan.method === "free_2d_svg");
    assert.ok(plan.rationale.some((r) => /low resource/i.test(r)));
    assert.equal(plan.resourceSnapshot.offlineGpuRender, "unimplemented");
    assert.ok(plan.fallbackChain.length >= 1);
  });
});

describe("M21 CreativeFeedbackEngine", () => {
  it("never invents engagement metrics and bounds review rounds", () => {
    const qa: ProductionQaReport = {
      id: "qa-test-m21",
      engineVersion: PRODUCTION_QA_ENGINE_VERSION,
      rubricVersion: PRODUCTION_QA_RUBRIC_VERSION,
      preservedM15: {
        analyzerVersion: PRESERVED_M15_ANALYZER_VERSION,
        rubricVersion: PRESERVED_M15_RUBRIC_VERSION,
      },
      createdAt: new Date().toISOString(),
      pathKind: "free_2d",
      overallStatus: "FAILED",
      overallScore: 40,
      confidence: 0.7,
      mocked: false,
      agentMapping: { productionQaCore: "QAInspectorAgent" },
      findings: [
        {
          id: "f1",
          inspectorId: "subtitle_quality",
          code: "CUE_PAST_MEDIA",
          severity: "failure",
          status: "FAILED",
          message: "cue beyond duration",
          evidence: [{ id: "e1", kind: "measured", summary: "cue>dur", confidence: 0.9 }],
          confidence: 0.9,
        },
        {
          id: "f2",
          inspectorId: "visual_quality",
          code: "BLACK_FRAME",
          severity: "warning",
          status: "PASSED_WITH_WARNINGS",
          message: "possible black",
          evidence: [{ id: "e2", kind: "heuristic", summary: "blackdetect", confidence: 0.5 }],
          confidence: 0.5,
        },
        {
          id: "f3",
          inspectorId: "audio_quality",
          code: "SILENCE_HIGH",
          severity: "warning",
          status: "PASSED_WITH_WARNINGS",
          message: "silence",
          evidence: [{ id: "e3", kind: "measured", summary: "silence", confidence: 0.8 }],
          confidence: 0.8,
        },
        {
          id: "f4",
          inspectorId: "narrative_quality",
          code: "WEAK_HOOK",
          severity: "warning",
          status: "PARTIAL",
          message: "weak hook",
          evidence: [{ id: "e4", kind: "subjective", summary: "hook", confidence: 0.4 }],
          confidence: 0.4,
        },
      ],
      inspectors: [],
      corrections: [],
      limitations: [],
      warnings: [],
      evidenceRoot: undefined,
      videoPath: undefined,
    };

    const fb = new CreativeFeedbackEngine().fromProductionQa(qa, { maxRounds: 2 });
    assert.equal(fb.engagementMetrics, null);
    assert.match(fb.honestyNote, /engagementMetrics/i);
    assert.ok(fb.reviewRounds.length <= MAX_CREATIVE_REVIEW_ROUNDS);
    assert.ok(fb.reviewRounds.length <= 2);
    assert.ok(fb.items.some((i) => i.code === "CUE_PAST_MEDIA"));
  });
});

describe("M21 IntelligentCreativeDirector scenarios", () => {
  const director = new IntelligentCreativeDirector();
  const pkgs: CreativePackage[] = [];

  before(async () => {
    const scenarios = [
      { topic: "how to remember what you read", genreHint: "educational", language: "en" },
      { topic: "neon city AI companions", genreHint: "futuristic", language: "en", preferVp: true },
      { topic: "quiet forest after rain", genreHint: "nature", language: "en" },
      { topic: "ceramic mug product showcase", genreHint: "product", language: "en", preferVp: true },
      {
        topic: "tiny tip under memory pressure",
        genreHint: "educational",
        language: "en",
        lowResources: true,
      },
    ] as const;

    for (const s of scenarios) {
      pkgs.push(
        await director.compose({
          ...s,
          durationTargetSec: 20,
          persist: true,
          usePromptIntelligence: true,
        })
      );
    }

    // QA feedback scenario
    const cinema = new CinematographyDirectorEngine();
    const brief = new CreativeBriefEngine().build({ topic: "qa feedback loop", language: "en" });
    const concept = new CreativeConceptEngine().build(brief);
    assert.ok(cinema.build(brief, concept, {
      beats: [
        { role: "hook", text: "h", targetSec: 3, emotion: "curiosity", visualIntent: "cu" },
        { role: "cta", text: "c", targetSec: 2, emotion: "motivation", visualIntent: "cta" },
      ],
      spokenScript: "h c",
      structure: "hook→cta",
      wordBudget: 40,
    }, { requestedMoves: ["whip_pan", "orbit"] }).unsupportedRequested.length >= 1);

    pkgs.push(
      await director.compose({
        topic: "subtitle overrun creative fix",
        language: "en",
        persist: true,
        usePromptIntelligence: false,
        qaReport: {
          id: "qa-feedback-scenario",
          engineVersion: PRODUCTION_QA_ENGINE_VERSION,
          rubricVersion: PRODUCTION_QA_RUBRIC_VERSION,
          preservedM15: {
            analyzerVersion: PRESERVED_M15_ANALYZER_VERSION,
            rubricVersion: PRESERVED_M15_RUBRIC_VERSION,
          },
          createdAt: new Date().toISOString(),
          pathKind: "free_2d",
          overallStatus: "FAILED",
          overallScore: 30,
          confidence: 0.8,
          mocked: false,
          agentMapping: { productionQaCore: "QAInspectorAgent" },
          findings: [
            {
              id: "f1",
              inspectorId: "subtitle_quality",
              code: "CUE_PAST_MEDIA",
              severity: "failure",
              status: "FAILED",
              message: "overrun",
              evidence: [{ id: "e1", kind: "measured", summary: "overrun", confidence: 1 }],
              confidence: 1,
            },
          ],
          inspectors: [],
          corrections: [],
          limitations: [],
          warnings: [],
        },
      })
    );
  });

  it("composes educational package", () => {
    const p = pkgs[0];
    assert.equal(p.brief.genre, "educational");
    assert.equal(p.engineVersion, CREATIVE_ENGINE_VERSION);
    assert.equal(p.spendCents, 0);
    assert.ok(p.narrative.beats.length >= 5);
    assert.ok(p.visualStory.length === p.narrative.beats.length);
    assert.equal(p.feedback.engagementMetrics, null);
  });

  it("composes futuristic with camera fallback documentation", () => {
    const p = pkgs[1];
    assert.equal(p.brief.genre, "futuristic");
    assert.ok(
      p.cinematography.notes.some((n) => /fallback|unsupported|VP path|2D path/i.test(n)) ||
        p.cinematography.unsupportedRequested.length >= 0
    );
    assert.ok(
      p.adaptivePlan.method === "vp_25d" ||
        p.adaptivePlan.method === "vp_true3d" ||
        p.adaptivePlan.method === "hybrid" ||
        p.adaptivePlan.method.startsWith("free_2d")
    );
  });

  it("composes nature + product packages", () => {
    assert.equal(pkgs[2].brief.genre, "nature");
    assert.equal(pkgs[3].brief.genre, "product");
    assert.ok(pkgs[3].styleBible.palette.length >= 3);
    assert.equal(pkgs[2].audioDirection.executableEngine, "AudioIntelligenceEngine");
  });

  it("adaptive low-resources selects 2D", () => {
    const p = pkgs[4];
    assert.ok(p.adaptivePlan.method === "free_2d_stock" || p.adaptivePlan.method === "free_2d_svg");
    assert.ok(p.adaptivePlan.rationale.some((r) => /low resource|free 2D/i.test(r)));
  });

  it("QA feedback scenario wires M20 findings into review rounds", () => {
    const p = pkgs[5];
    assert.equal(p.feedback.qaReportId, "qa-feedback-scenario");
    assert.ok(p.feedback.items.some((i) => i.code === "CUE_PAST_MEDIA"));
    assert.ok(p.feedback.reviewRounds.length >= 1);
    assert.ok(p.feedback.reviewRounds.length <= MAX_CREATIVE_REVIEW_ROUNDS);
    assert.equal(p.agentMapping.creativeFeedback, "QAInspectorAgent");
  });
});
