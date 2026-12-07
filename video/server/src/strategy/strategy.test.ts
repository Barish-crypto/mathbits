/**
 * M22 Content & Trend Strategy — unit + integration + scenario coverage.
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { expectedAgentCount } from "../agents/agentRegistry.js";
import {
  assertStrategyNoThirteenthAgent,
  CONTENT_STRATEGY_AGENT_MAP,
} from "./agentMapping.js";
import { ContentIntelligenceCore } from "./contentIntelligenceCore.js";
import { TrendDiscoveryEngine } from "./trendDiscoveryEngine.js";
import { AudienceIntelligenceEngine } from "./audienceIntelligenceEngine.js";
import { CompetitorIntelligenceEngine } from "./competitorIntelligenceEngine.js";
import { TrendScoringEngine } from "./trendScoringEngine.js";
import { ContentMemoryEngine } from "./contentMemoryEngine.js";
import { StrategyFeedbackEngine } from "./strategyFeedbackEngine.js";
import {
  STRATEGY_ENGINE_VERSION,
  type ResearchDepth,
  type StrategyPackage,
} from "./types.js";
import { CreativeBriefEngine } from "../creative/creativeBriefEngine.js";
import { IntelligentCreativeDirector } from "../creative/intelligentCreativeDirector.js";
import type { ProductionQaReport } from "../productionQa/types.js";
import {
  PRODUCTION_QA_ENGINE_VERSION,
  PRODUCTION_QA_RUBRIC_VERSION,
  PRESERVED_M15_ANALYZER_VERSION,
  PRESERVED_M15_RUBRIC_VERSION,
} from "../productionQa/types.js";

const EVIDENCE = new Set([
  "VERIFIED",
  "PARTIALLY_VERIFIED",
  "ESTIMATED",
  "HYPOTHESIS",
  "INSUFFICIENT_EVIDENCE",
  "UNAVAILABLE",
]);

function assertHonestPackage(pkg: StrategyPackage): void {
  assert.equal(pkg.spendCents, 0);
  assert.equal(pkg.feedback.engagementMetrics, null);
  for (const t of pkg.trends) {
    assert.equal(t.engagementMetrics, null);
    assert.ok(EVIDENCE.has(t.status), `trend status ${t.status}`);
  }
  for (const s of pkg.scoredTrends) {
    assert.equal(s.predictedViews, null);
    assert.equal(s.predictedEngagement, null);
  }
  assert.ok(EVIDENCE.has(pkg.audience.status));
  assert.ok(EVIDENCE.has(pkg.strategy.status));
  assert.ok(pkg.creativeBriefFeed.audience);
  assert.ok(pkg.creativeBriefFeed.goal);
}

describe("M22 strategy agent mapping", () => {
  it("keeps exactly 12 agents and valid map", () => {
    assert.equal(expectedAgentCount(), 12);
    assertStrategyNoThirteenthAgent();
    assert.equal(CONTENT_STRATEGY_AGENT_MAP.orchestrate, "ManagerAgent");
    assert.equal(CONTENT_STRATEGY_AGENT_MAP.trendDiscovery, "TrendHunterAgent");
    assert.equal(CONTENT_STRATEGY_AGENT_MAP.feedback, "QAInspectorAgent");
  });
});

describe("M22 research depth QUICK/STANDARD/DEEP", () => {
  it("scales trend and competitor outputs by depth", async () => {
    const disc = new TrendDiscoveryEngine();
    const quick = await disc.discover({
      topic: "TypeScript tips",
      language: "en",
      depth: "QUICK",
      allowFreeLlm: false,
    });
    const deep = await disc.discover({
      topic: "TypeScript tips",
      language: "en",
      depth: "DEEP",
      allowFreeLlm: false,
    });
    assert.ok(quick.length <= deep.length);
    assert.ok(quick.length <= 3);

    const comp = new CompetitorIntelligenceEngine();
    const qGaps = comp.analyze({ topic: "TypeScript tips", depth: "QUICK" });
    assert.equal(qGaps[0]?.status, "UNAVAILABLE");
    const dGaps = comp.analyze({ topic: "TypeScript tips", depth: "DEEP", trends: deep });
    assert.ok(dGaps.some((g) => g.status === "HYPOTHESIS" || g.status === "INSUFFICIENT_EVIDENCE"));
  });
});

describe("M22 scoring honesty", () => {
  it("never predicts views or engagement", async () => {
    const trends = await new TrendDiscoveryEngine().discover({
      topic: "sleep science",
      language: "en",
      depth: "STANDARD",
      allowFreeLlm: false,
    });
    const scored = new TrendScoringEngine().score({
      trends,
      seedTopic: "sleep science",
      memoryHits: [],
    });
    assert.ok(scored.length >= 1);
    for (const s of scored) {
      assert.equal(s.predictedViews, null);
      assert.equal(s.predictedEngagement, null);
    }
  });
});

describe("M22 audience + memory", () => {
  it("profiles audience from local heuristics", () => {
    const aud = new AudienceIntelligenceEngine().profile({
      topic: "how to learn TypeScript faster",
      language: "en",
      depth: "STANDARD",
    });
    assert.ok(aud.audience.length > 0);
    assert.ok(EVIDENCE.has(aud.status));
    assert.ok(aud.sources.includes("topic_intelligence_heuristics"));
  });

  it("memory returns INSUFFICIENT_EVIDENCE when empty", () => {
    const mem = new ContentMemoryEngine().recall({ topic: "unique-xyz-topic-m22", packages: [] });
    assert.equal(mem.status, "INSUFFICIENT_EVIDENCE");
    assert.equal(mem.priorCount, 0);
  });
});

describe("M22 StrategyFeedbackEngine", () => {
  it("never invents engagement and labels absent QA", () => {
    const fb = new StrategyFeedbackEngine().fromSignals({});
    assert.equal(fb.engagementMetrics, null);
    assert.ok(fb.items.some((i) => i.status === "UNAVAILABLE"));
  });

  it("consumes M20 findings when supplied", () => {
    const report: ProductionQaReport = {
      id: "qa-m22-test",
      engineVersion: PRODUCTION_QA_ENGINE_VERSION,
      rubricVersion: PRODUCTION_QA_RUBRIC_VERSION,
      preservedM15: {
        analyzerVersion: PRESERVED_M15_ANALYZER_VERSION,
        rubricVersion: PRESERVED_M15_RUBRIC_VERSION,
      },
      createdAt: new Date().toISOString(),
      pathKind: "free_2d",
      overallStatus: "PASSED_WITH_WARNINGS",
      overallScore: 70,
      confidence: 0.8,
      inspectors: [],
      findings: [
        {
          id: "f1",
          inspectorId: "narrative_quality",
          code: "weak_cta",
          severity: "warning",
          status: "PASSED_WITH_WARNINGS",
          message: "CTA vague",
          evidence: [
            {
              id: "e1",
              kind: "heuristic",
              summary: "heuristic",
              confidence: 0.5,
            },
          ],
          confidence: 0.5,
        },
      ],
      corrections: [],
      limitations: [],
      warnings: [],
      mocked: true,
      agentMapping: {},
    };
    const fb = new StrategyFeedbackEngine().fromSignals({ qaReport: report });
    assert.equal(fb.engagementMetrics, null);
    assert.equal(fb.overallFromQa, "PASSED_WITH_WARNINGS");
    assert.ok(fb.items.some((i) => i.code === "weak_cta"));
  });
});

describe("M22 ContentIntelligenceCore scenarios", () => {
  const core = new ContentIntelligenceCore();
  const depths: ResearchDepth[] = ["QUICK", "STANDARD", "DEEP"];

  for (const depth of depths) {
    it(`analyzes at depth ${depth}`, async () => {
      const pkg = await core.analyze({
        topic: "study habits that actually stick",
        language: "en",
        depth,
        allowFreeLlm: false,
        usePromptIntelligence: false,
        persist: false,
      });
      assert.equal(pkg.engineVersion, STRATEGY_ENGINE_VERSION);
      assert.equal(pkg.depth, depth);
      assert.ok(pkg.ideas.length >= 1);
      assertHonestPackage(pkg);
    });
  }

  it("educational / futuristic / nature / product seeds", async () => {
    const seeds = [
      "how to remember what you read",
      "everyday AI agents in 2027",
      "forest canopy after rain",
      "minimal desk lamp unboxing",
    ];
    for (const topic of seeds) {
      const pkg = await core.analyze({
        topic,
        language: "en",
        depth: "STANDARD",
        allowFreeLlm: false,
        usePromptIntelligence: false,
        persist: false,
      });
      assertHonestPackage(pkg);
      assert.ok(pkg.creativeBriefFeed.genreHint);
    }
  });

  it("feeds M21 CreativeBriefEngine and director", async () => {
    const pkg = await core.analyze({
      topic: "practical TypeScript tips",
      language: "en",
      depth: "STANDARD",
      allowFreeLlm: false,
      usePromptIntelligence: false,
      persist: false,
    });
    const feed = core.toCreativeDirectorInput(pkg);
    const brief = new CreativeBriefEngine().build(feed);
    assert.equal(brief.audience, feed.audience);
    assert.equal(brief.goal, feed.goal);
    assert.equal(brief.tone, feed.tone);

    const creative = await new IntelligentCreativeDirector().compose({
      ...feed,
      durationTargetSec: 20,
      usePromptIntelligence: false,
      persist: false,
    });
    assert.equal(creative.feedback.engagementMetrics, null);
    assert.ok(creative.brief.topic);
  });

  it("reuses hunter trends with labeled provenance", async () => {
    const pkg = await core.analyze({
      topic: "WASM performance",
      language: "en",
      depth: "STANDARD",
      allowFreeLlm: false,
      usePromptIntelligence: false,
      persist: false,
      hunterTrends: [
        {
          topic: "3 WASM cold-start myths",
          source: "local_angle_bank",
          confidence: 0.8,
          metadata: { hookStyle: "myth", whyNow: "test" },
        },
      ],
    });
    assert.ok(pkg.trends.some((t) => /WASM cold-start/i.test(t.angle)));
    assert.ok(pkg.trends.every((t) => t.engagementMetrics === null));
  });
});
