/**
 * M29 Business Intelligence — honesty + 9-agent + labeled fixtures E2E.
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { expectedAgentCount } from "../agents/agentRegistry.js";
import { PIPELINE_STAGES } from "../workflows/engine.js";
import { CHECKPOINT_STAGES } from "../ops/jobCheckpoints.js";
import os from "node:os";
import {
  BI_AGENT_MAP,
  assertBiNoThirteenthAgent,
  businessIntelligenceCore,
  businessIntelligenceDataLayer,
  videoPerformanceAnalyzer,
  revenueIntelligenceEngine,
  REVENUE_NOT_CONNECTED_MESSAGE,
  BI_DATA_ROOT,
} from "./index.js";

const HERE = path.dirname(fileURLToPath(import.meta.url));

describe("M29 agents invariant", () => {
  it("maps onto exactly 9 agents and rejects a 10th BI BaseAgent", () => {
    assert.equal(expectedAgentCount(), 9);
    assertBiNoThirteenthAgent();
    assert.equal(BI_AGENT_MAP.videoPerformance, "GrowthOptimizerAgent");
    assert.equal(BI_AGENT_MAP.revenue, "GrowthOptimizerAgent");
    assert.equal(Object.keys(BI_AGENT_MAP).length, 12);
  });

  it("does not extend PIPELINE_STAGES / CHECKPOINT_STAGES", () => {
    assert.ok(!PIPELINE_STAGES.includes("business_intelligence" as never));
    assert.ok(!(CHECKPOINT_STAGES as readonly string[]).includes("business_intelligence"));
  });
});

describe("M29 honesty", () => {
  it("revenue engine is NOT CONNECTED with nulls (Missing ≠ zero)", () => {
    const rev = revenueIntelligenceEngine.snapshot();
    assert.equal(rev.connected, false);
    assert.equal(rev.message, REVENUE_NOT_CONNECTED_MESSAGE);
    assert.equal(rev.revenueUsd.value, null);
    assert.equal(rev.revenueUsd.provenance, "UNAVAILABLE");
    assert.equal(rev.forecastNext30dUsd.value, null);
    assert.equal(rev.fabricatedForecast, false);
    assert.equal(rev.spendCents, 0);
  });

  it("video performance without job is UNAVAILABLE nulls not zeros", () => {
    const rep = videoPerformanceAnalyzer.analyzeJob();
    assert.equal(rep.connection, "NOT_CONNECTED");
    assert.equal(rep.engagement.views.value, null);
    assert.equal(rep.engagement.views.provenance, "UNAVAILABLE");
    assert.equal(rep.fabricatedMetrics, false);
  });

  it("labeled fixture keeps provenance and fixture flag", () => {
    const fix = videoPerformanceAnalyzer.fromLabeledFixture({
      videoJobId: "fixture-job",
      views: 120,
      likes: 4,
      comments: null,
      shares: 1,
      provenance: "USER_PROVIDED",
      note: "test fixture only",
    });
    assert.equal(fix.fixture, true);
    assert.equal(fix.engagement.views.provenance, "USER_PROVIDED");
    assert.equal(fix.engagement.views.value, 120);
    assert.equal(fix.engagement.comments.value, null);
    assert.ok(
      fix.engagement.comments.provenance === "USER_PROVIDED" ||
        fix.engagement.comments.provenance === "UNAVAILABLE"
    );

    const diskFix = JSON.parse(
      fs.readFileSync(path.join(HERE, "fixtures", "labeled-engagement.fixture.json"), "utf8")
    ) as {
      fixture: boolean;
      revenueConnected: boolean;
      scrapedRemote: boolean;
      engagement: { views: { value: number; provenance: string } };
      revenueUsd: { value: null; provenance: string };
    };
    assert.equal(diskFix.fixture, true);
    assert.equal(diskFix.revenueConnected, false);
    assert.equal(diskFix.scrapedRemote, false);
    assert.equal(diskFix.engagement.views.provenance, "USER_PROVIDED");
    assert.equal(diskFix.revenueUsd.value, null);
  });
});

describe("M29 core workspace", () => {
  it("status exposes features and provenance labels", () => {
    const st = businessIntelligenceCore.status();
    assert.equal(st.milestone, "M29");
    assert.equal(st.agentCount, expectedAgentCount());
    assert.equal(st.autoAds, false);
    assert.equal(st.autoPublish, false);
    assert.equal(st.revenueMessage, REVENUE_NOT_CONNECTED_MESSAGE);
    assert.equal(st.features.businessIntelligenceDataLayer, true);
    assert.ok(st.provenanceLabels.includes("MEASURED"));
    assert.ok(st.provenanceLabels.includes("UNAVAILABLE"));
  });

  it("workspace never fabricates revenue or predicted views", () => {
    const ws = businessIntelligenceCore.buildWorkspace();
    assert.equal(ws.fabricatedMetrics, false);
    assert.equal(ws.revenue.connected, false);
    assert.equal(ws.revenue.message, REVENUE_NOT_CONNECTED_MESSAGE);
    assert.equal(ws.strategy.predictedViews, null);
    assert.equal(ws.strategy.predictedEngagement, null);
    assert.equal(ws.autoAds, false);
    assert.equal(ws.autoPublish, false);
    assert.equal(ws.freeProduceEntry, "/create");
    assert.ok(ws.advisor.items.every((i) => i.kind === "RECOMMEND" && i.autoAds === false && i.autoPublish === false));
  });

});

describe("M29 E2E labeled fixtures + persist + M25 loop", () => {
  it("analyzeAndPersist writes package under data/business_intelligence", async () => {
    const fix = videoPerformanceAnalyzer.fromLabeledFixture({
      views: 10,
      likes: 1,
      comments: 0,
      shares: 0,
      provenance: "MEASURED",
      note: "E2E labeled fixture — not live scrape",
    });
    assert.equal(fix.fixture, true);

    const pkg = await businessIntelligenceCore.analyzeAndPersist({
      topic: "m29 e2e bi",
      runM25Feedback: true,
      fixture: true,
    });
    assert.ok(pkg.id.startsWith("bi-"));
    assert.equal(pkg.fabricatedMetrics, false);
    assert.equal(pkg.spendCents, 0);
    assert.equal(pkg.fixture, true);
    assert.equal(pkg.workspace.revenue.message, REVENUE_NOT_CONNECTED_MESSAGE);
    assert.ok(pkg.m25Feedback);
    assert.equal(pkg.m25Feedback.modelWeightTraining, false);
    assert.equal(pkg.m25Feedback.spendCents, 0);

    const disk = path.join(BI_DATA_ROOT, "packages", `${pkg.id}.json`);
    assert.ok(fs.existsSync(disk), `expected ${disk}`);
    const loaded = businessIntelligenceCore.getPackage(pkg.id);
    assert.ok(loaded);
    assert.equal(loaded!.workspace.revenue.revenueUsd.value, null);
    assert.equal(loaded!.workspace.revenue.revenueUsd.provenance, "UNAVAILABLE");
  });
});

describe("M29 secret refusal", () => {
  it("analyzeAndPersist rejects api_key payloads", async () => {
    await assert.rejects(
      () =>
        businessIntelligenceCore.analyzeAndPersist({
          topic: "leak api_key=sk-test-should-fail",
        }),
      /secret/i
    );
  });
});

describe("M31 additive M8.11 telemetry bridge in M29", () => {
  it("reads real persisted M8.11 jobs as MEASURED and keeps TikTok engagement NOT_CONNECTED (null)", () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "m29-m811-stats-"));
    const jobsFile = path.join(tmpDir, "m811_jobs.json");
    try {
      fs.writeFileSync(
        jobsFile,
        JSON.stringify([
          { state: "COMPLETED", topicSelection: { selectedTopic: "Bitcoin Proof of Work" }, quality: { overallScore: 95 } },
          { state: "COMPLETED", topicSelection: { selectedTopic: "A* Pathfinding" }, quality: { overallScore: 91 } },
          { state: "FAILED", topicSelection: { selectedTopic: "Broken Job" }, quality: null },
        ]),
        "utf8"
      );

      const stats = businessIntelligenceDataLayer.m811AutonomousStats(jobsFile);
      assert.equal(stats.totalJobs.value, 3);
      assert.equal(stats.totalJobs.provenance, "MEASURED");
      assert.equal(stats.completedJobs.value, 2);
      assert.equal(stats.failedJobs.value, 1);
      assert.equal(stats.avgQualityScore.value, 93);
      assert.equal(stats.avgQualityScore.provenance, "MEASURED");
      assert.deepEqual(stats.topicsProduced.value, ["Bitcoin Proof of Work", "A* Pathfinding"]);
      assert.equal(stats.tiktokPlatformAnalytics.value, null);
      assert.equal(stats.tiktokPlatformAnalytics.provenance, "UNAVAILABLE");
      assert.equal(stats.tiktokPlatformAnalytics.connectionStatus, "NOT_CONNECTED");
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});
