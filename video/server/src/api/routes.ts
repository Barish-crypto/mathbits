import { getDb } from "../db/index.js";
import { workflowEngine } from "../workflows/engine.js";
import { RenderJobManager } from "../rendering/renderJobManager.js";
import { Publisher } from "../publishing/publisher.js";
import { AnalyticsService } from "../analytics/analyticsService.js";
import { checkHealth } from "../security/healthCheck.js";
import { logger } from "../utils/logger.js";
import { withTransaction } from "../db/transaction.js";
import { validateCreateVideoJob, validateCreateRenderJob, validatePublishVideo } from "../utils/validation.js";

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
            // Ensure user exists
            db.prepare("INSERT OR IGNORE INTO users (id, email, name) VALUES (?, ?, ?)").run(userId, `demo-${userId}@example.com`, `Demo User ${userId}`);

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
          logger.info("Publish completed", { jobId: job.id, platform: input.platform, success: result.success });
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
      logger.error("API error", { error: e instanceof Error ? e.message : String(e), path: req.path, method: req.method });
      res.status(500).json({ error: e instanceof Error ? e.message : String(e) });
    }
  }
}

export const apiRouter = new ApiRouter();
