/**
 * VP-56: OAuth + PublisherAgent dry-run smoke on completed live-e2e job.
 * NEVER posts to TikTok / social platforms. Local only — no push.
 */
import fs from "node:fs";
import path from "node:path";
import { Publisher } from "../src/publishing/publisher.js";
import { PublisherAgent } from "../src/agents/publisher.js";
import { shouldDryRunPublish } from "../src/publishing/publishPolicy.js";
import type { AgentContext } from "../src/agents/types.js";
import { getDb } from "../src/db/index.js";

process.env.COST_MODE = process.env.COST_MODE || "free_only";
process.env.PIPELINE_AUTO_PUBLISH = "false";
process.env.PUBLISH_PROVIDER = process.env.PUBLISH_PROVIDER || "mock";
process.env.DATABASE_PATH =
  process.env.DATABASE_PATH || path.resolve("C:/Project/video/server/data/reel_factory.db");
process.env.JWT_SECRET = process.env.JWT_SECRET || "local-publisher-dryrun-jwt-secret-2026";
process.env.ENCRYPTION_KEY = process.env.ENCRYPTION_KEY || "ef".repeat(32);

const JOB_ID = process.argv[2] || "job-free-1796559300429";
const OUT_DIR = path.resolve("C:/Project/video/server/outputs/free");
const VIDEO = path.join(OUT_DIR, JOB_ID, "final.mp4");
const REPORT = path.join(OUT_DIR, "vp56-publisher-dry-run-smoke.json");

async function main() {
  const policy = shouldDryRunPublish({
    dryRun: true,
    costMode: process.env.COST_MODE,
    publishDryRunEnv: process.env.PUBLISH_DRY_RUN,
  });
  if (!policy.dryRun) {
    throw new Error("Refuse smoke: dry-run policy inactive — abort to avoid platform post");
  }

  const db = getDb(process.env.DATABASE_PATH!);
  const jobRow = db.prepare("SELECT id, status, topic FROM video_jobs WHERE id = ?").get(JOB_ID) as
    | { id: string; status: string; topic: string }
    | undefined;

  // Ensure parent video_jobs row exists for FK (may already be present from live E2E)
  if (!jobRow) {
    db.prepare("INSERT OR IGNORE INTO users (id, email, name) VALUES (?, ?, ?)").run(
      "user-1",
      "demo@example.com",
      "Demo"
    );
    db.prepare(
      "INSERT INTO video_jobs (id, user_id, topic, status, mode, language) VALUES (?, ?, ?, ?, ?, ?)"
    ).run(JOB_ID, "user-1", "VP-56 publisher dry-run", "completed", "faceless", "vi");
  }

  const publisher = new Publisher();

  // 1) OAuth authorize URL (mock — no TikTok network)
  const state = `tiktok:vp56-${Date.now()}`;
  const authUrl = publisher.getAuthorizationUrl(
    "tiktok",
    state,
    process.env.OAUTH_REDIRECT_URI || "http://127.0.0.1:3000/oauth/callback"
  );

  // 2) OAuth callback/connect smoke (mock)
  const cb = await publisher.handleOAuthCallback({
    code: `vp56-mock-${Date.now()}`,
    state,
  });

  // 3) Publisher class dry-run (records publishing_jobs, success=false)
  const dry = await publisher.dryRunPublish(
    JOB_ID,
    "tiktok",
    "VP-56 dry_run — no TikTok/social publish"
  );

  // 4) PublisherAgent dry-run on completed artifact
  const ctx: AgentContext = {
    jobId: JOB_ID,
    workflowId: `wf-vp56-${Date.now()}`,
    userId: "user-1",
    budgetCents: 0,
    spentCents: 0,
    logger: (level, msg, meta) => {
      console.log(JSON.stringify({ level, msg, ...meta }));
    },
  };
  const agent = new PublisherAgent();
  const agentOut = await agent.execute(
    {
      videoJobId: JOB_ID,
      platform: "tiktok",
      metadata: {
        title: "VP-56 Publisher dry-run",
        description: "Smoke only — never post",
        hashtags: ["#dryrun", "#vp56"],
      },
      videoUrl: fs.existsSync(VIDEO) ? `file://${VIDEO}` : `file://outputs/free/${JOB_ID}/final.mp4`,
      dryRun: true,
    },
    ctx
  );

  const report = {
    at: new Date().toISOString(),
    zone: "Asia/Saigon",
    jobId: JOB_ID,
    videoExists: fs.existsSync(VIDEO),
    videoPath: VIDEO,
    policy,
    oauth: {
      authorizeUrl: authUrl,
      callbackOk: cb.ok,
      callbackPlatform: cb.account?.platform,
      callbackStatus: cb.account?.status,
      activation: publisher.getActivationReport(),
    },
    publisherDryRun: {
      jobId: dry.jobId,
      success: dry.success,
      dryRun: dry.dryRun,
      error: dry.error,
    },
    agent: {
      success: agentOut.success,
      dryRun: agentOut.data?.dryRun,
      skipped: agentOut.data?.skipped,
      resultSuccess: agentOut.data?.result?.success,
      publishJobId: agentOut.data?.publishJobId,
      oauthPlatforms: agentOut.data?.oauth?.map((o) => o.platform),
      error: agentOut.data?.result?.error,
    },
    neverPosted: true,
    platformsTouched: [] as string[],
  };

  // Hard assertions — fail closed
  if (dry.success || agentOut.data?.result?.success) {
    throw new Error("FAIL: dry-run claimed social success");
  }
  if (!authUrl.startsWith("mock://") && process.env.PUBLISH_PROVIDER === "mock") {
    throw new Error(`FAIL: expected mock authorize URL, got ${authUrl}`);
  }
  if (!cb.ok) {
    throw new Error(`FAIL: OAuth callback smoke failed: ${cb.error}`);
  }

  fs.mkdirSync(OUT_DIR, { recursive: true });
  fs.writeFileSync(REPORT, JSON.stringify(report, null, 2), "utf8");
  console.log(JSON.stringify({ phase: "done", report: REPORT, neverPosted: true }, null, 2));
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
