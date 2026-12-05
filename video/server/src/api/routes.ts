import { randomUUID } from "node:crypto";
import { getDb } from "../db/index.js";
import { workflowEngine } from "../workflows/engine.js";
import { RenderJobManager } from "../rendering/renderJobManager.js";
import { Publisher } from "../publishing/publisher.js";
import { AnalyticsService } from "../analytics/analyticsService.js";
import { checkHealth } from "../security/healthCheck.js";
import { logger } from "../utils/logger.js";
import { withTransaction } from "../db/transaction.js";
import { validateCreateVideoJob, validateCreateRenderJob, validatePublishVideo } from "../utils/validation.js";
import { resolveJwtSecret, signJwt, isUsableJwtSecret } from "../security/jwt.js";
import type { SocialPlatform } from "../publishing/oauth/types.js";

export interface ApiRequest {
  method: string;
  path: string;
  body?: any;
  params?: Record<string, string>;
  query?: Record<string, string>;
}

export interface ApiResponse {
  status: (code: number) => ApiResponse;
  json: (data: any) => void;
}

const VALID_PLATFORMS = new Set(["tiktok", "instagram", "youtube"]);

export class ApiRouter {
  private db;
  private renderManager = new RenderJobManager();
  private publisher = new Publisher();
  private analytics = new AnalyticsService();

  constructor(dbPath?: string) {
    this.db = getDb(dbPath || process.env.DATABASE_PATH || "./data/reel_factory.db");
  }

  async handle(req: ApiRequest, res: ApiResponse): Promise<void> {
    const path = req.path;
    const method = req.method;

    try {
      // Health check
      if (path === "/health" && method === "GET") {
        const health = checkHealth();
        res.json(health);
        return;
      }

      // Mint local JWT (demo / dashboard bootstrap) — gated by DEMO_AUTH_ENABLED (default true)
      if (path === "/api/auth/token" && method === "POST") {
        const demoEnabled = (process.env.DEMO_AUTH_ENABLED || "true").toLowerCase() !== "false";
        if (!demoEnabled) {
          res.status(403).json({ error: "Demo token minting disabled (DEMO_AUTH_ENABLED=false)" });
          return;
        }
        if (!isUsableJwtSecret(process.env.JWT_SECRET)) {
          res.status(503).json({
            error: "Set usable JWT_SECRET before minting tokens",
          });
          return;
        }
        try {
          const secret = resolveJwtSecret();
          const body = (req.body || {}) as { userId?: string; email?: string; role?: string };
          const userId = body.userId || "user-1";
          const email = body.email || "demo@example.com";
          const role =
            body.role === "admin" || body.role === "viewer" || body.role === "owner"
              ? body.role
              : "owner";
          const token = signJwt({ sub: userId, email, role }, secret);
          res.status(201).json({
            token,
            tokenType: "Bearer",
            expiresIn: Number(process.env.JWT_EXPIRES_SEC || 86_400),
            user: { id: userId, email, role },
          });
        } catch (e) {
          res.status(500).json({ error: e instanceof Error ? e.message : String(e) });
        }
        return;
      }

      // Dashboard live stats (M6)
      if (path === "/api/stats" && method === "GET") {
        const total = (this.db.prepare("SELECT COUNT(*) AS c FROM video_jobs").get() as { c: number }).c;
        const inProgress = (
          this.db
            .prepare(
              "SELECT COUNT(*) AS c FROM video_jobs WHERE status IN ('created','queued','processing','running','in_progress')"
            )
            .get() as { c: number }
        ).c;
        const completed = (
          this.db
            .prepare("SELECT COUNT(*) AS c FROM video_jobs WHERE status IN ('completed','published','done')")
            .get() as { c: number }
        ).c;
        const failed = (
          this.db.prepare("SELECT COUNT(*) AS c FROM video_jobs WHERE status IN ('failed','error','cancelled')").get() as {
            c: number;
          }
        ).c;
        res.json({ totalVideos: total, inProgress, completed, failed });
        return;
      }

      // Video jobs - LIST
      if (path === "/api/jobs" && method === "GET") {
        const stmt = this.db.prepare("SELECT * FROM video_jobs ORDER BY created_at DESC");
        res.json(stmt.all());
        return;
      }

      // Video jobs - CREATE
      if (path === "/api/jobs" && method === "POST") {
        try {
          const input = validateCreateVideoJob(req.body || {});
          const jobId = `job-${Date.now()}`;
          const userId = input.userId || "user-1";

          withTransaction((db) => {
            db.prepare("INSERT OR IGNORE INTO users (id, email, name) VALUES (?, ?, ?)").run(
              userId,
              `demo-${userId}@example.com`,
              `Demo User ${userId}`
            );

            db.prepare(
              "INSERT INTO video_jobs (id, user_id, topic, status, mode, language) VALUES (?, ?, ?, ?, ?, ?)"
            ).run(jobId, userId, input.topic, "created", input.mode || "faceless", input.language || "en");
          });
          logger.info("Video job created", { jobId, topic: input.topic, userId });
          res.status(201).json({ jobId, status: "created" });
        } catch (e) {
          res.status(400).json({ error: e instanceof Error ? e.message : String(e) });
        }
        return;
      }

      // Video job - GET by ID
      if (path.startsWith("/api/jobs/") && method === "GET") {
        const id = path.split("/").pop();
        if (id) {
          const stmt = this.db.prepare("SELECT * FROM video_jobs WHERE id = ?");
          const job = stmt.get(id);
          if (job) {
            res.json(job);
            return;
          }
        }
        res.status(404).json({ error: "Job not found" });
        return;
      }

      // Workflows
      if (path.startsWith("/api/workflows/") && method === "GET") {
        const id = path.split("/").pop();
        if (id) {
          const state = await workflowEngine.getWorkflow(id);
          if (state) {
            res.json(state);
            return;
          }
        }
        res.status(404).json({ error: "Workflow not found" });
        return;
      }

      // Render jobs - LIST
      if (path === "/api/render-jobs" && method === "GET") {
        const stmt = this.db.prepare("SELECT * FROM render_jobs ORDER BY created_at DESC");
        res.json(stmt.all());
        return;
      }

      // Render jobs - CREATE
      if (path === "/api/render-jobs" && method === "POST") {
        try {
          const input = validateCreateRenderJob(req.body || {});
          const jobId = await this.renderManager.createJob(input.videoJobId, {
            width: input.width ?? 1080,
            height: input.height ?? 1920,
            fps: input.fps ?? 30,
            scenes: input.scenes,
            audio: input.audio || {},
            subtitles: input.subtitles || [],
            outputPath: input.outputPath,
          });
          logger.info("Render job created", { jobId, videoJobId: input.videoJobId });
          res.status(201).json({ jobId, status: "queued" });
        } catch (e) {
          res.status(400).json({ error: e instanceof Error ? e.message : String(e) });
        }
        return;
      }

      // Social accounts
      if (path === "/api/social-accounts" && method === "GET") {
        const accounts = await this.publisher.listSocialAccounts();
        res.json(accounts);
        return;
      }

      // OAuth authorize URL (H5)
      if (path === "/api/oauth/authorize" && method === "GET") {
        const platform = (req.query?.platform || "") as SocialPlatform;
        if (!VALID_PLATFORMS.has(platform)) {
          res.status(400).json({ error: "platform must be tiktok|instagram|youtube" });
          return;
        }
        const redirectUri =
          req.query?.redirectUri ||
          process.env.OAUTH_REDIRECT_URI ||
          "http://127.0.0.1:3000/oauth/callback";
        const state = `${platform}:${randomUUID()}`;
        try {
          const url = this.publisher.getAuthorizationUrl(platform, state, redirectUri);
          res.json({ platform, state, authorizationUrl: url, redirectUri });
        } catch (e) {
          // Missing client credentials → activationRequired (not a 500)
          const report = this.publisher.getActivationReport().find((r) => r.platform === platform);
          res.status(409).json({
            platform,
            state,
            redirectUri,
            activationRequired: true,
            activationHints: report?.activationHints || [],
            error: e instanceof Error ? e.message : String(e),
          });
        }
        return;
      }

      // OAuth connect with authorization code (H5)
      if (path === "/api/oauth/connect" && method === "POST") {
        try {
          const body = (req.body || {}) as {
            platform?: string;
            code?: string;
            redirectUri?: string;
            userId?: string;
          };
          if (!body.platform || !VALID_PLATFORMS.has(body.platform) || !body.code) {
            res.status(400).json({ error: "platform and code are required" });
            return;
          }
          const account = await this.publisher.connectAccount(
            body.platform as SocialPlatform,
            body.code,
            body.redirectUri,
            body.userId || "user-1"
          );
          res.status(201).json(account);
        } catch (e) {
          res.status(400).json({ error: e instanceof Error ? e.message : String(e) });
        }
        return;
      }

      // OAuth HTTP callback (H4/H5) — also available without /api prefix in index
      if ((path === "/oauth/callback" || path === "/api/oauth/callback") && method === "GET") {
        const result = await this.publisher.handleOAuthCallback({
          code: req.query?.code,
          state: req.query?.state,
          error: req.query?.error,
          platform: req.query?.platform,
        });
        if (!result.ok) {
          res.status(400).json(result);
          return;
        }
        res.json(result);
        return;
      }

      // QA runs - LIST
      if (path === "/api/qa-runs" && method === "GET") {
        const stmt = this.db.prepare("SELECT * FROM qa_runs ORDER BY created_at DESC");
        res.json(stmt.all());
        return;
      }

      // Publishing jobs - LIST
      if (path === "/api/publishing-jobs" && method === "GET") {
        const stmt = this.db.prepare("SELECT * FROM publishing_jobs ORDER BY created_at DESC");
        res.json(stmt.all());
        return;
      }

      // Publish video
      if (path === "/api/publish" && method === "POST") {
        try {
          const input = validatePublishVideo(req.body || {});
          const job = await this.publisher.createPublishingJob(input.videoJobId, input.platform);
          const result = await this.publisher.publishVideo(job, {
            title: input.title,
            description: input.description || "",
            hashtags: input.hashtags || [],
          });
          logger.info("Publish completed", {
            jobId: job.id,
            platform: input.platform,
            success: result.success,
          });
          res.json({ jobId: job.id, ...result });
        } catch (e) {
          res.status(400).json({ error: e instanceof Error ? e.message : String(e) });
        }
        return;
      }

      // Analytics snapshots
      if (path === "/api/analytics/snapshots" && method === "GET") {
        const stmt = this.db.prepare("SELECT * FROM analytics_snapshots ORDER BY captured_at DESC");
        res.json(stmt.all());
        return;
      }

      // Analytics recommendations
      if (path === "/api/analytics/recommendations" && method === "GET") {
        const videoJobId = req.query?.videoJobId || "";
        const recs = await this.analytics.generateGrowthRecommendations(videoJobId);
        res.json({ recommendations: recs });
        return;
      }

      // Settings - providers
      if (path === "/api/settings/providers" && method === "GET") {
        const stmt = this.db.prepare("SELECT * FROM ai_providers ORDER BY created_at DESC");
        res.json(stmt.all());
        return;
      }

      // Settings - budgets
      if (path === "/api/settings/budgets" && method === "GET") {
        const stmt = this.db.prepare("SELECT * FROM budget_policies ORDER BY created_at DESC");
        res.json(stmt.all());
        return;
      }

      // 404
      res.status(404).json({ error: "Not found" });
    } catch (e) {
      logger.error("API error", {
        error: e instanceof Error ? e.message : String(e),
        path: req.path,
        method: req.method,
      });
      res.status(500).json({ error: e instanceof Error ? e.message : String(e) });
    }
  }
}

export const apiRouter = new ApiRouter();
