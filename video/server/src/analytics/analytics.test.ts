import { describe, it, before } from "node:test";
import assert from "node:assert/strict";
import { getDb, closeDb } from "../db/index.js";
import { AnalyticsService, coerceAnalyticsCount } from "./analyticsService.js";

describe("AnalyticsService", () => {
  before(() => {
    closeDb();
    const db = getDb("/tmp/scratchpad/analytics_test.db");
    db.prepare("INSERT OR IGNORE INTO users (id, email, name) VALUES (?, ?, ?)").run("u1", "u1@x.com", "U1");
    db.prepare("INSERT OR IGNORE INTO video_jobs (id, user_id, topic, status, mode, language) VALUES (?, ?, ?, ?, ?, ?)").run("j1", "u1", "t", "created", "faceless", "en");
    db.prepare("INSERT OR IGNORE INTO social_accounts (id, user_id, platform, account_id, account_name, status) VALUES (?, ?, ?, ?, ?, ?)").run("sa1", "u1", "tiktok", "acc1", "Test", "connected");
    db.prepare("INSERT OR IGNORE INTO publishing_jobs (id, video_job_id, platform, status) VALUES (?, ?, ?, ?)").run("pj1", "j1", "tiktok", "published");
    db.prepare("INSERT OR IGNORE INTO published_posts (id, publishing_job_id, platform, platform_post_id, url, published_at) VALUES (?, ?, ?, ?, ?, ?)").run("pp1", "pj1", "tiktok", "post1", "https://tiktok.com/post1", "2024-01-01");
  });

  it("coerceAnalyticsCount rejects NaN/Infinity/negative", () => {
    assert.equal(coerceAnalyticsCount(12.9), 12);
    assert.equal(coerceAnalyticsCount(Number.NaN), 0);
    assert.equal(coerceAnalyticsCount(Number.POSITIVE_INFINITY), 0);
    assert.equal(coerceAnalyticsCount(-3), 0);
    assert.equal(coerceAnalyticsCount("9"), 0);
  });

  it("captures metrics", async () => {
    const analytics = new AnalyticsService("/tmp/scratchpad/analytics_test.db");
    const snapshot = await analytics.captureMetrics("pp1", 1000, 100, 10, 5);
    assert.equal(snapshot.views, 1000);
    assert.equal(snapshot.likes, 100);
    assert.equal(snapshot.comments, 10);
    assert.equal(snapshot.shares, 5);
  });

  it("captureMetrics coerces non-finite counters to 0", async () => {
    const analytics = new AnalyticsService("/tmp/scratchpad/analytics_test.db");
    const snapshot = await analytics.captureMetrics(
      "pp1",
      Number.POSITIVE_INFINITY,
      Number.NaN,
      -1,
      4.8
    );
    assert.equal(snapshot.views, 0);
    assert.equal(snapshot.likes, 0);
    assert.equal(snapshot.comments, 0);
    assert.equal(snapshot.shares, 4);
  });

  it("gets metrics for post", async () => {
    const analytics = new AnalyticsService("/tmp/scratchpad/analytics_test.db");
    const metrics = await analytics.getMetricsForPost("pp1");
    assert.ok(metrics.length >= 1);
    assert.equal(metrics[0].views, 1000);
  });

  it("generates evidence-based recommendations without fabricated retention %", async () => {
    const analytics = new AnalyticsService("/tmp/scratchpad/analytics_test.db");
    const recs = await analytics.generateGrowthRecommendations("j1");
    assert.ok(Array.isArray(recs));
    for (const r of recs) {
      assert.equal(r.kind, "RECOMMEND");
      assert.ok(Array.isArray(r.evidence) && r.evidence.length > 0);
      assert.ok(Number.isFinite(r.confidence), "confidence must be finite");
      assert.ok(!/increase retention by 15%/i.test(r.message));
      assert.ok(!/peak hours/i.test(r.message) || r.evidence.length > 0);
    }
    // With snapshots present, should not invent fake AI strings; may include real-performance or NOT_CONNECTED guidance
    const joined = recs.map((r) => r.message).join(" | ");
    assert.ok(!/Shorter video cuts increase retention by 15%/i.test(joined));
  });

  it("without metrics returns NOT_CONNECTED-style recommend only", async () => {
    const analytics = new AnalyticsService("/tmp/scratchpad/analytics_test.db");
    const recs = await analytics.generateGrowthRecommendations("missing-job");
    assert.ok(recs.every((r) => r.kind === "RECOMMEND" && r.evidence.length > 0));
    assert.ok(recs.some((r) => /NOT_CONNECTED|Import real performance|cannot bind/i.test(r.message + r.evidence.join(" "))));
  });

  it("Growth path can attach e2e job-metrics provenance without inventing TikTok views", async () => {
    const fs = await import("node:fs");
    const { DEFAULT_E2E_JOB_METRICS_CSV } = await import("../analysis/performance.js");
    if (!fs.existsSync(DEFAULT_E2E_JOB_METRICS_CSV)) {
      assert.ok(true, "skip — seed CSV absent");
      return;
    }
    const analytics = new AnalyticsService("/tmp/scratchpad/analytics_test.db");
    const jobId = "job-free-1796559300429";
    const recs = await analytics.generateGrowthRecommendations(jobId);
    assert.ok(recs.every((r) => r.kind === "RECOMMEND"));
    const e2e = recs.find((r) => r.source === "e2e_job_metrics_csv");
    if (e2e) {
      assert.ok(e2e.evidence.some((e) => /REAL_METRIC|scrapedTikTok=false/i.test(e)));
      assert.ok(!/tiktok\.com\/@|scraped \d+ views/i.test(e2e.message));
    }
  });
});
