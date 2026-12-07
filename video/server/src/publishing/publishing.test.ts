import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { closeDb, getDb } from "../db/index.js";
import { Publisher } from "./publisher.js";

const PUBLISH_DB = path.resolve("C:/Project/video/server/data/publish_test.db");
const PUBLISH_DB2 = path.resolve("C:/Project/video/server/data/publisher_test2.db");

function withEnv(vars: Record<string, string | undefined>, fn: () => void | Promise<void>) {
  const previous: Record<string, string | undefined> = {};
  for (const key of Object.keys(vars)) {
    previous[key] = process.env[key];
    const value = vars[key];
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
  return Promise.resolve()
    .then(fn)
    .finally(() => {
      for (const key of Object.keys(vars)) {
        if (previous[key] === undefined) delete process.env[key];
        else process.env[key] = previous[key];
      }
    });
}

describe("Social Publishing Engine", () => {
  let publisher: Publisher;

  before(() => {
    process.env.DATABASE_PATH = PUBLISH_DB;
    process.env.ENCRYPTION_KEY = process.env.ENCRYPTION_KEY || "cd".repeat(32);
    closeDb();
    const db = getDb(PUBLISH_DB);
    db.prepare("INSERT OR IGNORE INTO users (id, email, name) VALUES (?, ?, ?)").run(
      "user-1",
      "demo@example.com",
      "Demo"
    );
    db.prepare(
      "INSERT OR IGNORE INTO video_jobs (id, user_id, topic, status, mode, language) VALUES (?, ?, ?, ?, ?, ?)"
    ).run("video-job-1", "user-1", "publish topic", "created", "faceless", "en");
    process.env.PUBLISH_PROVIDER = "mock";
    publisher = new Publisher();
  });

  after(() => {
    delete process.env.PUBLISH_PROVIDER;
    closeDb(PUBLISH_DB);
  });

  it("lists social accounts", async () => {
    const accounts = await publisher.listSocialAccounts();
    assert.ok(Array.isArray(accounts));
    assert.ok(accounts.length > 0);
  });

  it("connects an account", async () => {
    const account = await publisher.connectAccount("tiktok", "auth-code-123");
    assert.equal(account.platform, "tiktok");
    assert.equal(account.status, "connected");
    assert.equal(account.mode, "mock");
    assert.ok(account.id);
  });

  it("disconnects an account", async () => {
    const result = await publisher.disconnectAccount("mock-id");
    assert.equal(result, true);
  });

  it("creates publishing job", async () => {
    const job = await publisher.createPublishingJob("video-job-1", "youtube");
    assert.equal(job.platform, "youtube");
    assert.equal(job.status, "pending");
    assert.equal(job.progress, 0);
  });

  it("publishes video (explicit mock mode)", async () => {
    const job = await publisher.createPublishingJob("video-job-1", "instagram");
    const result = await publisher.publishVideo(job, {
      title: "Test Video",
      description: "Test description",
      hashtags: ["#test", "#reels"],
    });
    assert.equal(result.success, true);
    assert.equal(result.mode, "mock");
    assert.ok(result.platformPostId);
    assert.ok(result.url);
  });

  it("updates publishing job status", async () => {
    const job = await publisher.createPublishingJob("video-job-1", "tiktok");
    await publisher.updatePublishingJob(job.id, "processing", 50);
  });

  it("normalizePublishProgress rejects NaN/Infinity", async () => {
    const { normalizePublishProgress } = await import("./publisher.js");
    assert.equal(normalizePublishProgress(50), 50);
    assert.equal(normalizePublishProgress(Number.NaN), 0);
    assert.equal(normalizePublishProgress(Number.POSITIVE_INFINITY), 0);
    assert.equal(normalizePublishProgress(150), 100);
    assert.equal(normalizePublishProgress(-1), 0);
    const job = await publisher.createPublishingJob("video-job-1", "tiktok");
    await publisher.updatePublishingJob(job.id, "processing", Number.POSITIVE_INFINITY);
    const mem = (publisher as any).memoryJobs.get(job.id);
    assert.equal(mem.progress, 0);
  });

  it("dryRunPublish never claims social success", async () => {
    const dry = await publisher.dryRunPublish(
      "video-job-1",
      "tiktok",
      "dry_run — unit test"
    );
    assert.equal(dry.success, false);
    assert.equal(dry.dryRun, true);
    assert.ok(dry.jobId);
    assert.equal(dry.activation.length, 3);
  });
});

describe("Publisher - Additional", () => {
  before(() => {
    process.env.DATABASE_PATH = PUBLISH_DB2;
    closeDb();
    const db = getDb(PUBLISH_DB2);
    db.prepare("INSERT OR IGNORE INTO users (id, email, name) VALUES (?, ?, ?)").run(
      "user-1",
      "demo@example.com",
      "Demo"
    );
    db.prepare(
      "INSERT OR IGNORE INTO video_jobs (id, user_id, topic, status, mode, language) VALUES (?, ?, ?, ?, ?, ?)"
    ).run("video-1", "user-1", "multi platform", "created", "faceless", "en");
    process.env.PUBLISH_PROVIDER = "mock";
  });

  after(() => {
    delete process.env.PUBLISH_PROVIDER;
    closeDb(PUBLISH_DB2);
  });

  it("handles multiple platforms", async () => {
    const publisher = new Publisher();
    const platforms = ["tiktok", "instagram", "youtube"] as const;

    for (const platform of platforms) {
      const job = await publisher.createPublishingJob("video-1", platform);
      assert.equal(job.platform, platform);

      const result = await publisher.publishVideo(job, {
        title: "Test",
        description: "Test",
        hashtags: ["#test"],
      });
      assert.equal(result.success, true);
      assert.equal(result.mode, "mock");
      assert.ok(result.platformPostId?.startsWith(`mock-${platform}-`));
    }
  });

  it("updates job status", async () => {
    const publisher = new Publisher();
    const job = await publisher.createPublishingJob("video-1", "tiktok");
    await publisher.updatePublishingJob(job.id, "processing", 50);
  });

  it("lists accounts", async () => {
    const publisher = new Publisher();
    const accounts = await publisher.listSocialAccounts();
    assert.ok(Array.isArray(accounts));
    assert.ok(accounts.length > 0);
    assert.ok(accounts.some((a) => a.platform === "tiktok"));
    assert.ok(accounts.some((a) => a.platform === "instagram"));
    assert.ok(accounts.some((a) => a.platform === "youtube"));
  });
});
