/**
 * OAuth HTTP + Publisher dry-run smoke — never posts to TikTok/platforms.
 */
import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { closeDb, getDb } from "../../db/index.js";
import { ApiRouter, type ApiRequest, type ApiResponse } from "../../api/routes.js";
import { PublisherAgent } from "../../agents/publisher.js";
import type { AgentContext } from "../../agents/types.js";

const TEST_DB = path.resolve("C:/Project/video/server/data/oauth_publisher_dryrun_test.db");

function mockResponse() {
  let statusCode = 200;
  let payload: unknown;
  const res: ApiResponse = {
    status(code: number) {
      statusCode = code;
      return res;
    },
    json(data: unknown) {
      payload = data;
    },
    sendFile() {
      /* unused */
    },
  };
  return {
    res,
    get statusCode() {
      return statusCode;
    },
    get payload() {
      return payload;
    },
  };
}

async function call(router: ApiRouter, req: ApiRequest) {
  const out = mockResponse();
  await router.handle(req, out.res);
  return out;
}

const ctx: AgentContext = {
  jobId: "job-oauth-dry",
  workflowId: "wf-oauth-dry",
  userId: "user-1",
  budgetCents: 0,
  spentCents: 0,
  logger: () => undefined,
};

describe("OAuth + Publisher dry-run smoke (no platform post)", () => {
  let router: ApiRouter;
  let prev: Record<string, string | undefined> = {};

  before(() => {
    prev = {
      DATABASE_PATH: process.env.DATABASE_PATH,
      PUBLISH_PROVIDER: process.env.PUBLISH_PROVIDER,
      COST_MODE: process.env.COST_MODE,
      ENCRYPTION_KEY: process.env.ENCRYPTION_KEY,
      JWT_SECRET: process.env.JWT_SECRET,
      PUBLISH_DRY_RUN: process.env.PUBLISH_DRY_RUN,
    };
    process.env.DATABASE_PATH = TEST_DB;
    process.env.PUBLISH_PROVIDER = "mock";
    process.env.COST_MODE = "free_only";
    process.env.ENCRYPTION_KEY = "ab".repeat(32);
    process.env.JWT_SECRET = "oauth-dryrun-jwt-secret-32chars!!";
    delete process.env.PUBLISH_DRY_RUN;
    closeDb();
    if (fs.existsSync(TEST_DB)) fs.unlinkSync(TEST_DB);
    const db = getDb(TEST_DB);
    db.prepare("INSERT OR IGNORE INTO users (id, email, name) VALUES (?, ?, ?)").run(
      "user-1",
      "oauth-dry@example.com",
      "OAuth Dry"
    );
    db.prepare(
      "INSERT OR IGNORE INTO video_jobs (id, user_id, topic, status, mode, language) VALUES (?, ?, ?, ?, ?, ?)"
    ).run("job-oauth-dry", "user-1", "oauth dry topic", "completed", "faceless", "vi");
    router = new ApiRouter(TEST_DB);
  });

  after(() => {
    closeDb(TEST_DB);
    for (const [k, v] of Object.entries(prev)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
    if (fs.existsSync(TEST_DB)) fs.unlinkSync(TEST_DB);
  });

  it("GET /api/oauth/authorize returns mock URL (no TikTok network)", async () => {
    const out = await call(router, {
      method: "GET",
      path: "/api/oauth/authorize",
      query: { platform: "tiktok" },
      user: { id: "user-1", email: "oauth-dry@example.com", role: "owner" },
    });
    assert.equal(out.statusCode, 200);
    const body = out.payload as {
      platform: string;
      authorizationUrl: string;
      state: string;
    };
    assert.equal(body.platform, "tiktok");
    assert.match(body.authorizationUrl, /^mock:\/\/oauth\/tiktok/);
    assert.match(body.state, /^tiktok:/);
  });

  it("POST /api/oauth/connect mock connects without platform API", async () => {
    const out = await call(router, {
      method: "POST",
      path: "/api/oauth/connect",
      user: { id: "user-1", email: "oauth-dry@example.com", role: "owner" },
      body: { platform: "tiktok", code: "mock-auth-code" },
    });
    assert.equal(out.statusCode, 201);
    const body = out.payload as { status: string; mode?: string; platform: string };
    assert.equal(body.platform, "tiktok");
    assert.equal(body.status, "connected");
    assert.equal(body.mode, "mock");
  });

  it("GET /api/oauth/callback mock exchanges code (no TikTok post)", async () => {
    const out = await call(router, {
      method: "GET",
      path: "/api/oauth/callback",
      query: { code: "cb-code", state: "youtube:nonce-1" },
    });
    assert.equal(out.statusCode, 200);
    const body = out.payload as { ok: boolean; account?: { platform: string; status: string } };
    assert.equal(body.ok, true);
    assert.equal(body.account?.platform, "youtube");
    assert.equal(body.account?.status, "connected");
  });

  it("POST /api/publish under free_only is dry-run (success=false)", async () => {
    const out = await call(router, {
      method: "POST",
      path: "/api/publish",
      user: { id: "user-1", email: "oauth-dry@example.com", role: "owner" },
      body: {
        videoJobId: "job-oauth-dry",
        platform: "tiktok",
        title: "VP-56 dry-run",
        description: "must not post",
        hashtags: ["dryrun"],
        dryRun: true,
      },
    });
    assert.equal(out.statusCode, 200);
    const body = out.payload as {
      success: boolean;
      dryRun?: boolean;
      error?: string;
      jobId?: string;
    };
    assert.equal(body.success, false);
    assert.equal(body.dryRun, true);
    assert.ok(body.jobId);
    assert.match(body.error || "", /dry|free_only|TikTok/i);
  });

  it("PublisherAgent dry-run records publishing_jobs without social success", async () => {
    const agent = new PublisherAgent();
    const result = await agent.execute(
      {
        videoJobId: "job-oauth-dry",
        platform: "tiktok",
        metadata: {
          title: "VP-56 agent dry-run",
          description: "no post",
          hashtags: ["#dry"],
        },
        videoUrl: "file://outputs/free/job-oauth-dry/final.mp4",
        dryRun: true,
      },
      ctx
    );
    assert.equal(result.success, true);
    assert.equal(result.data?.dryRun, true);
    assert.equal(result.data?.result?.success, false);
    assert.ok(result.data?.publishJobId);
    assert.equal(result.data?.oauth?.length, 3);

    const row = getDb(TEST_DB)
      .prepare("SELECT status, error FROM publishing_jobs WHERE id = ?")
      .get(result.data!.publishJobId!) as { status: string; error: string };
    assert.equal(row.status, "failed");
    assert.match(row.error, /dry_run/i);
  });
});
