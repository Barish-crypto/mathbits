import { describe, it, before } from "node:test";
import assert from "node:assert/strict";
import { getDb, closeDb } from "../db/index.js";
import { AnalyticsService } from "./analyticsService.js";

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

  it("captures metrics", async () => {
    const analytics = new AnalyticsService("/tmp/scratchpad/analytics_test.db");
    const snapshot = await analytics.captureMetrics("pp1", 1000, 100, 10, 5);
    assert.equal(snapshot.views, 1000);
    assert.equal(snapshot.likes, 100);
    assert.equal(snapshot.comments, 10);
    assert.equal(snapshot.shares, 5);
  });

  it("gets metrics for post", async () => {
    const analytics = new AnalyticsService("/tmp/scratchpad/analytics_test.db");
    const metrics = await analytics.getMetricsForPost("pp1");
    assert.ok(metrics.length >= 1);
    assert.equal(metrics[0].views, 1000);
  });

  it("generates recommendations", async () => {
    const analytics = new AnalyticsService("/tmp/scratchpad/analytics_test.db");
    const recs = await analytics.generateGrowthRecommendations("j1");
    assert.ok(Array.isArray(recs));
    assert.ok(recs.length > 0);
  });
});
