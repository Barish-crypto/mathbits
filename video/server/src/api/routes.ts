import { randomUUID } from "node:crypto";
import fs from "node:fs";
import nodePath from "node:path";
import { getDb } from "../db/index.js";
import { getWorkflowEngine } from "../workflows/engine.js";
import { normalizeRenderProgress } from "../rendering/renderJobManager.js";
import { Publisher } from "../publishing/publisher.js";
import { AnalyticsService, coerceAnalyticsCount } from "../analytics/analyticsService.js";
import { checkHealth } from "../security/healthCheck.js";
import { getResourceSnapshot } from "../utils/resourcePreflight.js";
import { logger } from "../utils/logger.js";
import { withTransaction } from "../db/transaction.js";
import { validateCreateVideoJob, validateCreateRenderJob, validatePublishVideo } from "../utils/validation.js";
import { resolveJwtSecret, signJwt, isUsableJwtSecret } from "../security/jwt.js";
import type { AuthUser } from "../security/authMiddleware.js";
import {
  canAccessResource,
  resolveOwnerId,
  scopedUserFilter,
} from "../security/ownership.js";
import { isDemoAuthEnabled, isProductionEnv } from "../security/secrets.js";
import {
  videoJobCompletedSqlList,
  videoJobFailedSqlList,
  videoJobInProgressSqlList,
} from "../utils/videoJobStatuses.js";
import { finiteOr } from "../utils/finiteNumber.js";
import { virtualStudioNumericBody } from "../utils/virtualStudioBody.js";
import type { SocialPlatform } from "../publishing/oauth/types.js";
import { getSharedRenderJobManager } from "../perf/sharedRenderManager.js";
import { parsePageParams, sqlLimitOffset } from "../perf/listPagination.js";
import { resolveAdaptiveConcurrency } from "../perf/adaptiveConcurrency.js";
import { probeHardware } from "../perf/hardwareProbe.js";
import {
  getActiveProducePipelines,
  getProduceWaiters,
} from "../perf/produceConcurrencyGate.js";
import {
  autonomousOperationsCore,
  type OpsActor,
  type OpsAuthorizationRole,
} from "../ops/autonomousOperationsCore.js";

function opsActorFromRequest(user?: AuthUser): OpsActor {
  const role: OpsAuthorizationRole =
    user?.role === "owner" || user?.role === "admin" || user?.role === "viewer"
      ? user.role
      : "viewer";
  return { id: user?.id || "unknown", role };
}

function httpStatusFromError(e: unknown, fallback = 500): number {
  if (e && typeof e === "object" && "statusCode" in e) {
    const code = Number((e as { statusCode?: unknown }).statusCode);
    if (code === 403 || code === 409) return code;
  }
  return fallback;
}

export interface ApiRequest {
  method: string;
  path: string;
  body?: any;
  params?: Record<string, string>;
  query?: Record<string, string>;
  headers?: Record<string, string | string[] | undefined>;
  /** Populated by AuthN gate when AUTH_REQUIRED=true */
  user?: AuthUser;
  /** Optional raw HTTP handles for SSE streaming (wired in index.ts). */
  rawReq?: import("node:http").IncomingMessage;
  rawRes?: import("node:http").ServerResponse;
}

export interface ApiResponse {
  status: (code: number) => ApiResponse;
  json: (data: any) => void;
  /** Optional binary/file response (wired in index.ts). */
  sendFile?: (filePath: string, contentType?: string) => void;
  /** Optional response header setter (wired in index.ts). */
  setHeader?: (name: string, value: string) => void;
}

const VALID_PLATFORMS = new Set(["tiktok", "instagram", "youtube"]);

export class ApiRouter {
  private db;
  /** M17: process-wide shared queue (API + free pipeline). */
  private renderManager = getSharedRenderJobManager();
  private publisher = new Publisher();
  private analytics = new AnalyticsService();

  constructor(dbPath?: string) {
    this.db = getDb(dbPath || process.env.DATABASE_PATH || "./data/reel_factory.db");
  }

  private getVideoJobOwner(videoJobId: string): string | null {
    const row = this.db
      .prepare("SELECT user_id FROM video_jobs WHERE id = ?")
      .get(videoJobId) as { user_id: string } | undefined;
    return row?.user_id ?? null;
  }

  private assertVideoJobAccess(user: AuthUser | undefined, videoJobId: string): boolean {
    const owner = this.getVideoJobOwner(videoJobId);
    if (!owner) return false;
    return canAccessResource(user, owner) === "allow";
  }

  async handle(req: ApiRequest, res: ApiResponse): Promise<void> {
    const path = req.path;
    const method = req.method;
    const user = req.user;

    try {
      // M6.9: Unified versioned platform API (/api/v1/*)
      if (path === "/api/v1" || path.startsWith("/api/v1/")) {
        const { handleM69V1Request } = await import("../m69/index.js");
        const handled = await handleM69V1Request(this.db, req, res);
        if (handled) return;
      }

      // Health check
      if (path === "/health" && method === "GET") {
        const health = checkHealth();
        res.json(health);
        return;
      }

      // M16 ops: real host resource snapshot (auth-protected like other /api/*)
      if (path === "/api/ops/resources" && method === "GET") {
        const snap = getResourceSnapshot(process.env.DATABASE_PATH || process.cwd());
        res.json({
          freemem: snap.freemem,
          totalmem: snap.totalmem,
          rss: snap.rss,
          diskFreeBytes: snap.diskFreeBytes,
          diskFreeMb: snap.diskFreeMb,
          diskPath: snap.diskPath,
          diskSource: snap.diskSource,
          diskReason: snap.diskReason ?? null,
          uptime: snap.uptime,
          node: snap.node,
          gpuClaim: snap.gpuClaim,
          preflightEnabled: snap.preflightEnabled,
          thresholds: snap.thresholds,
          timestamp: new Date().toISOString(),
        });
        return;
      }

      // M17 ops: hardware probe + adaptive concurrency plan (measured, not hardcoded SKUs)
      if (path === "/api/ops/perf" && method === "GET") {
        const plan = resolveAdaptiveConcurrency();
        const hw = probeHardware();
        res.json({
          hardware: {
            logicalCpus: hw.logicalCpus,
            cpuModel: hw.cpuModel,
            totalMemGb: Number(hw.totalMemGb.toFixed(2)),
            freeMemGb: Number(hw.freeMemGb.toFixed(2)),
            platform: hw.platform,
            arch: hw.arch,
            gpu: hw.gpu,
            probedAt: hw.probedAt,
          },
          concurrency: {
            render: plan.renderConcurrency,
            scene: plan.sceneConcurrency,
            produce: plan.produceConcurrency,
            renderPollDeadlineMs: plan.renderPollDeadlineMs,
            preferNvenc: plan.preferNvenc,
            rationale: plan.rationale,
          },
          renderQueue: this.renderManager.getQueueStats(),
          produceGate: {
            active: getActiveProducePipelines(),
            waiting: getProduceWaiters(),
          },
          note: "queued≠completed; preferNvenc requires RENDER_VIDEO_ENCODER=h264_nvenc + probe",
          timestamp: new Date().toISOString(),
        });
        return;
      }

      // M18 Autonomous Ops control plane (mutations require owner/admin via assertOpsMutationAllowed)
      if (path === "/api/ops/autonomous" && method === "GET") {
        const snap = await autonomousOperationsCore.snapshot();
        res.json(snap);
        return;
      }

      if (path === "/api/ops/pause" && method === "POST") {
        try {
          const actor = opsActorFromRequest(user);
          const reason =
            req.body?.reason != null ? String(req.body.reason) : undefined;
          const snap = await autonomousOperationsCore.globalPause(actor, reason);
          res.json(snap);
        } catch (e) {
          res.status(httpStatusFromError(e)).json({
            error: e instanceof Error ? e.message : String(e),
          });
        }
        return;
      }

      if (path === "/api/ops/resume" && method === "POST") {
        try {
          const actor = opsActorFromRequest(user);
          const extendRaw = req.body?.extendBy ?? req.body?.extend;
          const extendBy =
            extendRaw == null || extendRaw === ""
              ? undefined
              : Math.min(Math.max(Math.floor(finiteOr(extendRaw, 0)), 0), 50);
          const snap = await autonomousOperationsCore.globalResume(actor, {
            extendBy: extendBy && extendBy > 0 ? extendBy : undefined,
            restartAutoLoop: req.body?.restartAutoLoop === true,
          });
          res.json(snap);
        } catch (e) {
          res.status(httpStatusFromError(e)).json({
            error: e instanceof Error ? e.message : String(e),
          });
        }
        return;
      }

      if (path === "/api/ops/emergency-stop" && method === "POST") {
        try {
          const actor = opsActorFromRequest(user);
          const reason =
            req.body?.reason != null ? String(req.body.reason) : undefined;
          const snap = await autonomousOperationsCore.emergencyStop(actor, reason);
          res.json(snap);
        } catch (e) {
          res.status(httpStatusFromError(e)).json({
            error: e instanceof Error ? e.message : String(e),
          });
        }
        return;
      }

      if (path === "/api/ops/emergency-clear" && method === "POST") {
        try {
          const actor = opsActorFromRequest(user);
          const snap = await autonomousOperationsCore.clearEmergencyStop(actor);
          res.json(snap);
        } catch (e) {
          res.status(httpStatusFromError(e)).json({
            error: e instanceof Error ? e.message : String(e),
          });
        }
        return;
      }

      if (path === "/api/ops/backup-verify" && method === "POST") {
        try {
          const actor = opsActorFromRequest(user);
          const result = await autonomousOperationsCore.verifyBackup(actor);
          res.json(result);
        } catch (e) {
          res.status(httpStatusFromError(e)).json({
            error: e instanceof Error ? e.message : String(e),
          });
        }
        return;
      }

      if (path === "/api/ops/heal" && method === "POST") {
        try {
          const actor = opsActorFromRequest(user);
          const body = (req.body || {}) as Record<string, unknown>;
          const mocked = body.mocked === true;
          const result = await autonomousOperationsCore.heal(actor, {
            trigger: (typeof body.trigger === "string" ? body.trigger : "manual") as
              | "stall"
              | "worker_stale"
              | "provider"
              | "mcp"
              | "ffmpeg"
              | "qa"
              | "db"
              | "manual",
            jobId: typeof body.jobId === "string" ? body.jobId : undefined,
            workflowId: typeof body.workflowId === "string" ? body.workflowId : undefined,
            findingId: typeof body.findingId === "string" ? body.findingId : undefined,
            renderJobId: typeof body.renderJobId === "string" ? body.renderJobId : undefined,
            strategy: typeof body.strategy === "string" ? (body.strategy as never) : undefined,
            idempotencyKey:
              typeof body.idempotencyKey === "string" ? body.idempotencyKey : undefined,
            mocked,
            reason: typeof body.reason === "string" ? body.reason : undefined,
          });
          // Never claim mocked heal demos as real recovery.
          res.json({
            ...result,
            mocked: result.mocked === true || mocked,
            note:
              result.mocked || mocked
                ? "MOCKED recovery demo — not a real heal"
                : result.detail?.note,
          });
        } catch (e) {
          res.status(httpStatusFromError(e)).json({
            error: e instanceof Error ? e.message : String(e),
          });
        }
        return;
      }

      // Mint local JWT (demo / dashboard bootstrap).
      // Production (NODE_ENV=production | PRODUCTION=true): demo mint OFF unless DEMO_AUTH_ENABLED=true.
      // Local/dev: ON unless DEMO_AUTH_ENABLED=false.
      if (path === "/api/auth/token" && method === "POST") {
        if (!isDemoAuthEnabled()) {
          const reason = isProductionEnv()
            ? "Demo token minting disabled in production (set DEMO_AUTH_ENABLED=true only for explicit break-glass)"
            : "Demo token minting disabled (DEMO_AUTH_ENABLED=false)";
          res.status(403).json({ error: reason });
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
          // Unique-per-user default — shared demo@example.com collided with users.email UNIQUE
          // and caused INSERT OR IGNORE to skip → FK failure on video_jobs create.
          const email =
            typeof body.email === "string" && body.email.trim()
              ? body.email.trim()
              : `${userId}@local.demo`;
          // P0: never mint cross-tenant admin from the public demo endpoint unless
          // DEMO_AUTH_ALLOW_ADMIN=true (local break-glass only).
          let role: "owner" | "admin" | "viewer" = "owner";
          if (body.role === "viewer" || body.role === "owner") {
            role = body.role;
          } else if (body.role === "admin") {
            const allowAdmin =
              (process.env.DEMO_AUTH_ALLOW_ADMIN || "false").toLowerCase() === "true";
            if (!allowAdmin) {
              res.status(403).json({
                error:
                  "Demo mint cannot issue admin; set DEMO_AUTH_ALLOW_ADMIN=true for local break-glass only",
              });
              return;
            }
            role = "admin";
          }
          const token = signJwt({ sub: userId, email, role }, secret);
          res.status(201).json({
            token,
            tokenType: "Bearer",
            expiresIn: Math.max(60, Math.floor(finiteOr(process.env.JWT_EXPIRES_SEC, 86_400))),
            user: { id: userId, email, role },
          });
        } catch (e) {
          res.status(500).json({ error: e instanceof Error ? e.message : String(e) });
        }
        return;
      }

      // Dashboard live stats — scoped to JWT subject unless admin / open mode.
      // Free pipeline uses scripting/generating_video/qa_failed; do not treat idle
      // "created" drafts as in-progress (that inflated the dashboard card).
      if (path === "/api/stats" && method === "GET") {
        const scope = scopedUserFilter(user);
        const whereUser = scope.admin ? "" : " WHERE user_id = ?";
        const params = scope.admin ? [] : [scope.userId!];
        const andOrWhere = whereUser ? `${whereUser} AND` : " WHERE";
        const total = (
          this.db.prepare(`SELECT COUNT(*) AS c FROM video_jobs${whereUser}`).get(...params) as {
            c: number;
          }
        ).c;
        const inProgress = (
          this.db
            .prepare(
              `SELECT COUNT(*) AS c FROM video_jobs${andOrWhere} status IN (
                 ${videoJobInProgressSqlList()}
               )`
            )
            .get(...params) as { c: number }
        ).c;
        const completed = (
          this.db
            .prepare(
              `SELECT COUNT(*) AS c FROM video_jobs${andOrWhere} status IN (${videoJobCompletedSqlList()})`
            )
            .get(...params) as { c: number }
        ).c;
        const failed = (
          this.db
            .prepare(
              `SELECT COUNT(*) AS c FROM video_jobs${andOrWhere} status IN (${videoJobFailedSqlList()})`
            )
            .get(...params) as { c: number }
        ).c;
        res.json({ totalVideos: total, inProgress, completed, failed });
        return;
      }

      // Video jobs - LIST (tenant scoped)
      if (path === "/api/jobs" && method === "GET") {
        // Heal free jobs stuck in generating_* after BE restart / killed process
        try {
          const { reconcileStaleFreeJobs, abandonStaleFreeJobs } = await import(
            "../pipeline/staleJobReconcile.js"
          );
          reconcileStaleFreeJobs(this.db, {
            cwd: process.cwd(),
            // Allow immediate heal when final.mp4 already on disk (smoke / mid-restart)
            maxAgeMs: 2 * 60_000,
          });
          abandonStaleFreeJobs(this.db, {
            cwd: process.cwd(),
            maxAgeMs: 30 * 60_000,
          });
        } catch {
          /* non-fatal */
        }
        const scope = scopedUserFilter(user);
        const page = parsePageParams(req.query);
        const lim = sqlLimitOffset(page);
        // M17: paginated list — default limit 50 (was unbounded SELECT *)
        let rows: Array<Record<string, unknown>>;
        let total: number;
        if (scope.admin) {
          total = (
            this.db.prepare("SELECT COUNT(*) AS c FROM video_jobs").get() as { c: number }
          ).c;
          rows = this.db
            .prepare(`SELECT * FROM video_jobs ORDER BY created_at DESC${lim.sql}`)
            .all(...lim.params) as Array<Record<string, unknown>>;
        } else {
          total = (
            this.db
              .prepare("SELECT COUNT(*) AS c FROM video_jobs WHERE user_id = ?")
              .get(scope.userId!) as { c: number }
          ).c;
          rows = this.db
            .prepare(
              `SELECT * FROM video_jobs WHERE user_id = ? ORDER BY created_at DESC${lim.sql}`
            )
            .all(scope.userId!, ...lim.params) as Array<Record<string, unknown>>;
        }
        res.json({
          items: rows.map((r) => {
            const dt = r.duration_target;
            return {
              ...r,
              duration_target:
                typeof dt === "number" && Number.isFinite(dt) && dt > 0 ? dt : null,
            };
          }),
          limit: page.limit,
          offset: page.offset,
          returned: rows.length,
          total,
          hasMore: page.offset + rows.length < total,
        });
        return;
      }

      // Video jobs - CREATE (owner from JWT; body.userId ignored for non-admin)
      if (path === "/api/jobs" && method === "POST") {
        try {
          const input = validateCreateVideoJob(req.body || {});
          const jobId = `job-${Date.now()}`;
          const userId = resolveOwnerId(user, input.userId);
          const preferredEmail =
            user?.email && user.email.trim() && user.email.trim() !== "demo@example.com"
              ? user.email.trim()
              : `${userId}@local.demo`;

          withTransaction((db) => {
            // Ensure tenant user row exists even if email UNIQUE collides with another id.
            db.prepare("INSERT OR IGNORE INTO users (id, email, name) VALUES (?, ?, ?)").run(
              userId,
              preferredEmail,
              `Demo User ${userId}`
            );
            const existing = db.prepare("SELECT id FROM users WHERE id = ?").get(userId) as
              | { id: string }
              | undefined;
            if (!existing) {
              db.prepare("INSERT INTO users (id, email, name) VALUES (?, ?, ?)").run(
                userId,
                `${userId}-${Date.now()}@local.demo`,
                `Demo User ${userId}`
              );
            }

            db.prepare(
              "INSERT INTO video_jobs (id, user_id, topic, status, mode, language, duration_target) VALUES (?, ?, ?, ?, ?, ?, ?)"
            ).run(
              jobId,
              userId,
              input.topic,
              "created",
              input.mode || "faceless",
              input.language || "en",
              input.durationTarget ?? null
            );
          });
          logger.info("Video job created", { jobId, topic: input.topic, userId });
          res.status(201).json({
            jobId,
            status: "created",
            userId,
            topic: input.topic,
            mode: input.mode || "faceless",
            language: input.language || "en",
            durationTarget: input.durationTarget ?? null,
          });
        } catch (e) {
          res.status(400).json({ error: e instanceof Error ? e.message : String(e) });
        }
        return;
      }

      // Render retry — POST /api/render-jobs/:id/retry (before generic GET by id)
      if (path.startsWith("/api/render-jobs/") && path.endsWith("/retry") && method === "POST") {
        const parts = path.split("/");
        const id = parts[3];
        if (!id) {
          res.status(400).json({ error: "Missing render job id" });
          return;
        }
        const row = this.db
          .prepare(
            `SELECT rj.id, rj.status, vj.user_id AS owner_id
             FROM render_jobs rj
             LEFT JOIN video_jobs vj ON vj.id = rj.video_job_id
             WHERE rj.id = ?`
          )
          .get(id) as { id: string; status: string; owner_id?: string } | undefined;
        if (!row || canAccessResource(user, row.owner_id) === "deny") {
          res.status(404).json({ error: "Render job not found" });
          return;
        }
        const ok = await this.renderManager.retryJob(id);
        if (!ok) {
          res.status(409).json({
            error: "Retry refused — job must be failed/cancelled with recoverable config_json",
            status: row.status,
          });
          return;
        }
        res.json({ jobId: id, status: "queued", retried: true });
        return;
      }

      // Video job media — stream local MP4 (tenant-scoped)
      if (path.match(/^\/api\/jobs\/[^/]+\/video$/) && method === "GET") {
        const id = path.split("/")[3];
        const job = this.db.prepare("SELECT * FROM video_jobs WHERE id = ?").get(id) as
          | { id: string; user_id: string }
          | undefined;
        if (!job || canAccessResource(user, job.user_id) === "deny") {
          res.status(404).json({ error: "Job not found" });
          return;
        }
        const render = this.db
          .prepare(
            `SELECT local_path, output_url FROM render_jobs
             WHERE video_job_id = ? AND status = 'completed'
             ORDER BY created_at DESC LIMIT 1`
          )
          .get(id) as { local_path?: string | null; output_url?: string | null } | undefined;
        const wf = this.db
          .prepare(`SELECT state_json FROM workflows WHERE video_job_id = ? ORDER BY created_at DESC LIMIT 1`)
          .get(id) as { state_json?: string } | undefined;
        let outPath = render?.local_path || render?.output_url || "";
        if ((!outPath || outPath.startsWith("http")) && wf?.state_json) {
          try {
            const st = JSON.parse(wf.state_json) as { data?: { outputPath?: string } };
            if (st.data?.outputPath) outPath = st.data.outputPath;
          } catch {
            /* ignore */
          }
        }
        const fs = await import("node:fs");
        const pathMod = await import("node:path");
        const resolved = pathMod.resolve(String(outPath || "").replace(/^file:\/\//, ""));
        const outputsRoot = pathMod.resolve(process.cwd(), "outputs");
        if (!resolved.startsWith(outputsRoot) || !fs.existsSync(resolved)) {
          res.status(404).json({ error: "Video file not found" });
          return;
        }
        if (typeof res.sendFile === "function") {
          res.sendFile(resolved, "video/mp4");
        } else {
          res.status(200).json({
            path: resolved,
            note: "sendFile not wired — open path locally",
          });
        }
        return;
      }

      // Video job - GET by ID (404 on IDOR) — includes production summary when available
      if (path.startsWith("/api/jobs/") && method === "GET") {
        const id = path.split("/").pop();
        if (id) {
          // Same heal path as list — detail poll after restart should flip stuck free jobs
          try {
            const { reconcileStaleFreeJobs, abandonStaleFreeJobs } = await import(
              "../pipeline/staleJobReconcile.js"
            );
            reconcileStaleFreeJobs(this.db, {
              cwd: process.cwd(),
              maxAgeMs: 2 * 60_000,
            });
            abandonStaleFreeJobs(this.db, {
              cwd: process.cwd(),
              maxAgeMs: 30 * 60_000,
            });
          } catch {
            /* non-fatal */
          }
          const job = this.db.prepare("SELECT * FROM video_jobs WHERE id = ?").get(id) as
            | Record<string, unknown> & { user_id: string }
            | undefined;
          if (job && canAccessResource(user, job.user_id) === "allow") {
            const render = this.db
              .prepare(
                `SELECT id, status, progress, output_url, local_path, error, created_at
                 FROM render_jobs WHERE video_job_id = ? ORDER BY created_at DESC LIMIT 1`
              )
              .get(id) as Record<string, unknown> | undefined;
            const wfRow = this.db
              .prepare(
                `SELECT id, current_stage, state_json FROM workflows
                 WHERE video_job_id = ? ORDER BY created_at DESC LIMIT 1`
              )
              .get(id) as { id: string; current_stage: string; state_json: string } | undefined;
            let production: Record<string, unknown> | undefined;
            if (wfRow?.state_json) {
              try {
                const st = JSON.parse(wfRow.state_json) as {
                  completedStages?: string[];
                  data?: Record<string, unknown>;
                };
                const data = st.data || {};
                const qaScoreRaw = (data.qa as { qualityScore?: number } | undefined)?.qualityScore;
                production = {
                  workflowId: wfRow.id,
                  currentStage: wfRow.current_stage,
                  completedStages: st.completedStages || [],
                  outputPath: data.outputPath || render?.local_path || render?.output_url || null,
                  agents: data.agentLog || null,
                  providersUsed: data.providersUsed || null,
                  qualityScore:
                    typeof qaScoreRaw === "number" && Number.isFinite(qaScoreRaw)
                      ? qaScoreRaw
                      : null,
                  error: typeof data.error === "string" ? data.error : null,
                  hasVideo: !!(data.outputPath || render?.local_path || render?.output_url),
                };
              } catch {
                production = { workflowId: wfRow.id, currentStage: wfRow.current_stage };
              }
            }
            const dt = job.duration_target;
            res.json({
              ...job,
              duration_target:
                typeof dt === "number" && Number.isFinite(dt) && dt > 0 ? dt : null,
              render: render
                ? { ...render, progress: normalizeRenderProgress(render.progress) }
                : null,
              production: production || null,
              videoUrl: production?.hasVideo ? `/api/jobs/${id}/video` : null,
            });
            return;
          }
        }
        res.status(404).json({ error: "Job not found" });
        return;
      }

      // Workflows — gated via parent video_job owner
      if (path.startsWith("/api/workflows/") && method === "GET") {
        const id = path.split("/").pop();
        if (id) {
          const link = this.db
            .prepare(
              `SELECT w.id, vj.user_id AS owner_id
               FROM workflows w
               JOIN video_jobs vj ON vj.id = w.video_job_id
               WHERE w.id = ?`
            )
            .get(id) as { id: string; owner_id: string } | undefined;
          if (link && canAccessResource(user, link.owner_id) === "allow") {
            const state = await getWorkflowEngine().getWorkflow(id);
            if (state) {
              res.json(state);
              return;
            }
          }
        }
        res.status(404).json({ error: "Workflow not found" });
        return;
      }

      // Render jobs - LIST (tenant scoped via video_jobs)
      if (path === "/api/render-jobs" && method === "GET") {
        const scope = scopedUserFilter(user);
        const page = parsePageParams(req.query);
        const lim = sqlLimitOffset(page);
        let rows: Array<Record<string, unknown>>;
        let total: number;
        if (scope.admin) {
          total = (
            this.db.prepare("SELECT COUNT(*) AS c FROM render_jobs").get() as { c: number }
          ).c;
          rows = this.db
            .prepare(`SELECT * FROM render_jobs ORDER BY created_at DESC${lim.sql}`)
            .all(...lim.params) as Array<Record<string, unknown>>;
        } else {
          total = (
            this.db
              .prepare(
                `SELECT COUNT(*) AS c FROM render_jobs rj
                 JOIN video_jobs vj ON vj.id = rj.video_job_id
                 WHERE vj.user_id = ?`
              )
              .get(scope.userId!) as { c: number }
          ).c;
          rows = this.db
            .prepare(
              `SELECT rj.* FROM render_jobs rj
                 JOIN video_jobs vj ON vj.id = rj.video_job_id
                 WHERE vj.user_id = ?
                 ORDER BY rj.created_at DESC${lim.sql}`
            )
            .all(scope.userId!, ...lim.params) as Array<Record<string, unknown>>;
        }
        res.json({
          items: rows.map((r) => ({
            ...r,
            progress: normalizeRenderProgress(r.progress),
          })),
          limit: page.limit,
          offset: page.offset,
          returned: rows.length,
          total,
          hasMore: page.offset + rows.length < total,
        });
        return;
      }

      // Render jobs - CREATE (must own parent video job)
      if (path === "/api/render-jobs" && method === "POST") {
        try {
          const input = validateCreateRenderJob(req.body || {});
          if (!this.assertVideoJobAccess(user, input.videoJobId)) {
            res.status(404).json({ error: "Video job not found" });
            return;
          }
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

      // Social accounts — filter persisted rows by tenant
      if (path === "/api/social-accounts" && method === "GET") {
        const accounts = await this.publisher.listSocialAccounts(user?.id, user?.role === "admin");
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
          const ownerId = resolveOwnerId(user, body.userId);
          const account = await this.publisher.connectAccount(
            body.platform as SocialPlatform,
            body.code,
            body.redirectUri,
            ownerId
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

      // QA runs - LIST (tenant scoped)
      if (path === "/api/qa-runs" && method === "GET") {
        const scope = scopedUserFilter(user);
        const rows = scope.admin
          ? (this.db.prepare("SELECT * FROM qa_runs ORDER BY created_at DESC").all() as Array<
              Record<string, unknown>
            >)
          : (this.db
              .prepare(
                `SELECT q.* FROM qa_runs q
                 JOIN video_jobs vj ON vj.id = q.video_job_id
                 WHERE vj.user_id = ?
                 ORDER BY q.created_at DESC`
              )
              .all(scope.userId!) as Array<Record<string, unknown>>);
        res.json(
          rows.map((r) => {
            const score = r.overall_score;
            return {
              ...r,
              overall_score:
                typeof score === "number" && Number.isFinite(score) ? score : null,
            };
          })
        );
        return;
      }

      // Publishing jobs - LIST (tenant scoped)
      if (path === "/api/publishing-jobs" && method === "GET") {
        const scope = scopedUserFilter(user);
        const rows = scope.admin
          ? (this.db
              .prepare("SELECT * FROM publishing_jobs ORDER BY created_at DESC")
              .all() as Array<Record<string, unknown>>)
          : (this.db
              .prepare(
                `SELECT pj.* FROM publishing_jobs pj
                 JOIN video_jobs vj ON vj.id = pj.video_job_id
                 WHERE vj.user_id = ?
                 ORDER BY pj.created_at DESC`
              )
              .all(scope.userId!) as Array<Record<string, unknown>>);
        res.json(
          rows.map((r) => ({
            ...r,
            progress: normalizeRenderProgress(r.progress),
          }))
        );
        return;
      }

      // Publish video — require owning the video job; FK-safe insert
      // free_only / dryRun never hits TikTok or other platforms
      if (path === "/api/publish" && method === "POST") {
        try {
          const input = validatePublishVideo(req.body || {});
          if (!this.assertVideoJobAccess(user, input.videoJobId)) {
            res.status(404).json({ error: "Video job not found" });
            return;
          }
          const { shouldDryRunPublish } = await import("../publishing/publishPolicy.js");
          const dryPolicy = shouldDryRunPublish({
            dryRun: input.dryRun,
            costMode: process.env.COST_MODE,
            publishDryRunEnv: process.env.PUBLISH_DRY_RUN,
          });
          if (dryPolicy.dryRun) {
            const dry = await this.publisher.dryRunPublish(
              input.videoJobId,
              input.platform,
              dryPolicy.reason
            );
            logger.info("Publish dry-run (no platform post)", {
              jobId: dry.jobId,
              platform: input.platform,
              reason: dryPolicy.reason,
            });
            res.json({
              jobId: dry.jobId,
              success: false,
              dryRun: true,
              mode: dry.mode,
              error: dry.error,
              activation: dry.activation,
            });
            return;
          }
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

      // Analytics snapshots — tenant scoped via published_posts → publishing_jobs → video_jobs
      if (path === "/api/analytics/snapshots" && method === "GET") {
        const scope = scopedUserFilter(user);
        const rows = scope.admin
          ? (this.db
              .prepare("SELECT * FROM analytics_snapshots ORDER BY captured_at DESC")
              .all() as Array<Record<string, unknown>>)
          : (this.db
              .prepare(
                `SELECT a.* FROM analytics_snapshots a
                 JOIN published_posts pp ON pp.id = a.published_post_id
                 JOIN publishing_jobs pj ON pj.id = pp.publishing_job_id
                 JOIN video_jobs vj ON vj.id = pj.video_job_id
                 WHERE vj.user_id = ?
                 ORDER BY a.captured_at DESC`
              )
              .all(scope.userId!) as Array<Record<string, unknown>>);
        res.json(
          rows.map((r) => ({
            ...r,
            views: coerceAnalyticsCount(r.views),
            likes: coerceAnalyticsCount(r.likes),
            comments: coerceAnalyticsCount(r.comments),
            shares: coerceAnalyticsCount(r.shares),
          }))
        );
        return;
      }

      // Analytics recommendations — AuthZ when authenticated; open debug allows unknown ids
      if (path === "/api/analytics/recommendations" && method === "GET") {
        const videoJobId = req.query?.videoJobId || "";
        if (videoJobId && user) {
          const owner = this.getVideoJobOwner(videoJobId);
          if (!owner || canAccessResource(user, owner) === "deny") {
            res.status(404).json({ error: "Video job not found" });
            return;
          }
        }
        const recs = await this.analytics.generateGrowthRecommendations(videoJobId);
        res.json({ recommendations: recs });
        return;
      }

      // Settings - providers (never return api_key_encrypted ciphertext)
      if (path === "/api/settings/providers" && method === "GET") {
        const rows = this.db
          .prepare(
            `SELECT id, name, type, base_url, is_active, created_at, updated_at,
                    CASE WHEN api_key_encrypted IS NOT NULL AND length(api_key_encrypted) > 0
                         THEN 1 ELSE 0 END AS has_api_key
             FROM ai_providers
             ORDER BY created_at DESC`
          )
          .all();
        res.json(rows);
        return;
      }

      // Free-provider status board (capabilities, quota hints, $0 cost mode)
      // Alias /api/stats/providers kept for smoke/checklist + discoverability.
      if (
        (path === "/api/providers/status" || path === "/api/stats/providers") &&
        method === "GET"
      ) {
        const { quotaStore } = await import("../providers/quotaStore.js");
        // Drop stale cooldown timestamps so the board does not look permanently stuck
        quotaStore.clearExpiredCooldowns();
        const { providerManager } = await import("../providers/providerManager.js");
        const board = await providerManager.getStatusBoard();
        res.json(board);
        return;
      }

      if (path === "/api/providers/catalog" && method === "GET") {
        const { PROVIDER_CATALOG } = await import("../providers/providerCatalog.js");
        const { resolveCostMode, isCostTierAllowed } = await import("../providers/costPolicy.js");
        const mode = resolveCostMode();
        res.json({
          costMode: mode,
          providers: PROVIDER_CATALOG.map((p) => ({
            ...p,
            allowedUnderCostMode: isCostTierAllowed(p.costTier, mode),
          })),
        });
        return;
      }

      // Secure key setup — accepts plaintext once, stores encrypted, returns fingerprint only
      if (path === "/api/providers/keys" && method === "POST") {
        const providerId = String(req.body?.providerId || "").trim();
        const apiKey = String(req.body?.apiKey || "").trim();
        const baseUrl = req.body?.baseUrl ? String(req.body.baseUrl).trim() : undefined;
        if (!providerId || !apiKey) {
          res.status(400).json({ error: "providerId and apiKey required" });
          return;
        }
        const { getCatalogEntry } = await import("../providers/providerCatalog.js");
        const { assertCostAllowed } = await import("../providers/costPolicy.js");
        const { isUsableSecret } = await import("../providers/providerUtils.js");
        const entry = getCatalogEntry(providerId);
        if (!entry) {
          res.status(404).json({ error: "Unknown provider" });
          return;
        }
        try {
          assertCostAllowed(providerId, entry.costTier);
        } catch (e) {
          res.status(403).json({ error: e instanceof Error ? e.message : String(e) });
          return;
        }
        if (!isUsableSecret(apiKey)) {
          res.status(400).json({ error: "apiKey looks like a placeholder" });
          return;
        }
        const { encryptSecret } = await import("../security/tokenCrypto.js");
        let encrypted: string;
        try {
          encrypted = encryptSecret(apiKey);
        } catch (e) {
          res.status(500).json({ error: e instanceof Error ? e.message : String(e) });
          return;
        }
        this.db
          .prepare(
            `INSERT INTO ai_providers (id, name, type, base_url, api_key_encrypted, is_active)
             VALUES (?, ?, ?, ?, ?, 1)
             ON CONFLICT(id) DO UPDATE SET
               api_key_encrypted = excluded.api_key_encrypted,
               base_url = COALESCE(excluded.base_url, ai_providers.base_url),
               updated_at = CURRENT_TIMESTAMP`
          )
          .run(
            providerId,
            entry.name,
            entry.capabilities[0] || "llm",
            baseUrl || entry.defaultBaseUrl,
            encrypted
          );
        // Apply to current process env for immediate use (never log full key)
        if (entry.keyEnv) process.env[entry.keyEnv] = apiKey;
        if (baseUrl && entry.baseUrlEnv) process.env[entry.baseUrlEnv] = baseUrl;
        const fp =
          apiKey.length <= 8 ? "****" : `${apiKey.slice(0, 4)}…${apiKey.slice(-4)}`;
        logger.info("Provider key configured", { providerId, fingerprint: fp });
        res.status(201).json({
          providerId,
          keyFingerprint: fp,
          persisted: true,
          note: "Also set the env var in your process manager for restarts. Full key never returned.",
        });
        return;
      }

      if (path === "/api/scheduler/daily" && method === "GET") {
        const { dailyQuotaScheduler } = await import("../scheduler/dailyQuotaScheduler.js");
        const plan = await dailyQuotaScheduler.plan();
        res.json(plan);
        return;
      }

      if (path === "/api/scheduler/daily/pause" && method === "POST") {
        try {
          const actor = opsActorFromRequest(user);
          const reason =
            req.body?.reason != null ? String(req.body.reason) : "scheduler_daily_pause";
          const snap = await autonomousOperationsCore.globalPause(actor, reason);
          res.json(snap);
        } catch (e) {
          res.status(httpStatusFromError(e)).json({
            error: e instanceof Error ? e.message : String(e),
          });
        }
        return;
      }

      if (path === "/api/scheduler/daily/resume" && method === "POST") {
        const { dailyQuotaScheduler } = await import("../scheduler/dailyQuotaScheduler.js");
        const extendRaw = req.body?.extendBy ?? req.body?.extend;
        const extendBy =
          extendRaw == null || extendRaw === ""
            ? undefined
            : Math.min(Math.max(Math.floor(finiteOr(extendRaw, 0)), 0), 50);
        const plan = await dailyQuotaScheduler.resume(
          extendBy && extendBy > 0 ? { extendBy } : undefined
        );
        res.json({
          resumed: !plan.paused && plan.canProduce,
          extendedBy: extendBy && extendBy > 0 ? extendBy : 0,
          plan,
        });
        return;
      }

      if (path === "/api/scheduler/daily/reset" && method === "POST") {
        const { dailyQuotaScheduler } = await import("../scheduler/dailyQuotaScheduler.js");
        const plan = await dailyQuotaScheduler.resetDay();
        res.json({
          reset: true,
          canProduce: plan.canProduce,
          plan,
        });
        return;
      }

      // ── M4.3 Universal Topic-to-Video Orchestrator API ──
      if (path === "/api/m43/domains" && method === "GET") {
        const { listM43DomainCapabilities } = await import("../m43/domainAdapter.js");
        res.json({ domains: listM43DomainCapabilities() });
        return;
      }

      if (path === "/api/m43/jobs" && method === "GET") {
        const { m43Orchestrator } = await import("../m43/orchestrator.js");
        const limit = finiteOr(req.query?.limit, 30);
        res.json({ items: m43Orchestrator.listJobs(limit) });
        return;
      }

      if (path === "/api/m43/jobs" && method === "POST") {
        try {
          const { m43Orchestrator } = await import("../m43/orchestrator.js");
          const topic = String(req.body?.topic || "").trim();
          if (!topic) {
            res.status(400).json({ error: "topic is required" });
            return;
          }
          const job = m43Orchestrator.createJob({
            topic,
            language: req.body?.language ? String(req.body.language) : "vi",
            targetAudience: req.body?.targetAudience ? String(req.body.targetAudience) : undefined,
            orientation:
              req.body?.orientation === "landscape_16x9" ? "landscape_16x9" : "vertical_9x16",
            targetDurationSec:
              req.body?.targetDurationSec != null ? Number(req.body.targetDurationSec) : 55,
            config: {
              executionMode:
                req.body?.executionMode === "sequential" ? "sequential" : "parallel_safe",
              audioMode:
                req.body?.audioMode === "music_only" ? "music_only" : "voice_and_music",
              runMediaRender: req.body?.runMediaRender !== false,
            },
          });
          if (req.body?.startImmediately === true) {
            void m43Orchestrator.runJob(job.jobId).catch(() => {});
          }
          res.status(201).json(job);
        } catch (e) {
          res.status(400).json({ error: e instanceof Error ? e.message : String(e) });
        }
        return;
      }

      const m43JobMatch = /^\/api\/m43\/jobs\/([^/]+)(?:\/(start|cancel|resume|artifacts|reports|video))?$/.exec(path);
      if (m43JobMatch) {
        const jobId = decodeURIComponent(m43JobMatch[1]!);
        const sub = m43JobMatch[2] || "";
        const { m43Orchestrator } = await import("../m43/orchestrator.js");
        const { verifyArtifactIntegrity } = await import("../m43/jobStore.js");
        const job = m43Orchestrator.getJob(jobId);
        if (!job) {
          res.status(404).json({ error: `M4.3 job not found: ${jobId}` });
          return;
        }

        if (!sub && method === "GET") {
          res.json(job);
          return;
        }
        if (sub === "start" && method === "POST") {
          if (req.body?.awaitCompletion === true) {
            const done = await m43Orchestrator.runJob(jobId);
            res.json(done);
          } else {
            void m43Orchestrator.runJob(jobId).catch(() => {});
            res.status(202).json({ accepted: true, jobId, status: "RUNNING" });
          }
          return;
        }
        if (sub === "resume" && method === "POST") {
          if (job.cancelRequested) {
            m43Orchestrator.store.updateJob(jobId, { cancelRequested: false });
          }
          if (req.body?.awaitCompletion === true) {
            const done = await m43Orchestrator.runJob(jobId);
            res.json(done);
          } else {
            void m43Orchestrator.runJob(jobId).catch(() => {});
            res.status(202).json({ accepted: true, resumed: true, jobId, status: "RUNNING" });
          }
          return;
        }
        if (sub === "cancel" && method === "POST") {
          const updated = m43Orchestrator.cancelJob(jobId);
          res.json(updated);
          return;
        }
        if (sub === "artifacts" && method === "GET") {
          const artifacts = m43Orchestrator.store.listArtifacts(jobId).map((a) => ({
            ...a,
            integrity: verifyArtifactIntegrity(a),
          }));
          res.json({ jobId, artifacts });
          return;
        }
        if (sub === "reports" && method === "GET") {
          const readLatestJson = (artId: string) => {
            const a = m43Orchestrator.store.getLatestArtifact(jobId, artId);
            if (!a || !fs.existsSync(a.filePath)) return null;
            try {
              return JSON.parse(fs.readFileSync(a.filePath, "utf-8"));
            } catch {
              return null;
            }
          };
          res.json({
            jobId,
            qcReport: readLatestJson("qc_report"),
            traceability: readLatestJson("traceability_manifest"),
            scientificClaims: readLatestJson("scientific_claims"),
            timeline: readLatestJson("timeline"),
          });
          return;
        }
        if (sub === "video" && method === "GET") {
          const mp4Path = job.finalVideo?.mp4Path || m43Orchestrator.store.getLatestArtifact(jobId, "final_mp4")?.filePath;
          if (!mp4Path || !fs.existsSync(mp4Path)) {
            res.status(404).json({ error: "Final MP4 not available yet" });
            return;
          }
          if (typeof res.sendFile === "function") {
            res.sendFile(mp4Path, "video/mp4");
          } else {
            res.json({ mp4Path, note: "sendFile not wired — open path locally" });
          }
          return;
        }
      }

      // ── M4.5 AI Director & Adaptive Video Intelligence Engine ──
      if (path === "/api/m45/plan" && method === "POST") {
        const { M45AIDirector } = await import("../m45/index.js");
        const director = new M45AIDirector();
        try {
          const body = (req.body || {}) as Record<string, unknown>;
          const topic = String(body.topic || "").trim();
          if (!topic) {
            res.status(400).json({ error: "topic is required" });
            return;
          }
          const planRes = director.createDirectorPlan({
            topic,
            language: body.language ? String(body.language) : "vi",
            orientation: body.orientation === "landscape_16x9" ? "landscape_16x9" : "vertical_9x16",
            targetDurationSec: body.targetDurationSec ? Number(body.targetDurationSec) : 52,
            variantTypes: Array.isArray(body.variantTypes) ? (body.variantTypes as ("scientific" | "cinematic" | "conceptual" | "technical" | "documentary")[]) : undefined,
          });
          if (!planRes.ok) {
            res.status(planRes.unsupportedDomain ? 422 : 400).json(planRes);
            return;
          }
          res.json(planRes);
        } finally {
          director.close();
        }
        return;
      }

      if (path === "/api/m45/jobs" && method === "GET") {
        const { M45AIDirector } = await import("../m45/index.js");
        const director = new M45AIDirector();
        try {
          res.json({ items: director.listJobs() });
        } finally {
          director.close();
        }
        return;
      }

      if (path === "/api/m45/jobs" && method === "POST") {
        const { M45AIDirector } = await import("../m45/index.js");
        const body = (req.body || {}) as Record<string, unknown>;
        const topic = String(body.topic || "").trim();
        if (!topic) {
          res.status(400).json({ error: "topic is required" });
          return;
        }
        const director = new M45AIDirector();
        const input = {
          topic,
          language: body.language ? String(body.language) : "vi",
          orientation: (body.orientation === "landscape_16x9" ? "landscape_16x9" : "vertical_9x16") as "vertical_9x16" | "landscape_16x9",
          targetDurationSec: body.targetDurationSec ? Number(body.targetDurationSec) : 52,
          variantTypes: Array.isArray(body.variantTypes)
            ? (body.variantTypes as ("scientific" | "cinematic" | "conceptual" | "technical" | "documentary")[])
            : (["scientific", "cinematic"] as ("scientific" | "cinematic")[]),
          enableRefinement: body.enableRefinement !== false,
          runMediaRender: body.runMediaRender !== false,
        };
        const runAsync = Boolean(body.async);
        if (runAsync) {
          const planCheck = director.createDirectorPlan(input);
          if (!planCheck.ok) {
            director.close();
            res.status(planCheck.unsupportedDomain ? 422 : 400).json(planCheck);
            return;
          }
          const runPromise = director.runProduction(input).finally(() => director.close());
          void runPromise.catch(() => {});
          res.status(202).json({ accepted: true, topic, plannedVariants: planCheck.plan?.plannedVariants.map((v) => v.variantType) });
          return;
        }
        try {
          const job = await director.runProduction(input);
          res.status(job.status === "UNSUPPORTED" ? 422 : 201).json(job);
        } finally {
          director.close();
        }
        return;
      }

      const m45JobMatch = path.match(/^\/api\/m45\/jobs\/([^/]+)(?:\/(refine|compare|video))?$/);
      if (m45JobMatch) {
        const directorJobId = decodeURIComponent(m45JobMatch[1]!);
        const sub = m45JobMatch[2];
        const { M45AIDirector } = await import("../m45/index.js");
        const director = new M45AIDirector();
        try {
          const job = director.getJob(directorJobId);
          if (!job) {
            res.status(404).json({ error: `M4.5 Director job not found: ${directorJobId}` });
            return;
          }
          if (!sub && method === "GET") {
            res.json(job);
            return;
          }
          if (sub === "compare" && method === "GET") {
            res.json({ directorJobId, comparison: job.comparison, selectedVariantId: job.selectedVariantId });
            return;
          }
          if (sub === "refine" && method === "POST") {
            const body = (req.body || {}) as Record<string, unknown>;
            const updated = await director.triggerVariantRefinement(
              directorJobId,
              body.variantId ? String(body.variantId) : undefined
            );
            res.json(updated);
            return;
          }
          if (sub === "video" && method === "GET") {
            const variantId = req.query?.variantId ? String(req.query.variantId) : null;
            const targetVar = variantId
              ? job.variants.find((v) => v.variantId === variantId)
              : job.variants.find((v) => v.variantId === job.selectedVariantId) ?? job.variants[0];
            const mp4Path = targetVar?.finalVideo?.mp4Path ?? job.finalVideo?.mp4Path;
            if (!mp4Path || !fs.existsSync(mp4Path)) {
              res.status(404).json({ error: "Rendered MP4 not available yet" });
              return;
            }
            if (typeof res.sendFile === "function") {
              res.sendFile(mp4Path, "video/mp4");
            } else {
              res.json({ mp4Path });
            }
            return;
          }
        } finally {
          director.close();
        }
      }

      // ── M5: Autonomous Educational Video Intelligence System ─────────────
      if (path === "/api/m5/status" && method === "GET") {
        const { M5AutonomousIntelligenceSystem } = await import("../m5/index.js");
        const sys = new M5AutonomousIntelligenceSystem();
        try {
          const allStrategies = [
            ...sys.strategyRegistry.listProductionHistory(),
            ...sys.strategyRegistry.listExperimentalStrategies(),
          ];
          res.json({
            version: "m5.0",
            profile: "FREE_LOCAL_FIRST",
            paidApisAllowed: false,
            intelligence: sys.getProductionIntelligence(),
            strategies: allStrategies,
            activeProductionStrategy: sys.strategyRegistry.getActiveProductionStrategy(),
            experiments: sys.strategyRegistry.listExperiments(),
            memoryCount: sys.memory.listAll().length,
            knownFailurePatterns: sys.memory.getKnownFailurePatterns(),
            auditIntegrity: sys.auditLog.verifyHashChain(),
          });
        } finally {
          sys.close();
        }
        return;
      }

      if (path === "/api/m5/intelligence" && method === "GET") {
        const { M5AutonomousIntelligenceSystem } = await import("../m5/index.js");
        const sys = new M5AutonomousIntelligenceSystem();
        try {
          res.json(sys.getProductionIntelligence());
        } finally {
          sys.close();
        }
        return;
      }

      if (path === "/api/m5/memory" && method === "GET") {
        const { M5AutonomousIntelligenceSystem } = await import("../m5/index.js");
        const sys = new M5AutonomousIntelligenceSystem();
        try {
          const topicContains = req.query?.q ? String(req.query.q) : undefined;
          res.json({
            records: topicContains ? sys.memory.search({ topicContains }) : sys.memory.listAll(),
            knownFailurePatterns: sys.memory.getKnownFailurePatterns(),
          });
        } finally {
          sys.close();
        }
        return;
      }

      if (path === "/api/m5/strategies" && method === "GET") {
        const { M5AutonomousIntelligenceSystem } = await import("../m5/index.js");
        const sys = new M5AutonomousIntelligenceSystem();
        try {
          res.json({
            activeProduction: sys.strategyRegistry.getActiveProductionStrategy(),
            strategies: [
              ...sys.strategyRegistry.listProductionHistory(),
              ...sys.strategyRegistry.listExperimentalStrategies(),
            ],
            experiments: sys.strategyRegistry.listExperiments(),
          });
        } finally {
          sys.close();
        }
        return;
      }

      if (path === "/api/m5/jobs" && method === "GET") {
        const { M5AutonomousIntelligenceSystem } = await import("../m5/index.js");
        const sys = new M5AutonomousIntelligenceSystem();
        try {
          res.json({ jobs: sys.listRuns() });
        } finally {
          sys.close();
        }
        return;
      }

      if (path === "/api/m5/jobs" && method === "POST") {
        const body = (req.body || {}) as Record<string, unknown>;
        const topic = String(body.topic ?? "").trim();
        if (topic.length < 3 || topic.length > 240) {
          res.status(400).json({ error: "topic is required (3–240 characters)" });
          return;
        }
        const { M5AutonomousIntelligenceSystem } = await import("../m5/index.js");
        const sys = new M5AutonomousIntelligenceSystem();
        try {
          const allowedVariants = new Set(["scientific", "cinematic", "conceptual", "technical", "documentary"]);
          const variantTypes = Array.isArray(body.variantTypes)
            ? (body.variantTypes.map(String).filter((v) => allowedVariants.has(v)) as ("scientific" | "cinematic" | "conceptual" | "technical" | "documentary")[])
            : undefined;
          const run = await sys.runAutonomousWorkflow({
            topic,
            language: body.language ? String(body.language) : "vi",
            orientation: body.orientation === "landscape_16x9" ? "landscape_16x9" : "vertical_9x16",
            targetDurationSec: Number.isFinite(Number(body.targetDurationSec)) ? Math.max(45, Math.min(60, Number(body.targetDurationSec))) : 52,
            variantTypes,
            runMediaRender: body.runMediaRender !== false,
            enableRefinement: body.enableRefinement !== false,
          });
          res.status(run.status === "BLOCKED" ? 422 : 201).json(run);
        } finally {
          sys.close();
        }
        return;
      }

      const m5JobMatch = path.match(/^\/api\/m5\/jobs\/([^/]+)(?:\/(action|video))?$/);
      if (m5JobMatch) {
        const m5JobId = decodeURIComponent(m5JobMatch[1]!);
        const sub = m5JobMatch[2];
        const { M5AutonomousIntelligenceSystem } = await import("../m5/index.js");
        const sys = new M5AutonomousIntelligenceSystem();
        try {
          const run = sys.getRun(m5JobId);
          if (!run) {
            res.status(404).json({ error: `M5 job not found: ${m5JobId}` });
            return;
          }
          if (!sub && method === "GET") {
            res.json(run);
            return;
          }
          if (sub === "action" && method === "POST") {
            const action = String((req.body as Record<string, unknown>)?.action ?? "");
            if (action === "cancel") {
              res.json(sys.requestCancel(m5JobId));
              return;
            }
            if (action === "resume" || action === "retry") {
              const resumed = await sys.runAutonomousWorkflow(
                { topic: run.topic, runMediaRender: Boolean(run.finalVideo) },
                m5JobId
              );
              res.json(resumed);
              return;
            }
            res.status(400).json({ error: "action must be cancel, resume, or retry" });
            return;
          }
          if (sub === "video" && method === "GET") {
            const mp4Path = run.finalVideo?.mp4Path;
            if (!mp4Path || !fs.existsSync(mp4Path)) {
              res.status(404).json({ error: "Rendered MP4 not available for this M5 job" });
              return;
            }
            if (typeof res.sendFile === "function") {
              res.sendFile(mp4Path, "video/mp4");
            } else {
              res.json({ mp4Path });
            }
            return;
          }
        } finally {
          sys.close();
        }
      }

      // ── M6: Universal Knowledge-to-Video Operating System ────────────────
      if (path === "/api/m6/status" && method === "GET") {
        const { M6KnowledgeToVideoOS, M6_DEFAULT_WORKFLOW_DEFINITION } = await import("../m6/index.js");
        const osInst = new M6KnowledgeToVideoOS();
        res.json({
          diagnostics: osInst.getDiagnostics(),
          workflow: M6_DEFAULT_WORKFLOW_DEFINITION,
          templates: osInst.listTemplates(),
          recoveryEvents: osInst.recovery.listEvents().slice(-25),
        });
        return;
      }

      if (path === "/api/m6/templates" && method === "GET") {
        const { listProductionTemplates } = await import("../m6/index.js");
        res.json({ templates: listProductionTemplates() });
        return;
      }

      if (path === "/api/m6/recovery/sweep" && method === "POST") {
        if (user && user.role === "viewer") {
          res.status(403).json({ error: "Forbidden: viewer role cannot trigger recovery sweeps" });
          return;
        }
        const { M6KnowledgeToVideoOS } = await import("../m6/index.js");
        const osInst = new M6KnowledgeToVideoOS();
        const result = osInst.recovery.runRecoverySweep();
        res.json({ ok: true, ...result, recentEvents: osInst.recovery.listEvents().slice(-20) });
        return;
      }

      if (path === "/api/m6/artifacts" && method === "GET") {
        const { M6KnowledgeToVideoOS, authorizeM6JobAccess } = await import("../m6/index.js");
        const osInst = new M6KnowledgeToVideoOS();
        const visible = osInst.artifacts.listAll().filter((a) => authorizeM6JobAccess(user, a.ownerId).allowed);
        res.json({ artifacts: visible });
        return;
      }

      if (path === "/api/m6/jobs" && method === "GET") {
        const { M6KnowledgeToVideoOS, authorizeM6JobAccess } = await import("../m6/index.js");
        const osInst = new M6KnowledgeToVideoOS();
        const jobs = osInst.controlPlane.listJobs().filter((j) => authorizeM6JobAccess(user, j.ownerId).allowed);
        res.json({ jobs, scheduler: osInst.scheduler.getSnapshot() });
        return;
      }

      if (path === "/api/m6/jobs" && method === "POST") {
        const { M6KnowledgeToVideoOS, validateTopicInput } = await import("../m6/index.js");
        const body = (req.body || {}) as Record<string, unknown>;
        const valid = validateTopicInput(body.topic);
        if (!valid.ok || !valid.topic) {
          res.status(400).json({ error: valid.error ?? "Invalid topic" });
          return;
        }
        const osInst = new M6KnowledgeToVideoOS();
        const priority =
          body.priority === "low" || body.priority === "high" || body.priority === "urgent"
            ? body.priority
            : "normal";
        const outcome = await osInst.submitAndRunJob({
          topic: valid.topic,
          ownerId: user?.id ?? "local-system",
          idempotencyKey: body.idempotencyKey ? String(body.idempotencyKey) : undefined,
          language: body.language ? String(body.language) : "vi",
          orientation: body.orientation === "landscape_16x9" ? "landscape_16x9" : "vertical_9x16",
          targetDurationSec: Number.isFinite(Number(body.targetDurationSec))
            ? Math.max(45, Math.min(60, Number(body.targetDurationSec)))
            : 52,
          priority,
          runMediaRender: body.runMediaRender !== false,
          enableRefinement: body.enableRefinement !== false,
        });
        res.status(outcome.job.status === "BLOCKED" ? 422 : 201).json(outcome);
        return;
      }

      const m6JobMatch = path.match(/^\/api\/m6\/jobs\/([^/]+)(?:\/(action|video))?$/);
      if (m6JobMatch) {
        const { M6KnowledgeToVideoOS, isValidSafeId, assertPathWithinRoot, authorizeM6JobAccess } = await import("../m6/index.js");
        let rawJobId = "";
        try {
          rawJobId = decodeURIComponent(m6JobMatch[1]!);
        } catch {
          res.status(400).json({ error: "Invalid URL-encoded jobId" });
          return;
        }
        if (!isValidSafeId(rawJobId)) {
          res.status(400).json({ error: "Invalid jobId format (path traversal or unsafe characters blocked)" });
          return;
        }
        const m6JobId = rawJobId;
        const sub = m6JobMatch[2];
        const osInst = new M6KnowledgeToVideoOS();
        const job = osInst.controlPlane.getJob(m6JobId);
        if (!job) {
          res.status(404).json({ error: `M6 job not found: ${m6JobId}` });
          return;
        }
        const auth = authorizeM6JobAccess(user, job.ownerId);
        if (!auth.allowed) {
          res.status(403).json({ error: auth.reason });
          return;
        }
        if (!sub && method === "GET") {
          res.json({
            job,
            artifacts: osInst.artifacts.listByJob(m6JobId),
            traceability: osInst.getTraceability(m6JobId),
            auditEvents: osInst.controlPlane.listAuditEvents(m6JobId),
          });
          return;
        }
        if (sub === "action" && method === "POST") {
          const action = String((req.body as Record<string, unknown>)?.action ?? "");
          const actor = user?.id ?? "operator";
          if (action === "pause") {
            res.json(osInst.pauseJob(m6JobId, actor));
            return;
          }
          if (action === "cancel") {
            res.json(osInst.cancelJob(m6JobId, actor));
            return;
          }
          if (action === "resume" || action === "retry") {
            const outcome = await osInst.executeExistingJob(m6JobId, {
              runMediaRender: Boolean(job.finalVideo),
            });
            res.json(outcome);
            return;
          }
          res.status(400).json({ error: "action must be pause, resume, cancel, or retry" });
          return;
        }
        if (sub === "video" && method === "GET") {
          const mp4Path = job.finalVideo?.mp4Path;
          if (!mp4Path) {
            res.status(404).json({ error: "Rendered MP4 not available for this M6 job" });
            return;
          }
          const safeMp4 = assertPathWithinRoot(job.workDir, mp4Path);
          if (!fs.existsSync(safeMp4)) {
            res.status(404).json({ error: "Rendered MP4 missing on disk" });
            return;
          }
          if (typeof res.sendFile === "function") {
            res.sendFile(safeMp4, "video/mp4");
          } else {
            res.json({ mp4Path: safeMp4 });
          }
          return;
        }
      }

      // ── M6.2: Universal Workflow Engine (/api/m6/workflows/*) ─────────────
      if (path === "/api/m6/workflows/templates" && method === "GET") {
        const { listM62WorkflowTemplates, REUSABLE_SUBWORKFLOWS } = await import("../m62/index.js");
        res.json({
          templates: listM62WorkflowTemplates(),
          subworkflows: REUSABLE_SUBWORKFLOWS.map((s) => ({
            id: s.id,
            name: s.name,
            version: s.version,
            nodeCount: s.nodes.length,
          })),
        });
        return;
      }

      const m62DefMatch = path.match(/^\/api\/m6\/workflows\/definitions\/([^/]+)$/);
      if (m62DefMatch && method === "GET") {
        const { isValidSafeId } = await import("../m6/index.js");
        const { getSharedM62WorkflowRuntime, getM62WorkflowTemplate } = await import("../m62/index.js");
        let rawId = "";
        try {
          rawId = decodeURIComponent(m62DefMatch[1]!);
        } catch {
          res.status(400).json({ error: "Invalid URL-encoded workflow id" });
          return;
        }
        if (!isValidSafeId(rawId)) {
          res.status(400).json({ error: "Invalid workflow id format" });
          return;
        }
        const version = String(req.query?.version || "1.0.0");
        if (!isValidSafeId(version)) {
          res.status(400).json({ error: "Invalid workflow version format" });
          return;
        }
        const rt = getSharedM62WorkflowRuntime();
        const def = rt.engine.getDefinition(rawId, version) ?? getM62WorkflowTemplate(rawId)?.definition;
        if (!def) {
          res.status(404).json({ error: `Workflow definition not found: ${rawId}@${version}` });
          return;
        }
        res.json({ definition: def, validation: rt.engine.validate(def) });
        return;
      }

      if (path === "/api/m6/workflows/validate" && method === "POST") {
        const { getSharedM62WorkflowRuntime, getM62WorkflowTemplate } = await import("../m62/index.js");
        const body = (req.body || {}) as Record<string, unknown>;
        const rt = getSharedM62WorkflowRuntime();
        const def = body.definition
          ? (body.definition as Parameters<typeof rt.engine.validate>[0])
          : body.templateId
            ? getM62WorkflowTemplate(String(body.templateId))?.definition
            : undefined;
        if (!def) {
          res.status(400).json({ error: "Provide a workflow definition or valid templateId" });
          return;
        }
        const result = rt.engine.validate(def);
        res.status(result.valid ? 200 : 422).json(result);
        return;
      }

      if (path === "/api/m6/workflows/executions" && method === "GET") {
        const { authorizeM6JobAccess } = await import("../m6/index.js");
        const { getSharedM62WorkflowRuntime, sanitizeExecutionForApi } = await import("../m62/index.js");
        const rt = getSharedM62WorkflowRuntime();
        const jobIdFilter = req.query?.jobId ? String(req.query.jobId) : undefined;
        const all = rt.engine.store.listExecutions(jobIdFilter ? { jobId: jobIdFilter } : undefined);
        const visible = all
          .filter((ex) => authorizeM6JobAccess(user, ex.owner_id).allowed)
          .map((ex) => sanitizeExecutionForApi(ex));
        res.json({ executions: visible });
        return;
      }

      if (path === "/api/m6/workflows/executions" && method === "POST") {
        if (user && user.role === "viewer") {
          res.status(403).json({ error: "Forbidden: viewer role cannot start workflow executions" });
          return;
        }
        const { authorizeM6JobAccess, isValidSafeId, validateTopicInput } = await import("../m6/index.js");
        const {
          getSharedM62WorkflowRuntime,
          getM62WorkflowTemplate,
          selectM62TemplateForDomain,
          sanitizeExecutionForApi,
        } = await import("../m62/index.js");
        const { runDomainPipeline } = await import("../domains/index.js");

        const body = (req.body || {}) as Record<string, unknown>;
        const rt = getSharedM62WorkflowRuntime();

        let jobId = body.jobId ? String(body.jobId) : "";
        let topic = body.topic ? String(body.topic) : "";
        let ownerId = user?.id ?? "local-system";

        if (jobId) {
          if (!isValidSafeId(jobId)) {
            res.status(400).json({ error: "Invalid jobId format" });
            return;
          }
          const existingJob = rt.controlPlane.getJob(jobId);
          if (!existingJob) {
            res.status(404).json({ error: `M6.1 job not found: ${jobId}` });
            return;
          }
          const auth = authorizeM6JobAccess(user, existingJob.ownerId);
          if (!auth.allowed) {
            res.status(403).json({ error: auth.reason });
            return;
          }
          topic = topic || existingJob.topic;
          ownerId = existingJob.ownerId;
        } else {
          const validTopic = validateTopicInput(body.topic);
          if (!validTopic.ok || !validTopic.topic) {
            res.status(400).json({ error: validTopic.error ?? "Invalid topic" });
            return;
          }
          topic = validTopic.topic;
          const created = rt.controlPlane.createJob(
            {
              topic,
              ownerId,
              idempotencyKey: body.idempotencyKey ? String(body.idempotencyKey) : undefined,
              language: body.language ? String(body.language) : "vi",
              orientation: body.orientation === "landscape_16x9" ? "landscape_16x9" : "vertical_9x16",
              targetDurationSec: Number.isFinite(Number(body.targetDurationSec))
                ? Math.max(45, Math.min(60, Number(body.targetDurationSec)))
                : 52,
              priority:
                body.priority === "low" || body.priority === "high" || body.priority === "urgent"
                  ? body.priority
                  : "normal",
            },
            "m6.2.0"
          );
          jobId = created.job.jobId;
        }

        const tpl = body.templateId
          ? getM62WorkflowTemplate(String(body.templateId))
          : selectM62TemplateForDomain(runDomainPipeline(topic).model?.domainId ?? null);
        if (!tpl) {
          res.status(400).json({ error: `Unknown workflow templateId: ${String(body.templateId)}` });
          return;
        }

        try {
          const exec = await rt.engine.startWorkflow({
            definition: tpl.definition,
            jobId,
            ownerId,
            inputs: {
              topic,
              language: body.language ? String(body.language) : "vi",
              orientation: body.orientation === "landscape_16x9" ? "landscape_16x9" : "vertical_9x16",
              targetDurationSec: Number.isFinite(Number(body.targetDurationSec))
                ? Math.max(45, Math.min(60, Number(body.targetDurationSec)))
                : 52,
              runMediaRender: body.runMediaRender !== false,
              enableRefinement: body.enableRefinement !== false,
            },
          });
          res.status(exec.status === "BLOCKED" ? 422 : 201).json({
            execution: sanitizeExecutionForApi(exec),
            events: rt.engine.store.listEvents(exec.execution_id),
            checkpoints: rt.engine.store.listCheckpoints(exec.execution_id),
          });
        } catch (err) {
          res.status(422).json({ error: err instanceof Error ? err.message : String(err) });
        }
        return;
      }

      const m62ExecMatch = path.match(/^\/api\/m6\/workflows\/executions\/([^/]+)(?:\/(action|history|nodes\/([^/]+)))?$/);
      if (m62ExecMatch) {
        const { authorizeM6JobAccess, isValidSafeId } = await import("../m6/index.js");
        const { getSharedM62WorkflowRuntime, sanitizeExecutionForApi } = await import("../m62/index.js");
        let execId = "";
        try {
          execId = decodeURIComponent(m62ExecMatch[1]!);
        } catch {
          res.status(400).json({ error: "Invalid URL-encoded executionId" });
          return;
        }
        if (!isValidSafeId(execId)) {
          res.status(400).json({ error: "Invalid executionId format (unsafe characters blocked)" });
          return;
        }
        const rt = getSharedM62WorkflowRuntime();
        const exec = rt.engine.store.getExecution(execId);
        if (!exec) {
          res.status(404).json({ error: `Workflow execution not found: ${execId}` });
          return;
        }
        const auth = authorizeM6JobAccess(user, exec.owner_id);
        if (!auth.allowed) {
          res.status(403).json({ error: auth.reason });
          return;
        }

        const sub = m62ExecMatch[2];
        const nodeParam = m62ExecMatch[3];

        if (!sub && method === "GET") {
          const def = rt.engine.getDefinition(exec.workflow_id, exec.workflow_version) ?? null;
          res.json({
            execution: sanitizeExecutionForApi(exec),
            definition: def,
            events: rt.engine.store.listEvents(execId),
            checkpoints: rt.engine.store.listCheckpoints(execId),
          });
          return;
        }

        if (sub === "history" && method === "GET") {
          res.json({
            executionId: execId,
            events: rt.engine.store.listEvents(execId),
            checkpoints: rt.engine.store.listCheckpoints(execId),
          });
          return;
        }

        if (nodeParam && method === "GET") {
          let nodeId = "";
          try {
            nodeId = decodeURIComponent(nodeParam);
          } catch {
            res.status(400).json({ error: "Invalid nodeId encoding" });
            return;
          }
          if (!isValidSafeId(nodeId)) {
            res.status(400).json({ error: "Invalid nodeId format" });
            return;
          }
          const ns = exec.node_states[nodeId];
          if (!ns) {
            res.status(404).json({ error: `Node ${nodeId} not found in execution ${execId}` });
            return;
          }
          res.json({
            executionId: execId,
            node: sanitizeExecutionForApi({ ...exec, node_states: { [nodeId]: ns } }).node_states[nodeId],
            events: rt.engine.store.listEvents(execId).filter((e) => e.node_id === nodeId),
            checkpoints: rt.engine.store.listCheckpoints(execId).filter((c) => c.node_id === nodeId),
          });
          return;
        }

        if (sub === "action" && method === "POST") {
          if (user && user.role === "viewer") {
            res.status(403).json({ error: "Forbidden: viewer role cannot mutate workflow execution state" });
            return;
          }
          const body = (req.body || {}) as Record<string, unknown>;
          const action = String(body.action ?? "");
          try {
            if (action === "pause") {
              const updated = rt.engine.pauseExecution(execId);
              res.json({ execution: sanitizeExecutionForApi(updated) });
              return;
            }
            if (action === "cancel") {
              const updated = await rt.engine.cancelExecution(execId, String(body.reason ?? "Cancelled via API"));
              res.json({ execution: sanitizeExecutionForApi(updated) });
              return;
            }
            if (action === "resume") {
              const updated = await rt.engine.resumeExecution({
                executionId: execId,
                approveWaitingNodes: Boolean(body.approveWaitingNodes),
              });
              res.json({ execution: sanitizeExecutionForApi(updated) });
              return;
            }
            if (action === "retry_node") {
              const nodeId = String(body.nodeId ?? "");
              if (!isValidSafeId(nodeId)) {
                res.status(400).json({ error: "Valid nodeId required for retry_node" });
                return;
              }
              const updated = await rt.engine.retryNode({ executionId: execId, nodeId });
              res.json({ execution: sanitizeExecutionForApi(updated) });
              return;
            }
            res.status(400).json({ error: "action must be pause, resume, cancel, or retry_node" });
          } catch (err) {
            res.status(422).json({ error: err instanceof Error ? err.message : String(err) });
          }
          return;
        }
      }

      // ── M6.4: Universal Artifact Registry (/api/m6/registry/*) ────────────
      if (path === "/api/m6/registry/artifacts" && method === "GET") {
        const { getSharedM64Registry, UNIVERSAL_ARTIFACT_TYPES } = await import("../m64/index.js");
        const reg = getSharedM64Registry({ db: this.db });
        const q = (req.query || {}) as Record<string, unknown>;
        const limit = Number.isFinite(Number(q.limit)) ? Number(q.limit) : 50;
        const offset = Number.isFinite(Number(q.offset)) ? Number(q.offset) : 0;
        const typeParam = typeof q.type === "string" && UNIVERSAL_ARTIFACT_TYPES.includes(q.type as any)
          ? (q.type as any)
          : undefined;
        const result = reg.listArtifacts({
          job_id: typeof q.job_id === "string" && q.job_id ? q.job_id : undefined,
          type: typeParam,
          lifecycle_status: typeof q.lifecycle_status === "string" && q.lifecycle_status ? (q.lifecycle_status as any) : undefined,
          integrity_status: typeof q.integrity_status === "string" && q.integrity_status ? (q.integrity_status as any) : undefined,
          search: typeof q.search === "string" && q.search ? q.search : undefined,
          limit,
          offset,
        });
        const visible = result.artifacts
          .filter((a) => reg.authorizeAccess(user, a).allowed)
          .map((a) => reg.sanitizeArtifactForApi(a));
        res.json({
          artifacts: visible,
          total: visible.length,
          limit: result.limit,
          offset: result.offset,
          artifactTypes: UNIVERSAL_ARTIFACT_TYPES,
          storageUsage: reg.getStorageUsage(user && user.role !== "owner" && user.role !== "admin" ? user.id : undefined),
          cacheStats: reg.getCacheStats(),
        });
        return;
      }

      if (path === "/api/m6/registry/artifacts" && method === "POST") {
        if (user && user.role === "viewer") {
          res.status(403).json({ error: "Forbidden: viewer role cannot register artifacts" });
          return;
        }
        const { getSharedM64Registry } = await import("../m64/index.js");
        const reg = getSharedM64Registry({ db: this.db });
        const body = (req.body || {}) as Record<string, unknown>;
        try {
          const registered = reg.registerArtifact({
            type: String(body.type ?? "OTHER") as any,
            name: String(body.name ?? "artifact"),
            description: typeof body.description === "string" ? body.description : "",
            logical_key: typeof body.logical_key === "string" ? body.logical_key : undefined,
            job_id: String(body.job_id ?? ""),
            owner_id: user?.id ?? "local-system",
            tenant_id: typeof body.tenant_id === "string" ? body.tenant_id : "default",
            workflow_execution_id: typeof body.workflow_execution_id === "string" ? body.workflow_execution_id : null,
            workflow_node_id: typeof body.workflow_node_id === "string" ? body.workflow_node_id : null,
            producer: String(body.producer ?? "api_client"),
            producer_version: typeof body.producer_version === "string" ? body.producer_version : "1.0.0",
            parent_artifact_ids: Array.isArray(body.parent_artifact_ids) ? body.parent_artifact_ids.map(String) : [],
            dependency_artifact_ids: Array.isArray(body.dependency_artifact_ids) ? body.dependency_artifact_ids.map(String) : [],
            storage_class: typeof body.storage_class === "string" ? (body.storage_class as any) : undefined,
            content: body.content as any,
            metadata: (body.metadata as any) ?? undefined,
            actor: user?.id ?? "local-system",
          });
          res.status(201).json({ artifact: reg.sanitizeArtifactForApi(registered) });
        } catch (err) {
          const status = (err as Error & { statusCode?: number }).statusCode ?? 400;
          res.status(status).json({ error: err instanceof Error ? err.message : String(err) });
        }
        return;
      }

      const m64ArtMatch = path.match(/^\/api\/m6\/registry\/artifacts\/([^/]+)(?:\/(versions|verify|dependencies|download|action))?$/);
      if (m64ArtMatch) {
        const artId = decodeURIComponent(m64ArtMatch[1]!);
        const sub = m64ArtMatch[2];
        const { isValidSafeId } = await import("../m6/index.js");
        if (!isValidSafeId(artId)) {
          res.status(400).json({ error: "Invalid artifact ID format" });
          return;
        }
        const { getSharedM64Registry } = await import("../m64/index.js");
        const reg = getSharedM64Registry({ db: this.db });
        const art = reg.getArtifact(artId);
        if (!art) {
          res.status(404).json({ error: `Artifact not found: ${artId}` });
          return;
        }
        const auth = reg.authorizeAccess(user, art);
        if (!auth.allowed) {
          res.status(403).json({ error: auth.reason });
          return;
        }

        if (!sub && method === "GET") {
          const deps = reg.getArtifactDependencies(artId);
          const dependents = reg.getArtifactDependents(artId);
          res.json({
            artifact: reg.sanitizeArtifactForApi(art),
            versions: reg.getArtifactVersions({ artifactId: artId }),
            dependencies: deps.direct.map((d) => reg.sanitizeArtifactForApi(d)),
            dependents: dependents.map((d) => reg.sanitizeArtifactForApi(d)),
            staleImpact: reg.analyzeStaleDownstream(artId),
            auditEvents: reg.getAuditEvents(artId, 40),
          });
          return;
        }

        if (sub === "versions" && method === "GET") {
          res.json({ versions: reg.getArtifactVersions({ artifactId: artId }) });
          return;
        }

        if (sub === "verify" && method === "POST") {
          const report = reg.verifyArtifact(artId, user?.id ?? "operator");
          const updated = reg.getArtifact(artId)!;
          res.json({ report, artifact: reg.sanitizeArtifactForApi(updated) });
          return;
        }

        if (sub === "dependencies" && method === "GET") {
          const deps = reg.getArtifactDependencies(artId);
          const dependents = reg.getArtifactDependents(artId);
          res.json({
            dependencies: deps.direct.map((d) => reg.sanitizeArtifactForApi(d)),
            edges: deps.edges,
            dependents: dependents.map((d) => reg.sanitizeArtifactForApi(d)),
            staleImpact: reg.analyzeStaleDownstream(artId),
            graphValidation: reg.validateDependencyGraph(art.job_id),
          });
          return;
        }

        if (sub === "download" && method === "GET") {
          const dl = reg.getAuthorizedDownloadInfo(artId, user);
          if (!dl.allowed || !dl.filePath) {
            res.status(dl.statusCode).json({ error: dl.reason });
            return;
          }
          if (typeof res.sendFile === "function") {
            res.sendFile(dl.filePath, dl.mimeType || "application/octet-stream");
          } else {
            res.json({ ok: true, filename: dl.filename, mimeType: dl.mimeType, sizeBytes: art.size_bytes });
          }
          return;
        }

        if (sub === "action" && method === "POST") {
          if (user && user.role === "viewer") {
            res.status(403).json({ error: "Forbidden: viewer role cannot mutate artifact lifecycle" });
            return;
          }
          const body = (req.body || {}) as Record<string, unknown>;
          const action = String(body.action ?? "");
          const actor = user?.id ?? "operator";
          try {
            if (action === "archive") {
              const updated = reg.archiveArtifact(artId, actor, typeof body.reason === "string" ? body.reason : undefined);
              res.json({ artifact: reg.sanitizeArtifactForApi(updated) });
              return;
            }
            if (action === "mark_invalid") {
              const updated = reg.markArtifactInvalid(artId, String(body.reason ?? "Marked invalid via API"), actor);
              res.json({ artifact: reg.sanitizeArtifactForApi(updated) });
              return;
            }
            if (action === "set_validation") {
              const status = String(body.validation_status ?? "");
              const updated = reg.setSemanticValidation(artId, status as any, actor, typeof body.note === "string" ? body.note : undefined);
              res.json({ artifact: reg.sanitizeArtifactForApi(updated) });
              return;
            }
            if (action === "set_approval") {
              const status = String(body.approval_status ?? "");
              const updated = reg.setApprovalStatus(artId, status as any, actor, typeof body.note === "string" ? body.note : undefined);
              res.json({ artifact: reg.sanitizeArtifactForApi(updated) });
              return;
            }
            if (action === "rollback") {
              const targetVersion = Number(body.target_version);
              const created = reg.rollbackArtifactVersion(art.job_id, art.logical_key, targetVersion, actor);
              res.status(201).json({ artifact: reg.sanitizeArtifactForApi(created) });
              return;
            }
            if (action === "delete") {
              const outcome = reg.deleteArtifactSafely(artId, actor, {
                allowReferenced: Boolean(body.allowReferenced),
                reason: typeof body.reason === "string" ? body.reason : undefined,
              });
              res.json(outcome);
              return;
            }
            res.status(400).json({ error: "action must be archive, mark_invalid, set_validation, set_approval, rollback, or delete" });
          } catch (err) {
            const status = (err as Error & { statusCode?: number }).statusCode ?? 422;
            res.status(status).json({ error: err instanceof Error ? err.message : String(err) });
          }
          return;
        }
      }

      // ── M6.5: Universal Knowledge Traceability (/api/m6/traceability/*) ───
      if (path === "/api/m6/traceability/overview" && method === "GET") {
        const { getSharedM65Engine, detectKnowledgeContradictions, M65_ENTITY_TYPES, M65_RELATION_TYPES } = await import("../m65/index.js");
        const engine = getSharedM65Engine({ db: this.db });
        const q = String((req.query as Record<string, unknown>)?.q ?? "").trim();
        const domain = String((req.query as Record<string, unknown>)?.domain ?? "").trim();
        const entities = engine.listEntities({ domain: domain || undefined, search: q || undefined });
        const relations = engine.listRelations();
        const sources = engine.listSources();
        const evidence = engine.listEvidence();
        const claims = engine.listClaims({ domain: domain || undefined, search: q || undefined });
        const mappings = q ? engine.searchTraceability(q).mappings : engine.listTraceMappings().slice(0, 200);
        const contradictions = detectKnowledgeContradictions({ entities, relations, claims, evidence });
        res.json({
          entityTypes: M65_ENTITY_TYPES,
          relationTypes: M65_RELATION_TYPES,
          entities,
          relations,
          sources,
          evidence,
          claims,
          mappings,
          contradictions,
        });
        return;
      }

      if (path === "/api/m6/traceability/claims" && method === "POST") {
        if (user && user.role === "viewer") {
          res.status(403).json({ error: "Forbidden: viewer role cannot register scientific claims" });
          return;
        }
        const { getSharedM65Engine } = await import("../m65/index.js");
        const engine = getSharedM65Engine({ db: this.db });
        const body = (req.body || {}) as Record<string, unknown>;
        try {
          const claim = engine.registerClaim({
            claim_text: String(body.claim_text ?? ""),
            canonical_concept: String(body.canonical_concept ?? ""),
            claim_type: String(body.claim_type ?? "fact") as any,
            domain: String(body.domain ?? "general"),
            critical: body.critical !== false,
            source_references: Array.isArray(body.source_references) ? body.source_references.map(String) : [],
            evidence_references: Array.isArray(body.evidence_references) ? body.evidence_references.map(String) : [],
            verification_status: typeof body.verification_status === "string" ? (body.verification_status as any) : "UNVERIFIED",
            limitations: Array.isArray(body.limitations) ? body.limitations.map(String) : [],
            actor: user?.id ?? "operator",
          });
          res.status(201).json({ claim });
        } catch (err) {
          res.status(400).json({ error: err instanceof Error ? err.message : String(err) });
        }
        return;
      }

      const m65ClaimMatch = path.match(/^\/api\/m6\/traceability\/claims\/([^/]+)(?:\/(version))?$/);
      if (m65ClaimMatch) {
        const claimId = decodeURIComponent(m65ClaimMatch[1]!);
        const sub = m65ClaimMatch[2];
        const { isValidSafeId } = await import("../m6/index.js");
        if (!isValidSafeId(claimId)) {
          res.status(400).json({ error: "Invalid claim ID format" });
          return;
        }
        const { getSharedM65Engine } = await import("../m65/index.js");
        const engine = getSharedM65Engine({ db: this.db });
        const claim = engine.getClaim(claimId);
        if (!claim) {
          res.status(404).json({ error: `Claim not found: ${claimId}` });
          return;
        }
        if (!sub && method === "GET") {
          res.json({
            claim,
            sources: claim.source_references.map((sid) => engine.getSource(sid)).filter(Boolean),
            evidence: engine.listEvidence().filter((e) => claim.evidence_references.includes(e.id)),
            mappings: engine.listTraceMappings({ source_entity_id: claimId }),
            versions: engine.getVersionHistory("CLAIM", claimId),
            impactPreview: engine.analyzeClaimChangeImpact(claimId, claim.version, claim.version + 1),
          });
          return;
        }
        if (sub === "version" && method === "POST") {
          if (user && user.role === "viewer") {
            res.status(403).json({ error: "Forbidden: viewer role cannot create claim revisions" });
            return;
          }
          const body = (req.body || {}) as Record<string, unknown>;
          try {
            const out = engine.updateClaimVersion(
              claimId,
              {
                claim_text: typeof body.claim_text === "string" ? body.claim_text : undefined,
                verification_status: typeof body.verification_status === "string" ? (body.verification_status as any) : undefined,
                limitations: Array.isArray(body.limitations) ? body.limitations.map(String) : undefined,
              },
              {
                reason: String(body.reason ?? "API claim revision"),
                actor: user?.id ?? "operator",
              }
            );
            res.json(out);
          } catch (err) {
            res.status(422).json({ error: err instanceof Error ? err.message : String(err) });
          }
          return;
        }
      }

      const m65JobMatch = path.match(/^\/api\/m6\/traceability\/jobs\/([^/]+)$/);
      if (m65JobMatch && method === "GET") {
        const jobId = decodeURIComponent(m65JobMatch[1]!);
        const { isValidSafeId } = await import("../m6/index.js");
        if (!isValidSafeId(jobId)) {
          res.status(400).json({ error: "Invalid job ID format" });
          return;
        }
        const { getSharedM65Engine } = await import("../m65/index.js");
        const engine = getSharedM65Engine({ db: this.db });
        const auth = engine.authorizeJobRead(user, jobId);
        if (!auth.allowed) {
          res.status(403).json({ error: auth.reason });
          return;
        }
        const report = engine.evaluateJobTraceability(jobId);
        const snapshot = engine.reconstructVideoKnowledgeState(jobId);
        res.json({ report, snapshot });
        return;
      }

      // ── M6.6: Multi-Job Autonomous Execution Engine (/api/m6/multijob/*) ──
      if (path === "/api/m6/multijob/overview" && method === "GET") {
        const { getSharedM66Engine } = await import("../m66/index.js");
        const engine = getSharedM66Engine({ db: this.db });
        const ownerFilter = user && user.role !== "admin" ? user.id : undefined;
        res.json({
          observability: engine.getObservabilitySnapshot(),
          jobs: engine.listJobContexts(ownerFilter ? { owner_id: ownerFilter } : undefined),
          batches: engine.listBatches(ownerFilter),
          schedulerDecisions: engine.listSchedulerDecisions(undefined, 80),
          allocations: engine.listAllocations(),
          failures: engine.listFailureRecords(),
        });
        return;
      }

      if (path === "/api/m6/multijob/jobs" && method === "POST") {
        if (user && user.role === "viewer") {
          res.status(403).json({ error: "Forbidden: viewer role cannot submit multi-job tasks" });
          return;
        }
        const { getSharedM66Engine } = await import("../m66/index.js");
        const engine = getSharedM66Engine({ db: this.db });
        const body = (req.body || {}) as Record<string, unknown>;
        try {
          const out = engine.submitJob({
            topic: String(body.topic ?? ""),
            language: body.language === "vi" ? "vi" : "en",
            orientation: body.orientation === "landscape_16x9" ? "landscape_16x9" : "vertical_9x16",
            priority: typeof body.priority === "string" ? (body.priority as any) : "normal",
            deadline_at: typeof body.deadline_at === "string" ? body.deadline_at : null,
            idempotency_key: typeof body.idempotency_key === "string" ? body.idempotency_key : undefined,
            run_media_render: Boolean(body.run_media_render ?? false),
            private_artifacts: Boolean(body.private_artifacts ?? false),
            owner_id: user?.id ?? "operator",
            tenant_id: typeof body.tenant_id === "string" ? body.tenant_id : "default",
          });
          res.status(out.deduplicated ? 200 : 201).json(out);
        } catch (err) {
          res.status(400).json({ error: err instanceof Error ? err.message : String(err) });
        }
        return;
      }

      if (path === "/api/m6/multijob/batches" && method === "POST") {
        if (user && user.role === "viewer") {
          res.status(403).json({ error: "Forbidden: viewer role cannot submit multi-job batches" });
          return;
        }
        const { getSharedM66Engine } = await import("../m66/index.js");
        const engine = getSharedM66Engine({ db: this.db });
        const body = (req.body || {}) as Record<string, unknown>;
        try {
          const batch = engine.submitBatch({
            name: typeof body.name === "string" ? body.name : undefined,
            owner_id: user?.id ?? "operator",
            tenant_id: typeof body.tenant_id === "string" ? body.tenant_id : "default",
            jobs: Array.isArray(body.jobs) ? (body.jobs as any[]) : [],
            scheduling_policy: typeof body.scheduling_policy === "string" ? (body.scheduling_policy as any) : undefined,
            concurrency_limit: typeof body.concurrency_limit === "number" ? body.concurrency_limit : undefined,
            failure_policy: typeof body.failure_policy === "string" ? (body.failure_policy as any) : undefined,
            strict_all_or_nothing: Boolean(body.strict_all_or_nothing ?? false),
          });
          res.status(201).json({ batch });
        } catch (err) {
          res.status(400).json({ error: err instanceof Error ? err.message : String(err) });
        }
        return;
      }

      const m66BatchMatch = path.match(/^\/api\/m6\/multijob\/batches\/([^/]+)(?:\/(action))?$/);
      if (m66BatchMatch) {
        const batchId = decodeURIComponent(m66BatchMatch[1]!);
        const sub = m66BatchMatch[2];
        const { isValidSafeId } = await import("../m6/index.js");
        if (!isValidSafeId(batchId)) {
          res.status(400).json({ error: "Invalid batch ID format" });
          return;
        }
        const { getSharedM66Engine } = await import("../m66/index.js");
        const engine = getSharedM66Engine({ db: this.db });
        const batch = engine.getBatch(batchId);
        if (!batch) {
          res.status(404).json({ error: `Batch not found: ${batchId}` });
          return;
        }
        if (user && user.role !== "admin" && batch.owner_id !== user.id) {
          res.status(403).json({ error: "Forbidden: cannot access another owner's batch" });
          return;
        }
        if (!sub && method === "GET") {
          res.json({ batch, jobs: engine.listJobContexts({ batch_id: batchId }) });
          return;
        }
        if (sub === "action" && method === "POST") {
          if (user && user.role === "viewer") {
            res.status(403).json({ error: "Forbidden: viewer role cannot control batches" });
            return;
          }
          const action = String((req.body as Record<string, unknown>)?.action ?? "");
          try {
            const actor = user?.id ?? "operator";
            const updated =
              action === "pause"
                ? engine.pauseBatch(batchId, actor)
                : action === "resume"
                  ? engine.resumeBatch(batchId, actor)
                  : action === "cancel"
                    ? engine.cancelBatch(batchId, actor)
                    : null;
            if (!updated) {
              res.status(400).json({ error: `Unsupported batch action: ${action}` });
              return;
            }
            res.json({ batch: updated });
          } catch (err) {
            res.status(400).json({ error: err instanceof Error ? err.message : String(err) });
          }
          return;
        }
      }

      const m66JobMatch = path.match(/^\/api\/m6\/multijob\/jobs\/([^/]+)(?:\/(action))?$/);
      if (m66JobMatch) {
        const jobId = decodeURIComponent(m66JobMatch[1]!);
        const sub = m66JobMatch[2];
        const { isValidSafeId } = await import("../m6/index.js");
        if (!isValidSafeId(jobId)) {
          res.status(400).json({ error: "Invalid job ID format" });
          return;
        }
        const { getSharedM66Engine } = await import("../m66/index.js");
        const engine = getSharedM66Engine({ db: this.db });
        const job = engine.getJobContext(jobId);
        if (!job) {
          res.status(404).json({ error: `Multi-job context not found: ${jobId}` });
          return;
        }
        if (user && user.role !== "admin" && job.owner_id !== user.id) {
          res.status(403).json({ error: "Forbidden: cannot access another owner's job" });
          return;
        }
        if (!sub && method === "GET") {
          const artifacts = engine.artifactRegistry ? engine.artifactRegistry.listArtifacts({ job_id: jobId }) : [];
          res.json({
            job,
            allocations: engine.listAllocations(jobId),
            attempts: engine.listNodeAttempts(jobId),
            decisions: engine.listSchedulerDecisions(jobId),
            failures: engine.listFailureRecords(jobId),
            artifacts,
          });
          return;
        }
        if (sub === "action" && method === "POST") {
          if (user && user.role === "viewer") {
            res.status(403).json({ error: "Forbidden: viewer role cannot control jobs" });
            return;
          }
          const action = String((req.body as Record<string, unknown>)?.action ?? "");
          try {
            const actor = user?.id ?? "operator";
            const expectedOwner = user && user.role !== "admin" ? user.id : undefined;
            const updated =
              action === "pause"
                ? engine.pauseJob(jobId, actor, expectedOwner)
                : action === "resume"
                  ? engine.resumeJob(jobId, actor, expectedOwner)
                  : action === "cancel"
                    ? engine.cancelJob(jobId, actor, expectedOwner)
                    : action === "retry"
                      ? engine.retryEligibleJob(jobId, actor, expectedOwner)
                      : null;
            if (!updated) {
              res.status(400).json({ error: `Unsupported job action: ${action}` });
              return;
            }
            res.json({ job: updated });
          } catch (err) {
            res.status(400).json({ error: err instanceof Error ? err.message : String(err) });
          }
          return;
        }
      }

      // ── M6.7: Universal Production Template & Workflow Intelligence (/api/m6/templates/v2/*) ──
      if (path === "/api/m6/templates/v2/overview" && method === "GET") {
        const { getSharedM67Engine } = await import("../m67/index.js");
        const engine = getSharedM67Engine({ db: this.db });
        const q = String((req.query as Record<string, unknown>)?.q ?? "").trim();
        const category = String((req.query as Record<string, unknown>)?.category ?? "").trim();
        const capability = String((req.query as Record<string, unknown>)?.capability ?? "").trim();
        const overview = engine.getOverview();
        const filtered =
          q || category || capability
            ? engine.listTemplates({
                search: q || undefined,
                category: (category || undefined) as any,
                capability_status: (capability || undefined) as any,
              })
            : null;
        res.json({
          ...overview,
          templates: filtered
            ? filtered.map((t) => ({
                template_id: t.template_id,
                name: t.name,
                version: t.version,
                state: t.state,
                capability_status: t.capability_status,
                category: t.category,
                supported_domains: t.supported_domains,
                supported_topics: t.supported_topics,
                component_ids: t.component_ids,
                known_limitations: t.metadata.known_limitations,
              }))
            : overview.templates,
        });
        return;
      }

      if (path === "/api/m6/templates/v2/plan" && method === "POST") {
        const { getSharedM67Engine } = await import("../m67/index.js");
        const engine = getSharedM67Engine({ db: this.db });
        const body = (req.body || {}) as Record<string, unknown>;
        const topic = String(body.topic ?? "").trim();
        if (!topic) {
          res.status(400).json({ error: "topic is required" });
          return;
        }
        try {
          const selection = engine.selectTemplate({
            topic,
            complexity: typeof body.complexity === "string" ? (body.complexity as any) : "intermediate",
            desired_duration_sec: typeof body.desired_duration_sec === "number" ? body.desired_duration_sec : 52,
            aspect_ratio: body.aspect_ratio === "landscape_16x9" ? "landscape_16x9" : "vertical_9x16",
          });
          const plan = engine.buildAdaptiveProductionPlan({
            topic,
            complexity: typeof body.complexity === "string" ? (body.complexity as any) : "intermediate",
            desired_duration_sec: typeof body.desired_duration_sec === "number" ? body.desired_duration_sec : 52,
            aspect_ratio: body.aspect_ratio === "landscape_16x9" ? "landscape_16x9" : "vertical_9x16",
          });
          res.json({ selection, plan });
        } catch (err) {
          res.status(400).json({ error: err instanceof Error ? err.message : String(err) });
        }
        return;
      }

      const m67TplMatch = path.match(/^\/api\/m6\/templates\/v2\/([^/]+)(?:\/(version|recommendations))?$/);
      if (m67TplMatch) {
        const templateId = decodeURIComponent(m67TplMatch[1]!);
        const sub = m67TplMatch[2];
        const { isValidSafeId } = await import("../m6/index.js");
        if (!isValidSafeId(templateId)) {
          res.status(400).json({ error: "Invalid template ID format" });
          return;
        }
        const { getSharedM67Engine, validateProductionTemplate } = await import("../m67/index.js");
        const engine = getSharedM67Engine({ db: this.db });
        const tpl = engine.getTemplate(templateId);
        if (!tpl) {
          res.status(404).json({ error: `Template not found: ${templateId}` });
          return;
        }
        if (!sub && method === "GET") {
          res.json({
            template: tpl,
            validation: validateProductionTemplate(tpl),
            versions: engine.getVersionHistory(templateId),
            performance: engine.getTemplatePerformance(templateId),
            executions: engine.listTemplateExecutions({ template_id: templateId, limit: 30 }),
            recommendations: engine.listRecommendations(templateId),
          });
          return;
        }
        if (sub === "version" && method === "POST") {
          if (user && user.role === "viewer") {
            res.status(403).json({ error: "Forbidden: viewer role cannot version templates" });
            return;
          }
          const body = (req.body || {}) as Record<string, unknown>;
          try {
            const created = engine.createNewVersion(
              templateId,
              String(body.new_version ?? ""),
              {
                description: typeof body.description === "string" ? body.description : undefined,
                component_ids: Array.isArray(body.component_ids) ? (body.component_ids as any[]) : undefined,
              },
              {
                reason: String(body.reason ?? "API template version update"),
                actor: user?.id ?? "operator",
                activate: body.activate !== false,
              }
            );
            res.status(201).json({ template: created });
          } catch (err) {
            res.status(400).json({ error: err instanceof Error ? err.message : String(err) });
          }
          return;
        }
        if (sub === "recommendations" && method === "POST") {
          if (user && user.role === "viewer") {
            res.status(403).json({ error: "Forbidden: viewer role cannot generate recommendations" });
            return;
          }
          const recommendations = engine.generateRecommendations(templateId);
          res.status(201).json({ recommendations });
          return;
        }
      }

      // ── M6.7.1: Unified M4 × M6 Create Pipeline (/api/create/*) ──────────
      if (path === "/api/create/capabilities" && method === "GET") {
        const { getSharedM671Service } = await import("../m671/index.js");
        const svc = getSharedM671Service({ db: this.db });
        res.json(svc.getCapabilities());
        return;
      }

      if (path === "/api/create/plan" && method === "POST") {
        const { getSharedM671Service } = await import("../m671/index.js");
        const svc = getSharedM671Service({ db: this.db });
        const preview = svc.previewPlan(req.body || {});
        res.status(preview.valid ? 200 : 400).json(preview);
        return;
      }

      if (path === "/api/create/jobs" && method === "GET") {
        const { getSharedM671Service } = await import("../m671/index.js");
        const svc = getSharedM671Service({ db: this.db });
        const limit = finiteOr(req.query?.limit, 30);
        res.json({ jobs: svc.listJobsAuthorized(user, limit) });
        return;
      }

      if (path === "/api/create/jobs" && method === "POST") {
        const { getSharedM671Service } = await import("../m671/index.js");
        const svc = getSharedM671Service({ db: this.db });
        const body = (req.body || {}) as Record<string, unknown>;
        const out = await svc.submitCreateJob({
          rawInput: body,
          user,
          awaitCompletion: body.awaitCompletion === true,
        });
        if (!out.ok && !out.job) {
          res.status(out.httpStatus).json({
            error: out.errors?.[0]?.message ?? "Create job request failed",
            errors: out.errors ?? [],
          });
          return;
        }
        res.status(out.httpStatus).json({
          deduplicated: out.deduplicated,
          job: out.job,
          errors: out.errors,
        });
        return;
      }

      const createJobMatch = path.match(
        /^\/api\/create\/jobs\/([^/]+)(?:\/(action|video|download))?$/
      );
      if (createJobMatch) {
        const { getSharedM671Service } = await import("../m671/index.js");
        const svc = getSharedM671Service({ db: this.db });
        let createJobId = "";
        try {
          createJobId = decodeURIComponent(createJobMatch[1]!);
        } catch {
          res.status(400).json({ error: "Invalid URL-encoded createJobId" });
          return;
        }
        const sub = createJobMatch[2];

        if (!sub && method === "GET") {
          const found = svc.getJobAuthorized(createJobId, user);
          if (!found.ok) {
            res.status(found.status).json({ error: found.error });
            return;
          }
          res.json({ job: found.job });
          return;
        }

        if (sub === "action" && method === "POST") {
          const body = (req.body || {}) as Record<string, unknown>;
          const action = String(body.action ?? "") as
            | "pause"
            | "resume"
            | "cancel"
            | "retry"
            | "retry_stage";
          const result = await svc.performAction({
            createJobId,
            action,
            stageId: typeof body.stageId === "string" ? body.stageId : undefined,
            user,
            awaitCompletion: body.awaitCompletion === true,
          });
          if (!result.ok) {
            res.status(result.status).json({ error: result.error });
            return;
          }
          res.json({ job: result.job });
          return;
        }

        if ((sub === "video" || sub === "download") && method === "GET") {
          const fileInfo = svc.getAuthorizedVideoFile(createJobId, user);
          if (!fileInfo.ok) {
            res.status(fileInfo.status).json({ error: fileInfo.error });
            return;
          }
          if (typeof res.sendFile === "function") {
            res.sendFile(fileInfo.filePath, "video/mp4");
          } else {
            res.json({
              filePath: fileInfo.filePath,
              filename: fileInfo.filename,
              sha256: fileInfo.sha256,
              sizeBytes: fileInfo.sizeBytes,
            });
          }
          return;
        }
      }

      // ── M6.8 Universal Observability & Autonomous Recovery API ─────────────
      if (path === "/api/m6/observability/overview" && method === "GET") {
        const { getSharedM68Service } = await import("../m68/index.js");
        const m68 = getSharedM68Service();
        const q = req.query ?? {};
        const forceRefresh = q.refresh === "1" || q.refresh === "true";
        res.json(m68.getOperationsOverview({ forceHealthRefresh: forceRefresh }));
        return;
      }

      if (path === "/api/m6/observability/health" && method === "GET") {
        const { getSharedM68Service } = await import("../m68/index.js");
        const m68 = getSharedM68Service();
        const q = req.query ?? {};
        const forceRefresh = q.refresh === "1" || q.refresh === "true";
        res.json(m68.health.checkAll({ forceRefresh }));
        return;
      }

      if (path === "/api/m6/observability/metrics" && method === "GET") {
        const { getSharedM68Service } = await import("../m68/index.js");
        const m68 = getSharedM68Service();
        const q = req.query ?? {};
        const { resources, pressure } = m68.evaluatePressureNow();
        res.json({
          resources,
          pressure,
          historical: m68.metrics.queryMetrics({
            category: q.category ? (String(q.category) as any) : undefined,
            job_id: q.jobId ? String(q.jobId) : undefined,
            since: q.since ? String(q.since) : undefined,
            limit: q.limit ? Number(q.limit) : 100,
          }),
          m4_production: m68.metrics.listRecentM4ProductionMetrics(30),
        });
        return;
      }

      if (path === "/api/m6/observability/traces" && method === "GET") {
        const { getSharedM68Service } = await import("../m68/index.js");
        const m68 = getSharedM68Service();
        const q = req.query ?? {};
        if (q.traceId) {
          const trace = m68.telemetry.getTrace(String(q.traceId));
          if (!trace) {
            res.status(404).json({ error: "Trace not found" });
            return;
          }
          res.json({ trace });
          return;
        }
        if (q.jobId) {
          const trace = m68.telemetry.getTraceForJob(String(q.jobId));
          res.json({ trace });
          return;
        }
        res.json({ traces: m68.telemetry.listRecentTraces(Number(q.limit || 25)) });
        return;
      }

      if (path === "/api/m6/observability/logs" && method === "GET") {
        const { getSharedM68Service } = await import("../m68/index.js");
        const m68 = getSharedM68Service();
        const q = req.query ?? {};
        const logs = m68.telemetry.searchLogs({
          level: q.level ? (String(q.level) as any) : undefined,
          job_id: q.jobId ? String(q.jobId) : undefined,
          workflow_id: q.workflowId ? String(q.workflowId) : undefined,
          node_id: q.nodeId ? String(q.nodeId) : undefined,
          worker_id: q.workerId ? String(q.workerId) : undefined,
          artifact_id: q.artifactId ? String(q.artifactId) : undefined,
          trace_id: q.traceId ? String(q.traceId) : undefined,
          component: q.component ? String(q.component) : undefined,
          error_category: q.errorCategory ? String(q.errorCategory) : undefined,
          since: q.since ? String(q.since) : undefined,
          until: q.until ? String(q.until) : undefined,
          query: q.q ? String(q.q) : undefined,
          limit: q.limit ? Number(q.limit) : 100,
        });
        res.json({ logs });
        return;
      }

      if (path === "/api/m6/observability/incidents" && method === "GET") {
        const { getSharedM68Service } = await import("../m68/index.js");
        const m68 = getSharedM68Service();
        const q = req.query ?? {};
        res.json({
          incidents: m68.incidentRca.listIncidents({
            severity: q.severity ? (String(q.severity) as any) : undefined,
            status: q.status ? (String(q.status) as any) : undefined,
            category: q.category ? (String(q.category) as any) : undefined,
            job_id: q.jobId ? String(q.jobId) : undefined,
            limit: q.limit ? Number(q.limit) : 50,
          }),
          diagnoses: m68.incidentRca.listDiagnoses(50),
        });
        return;
      }

      const incTransMatch = path.match(/^\/api\/m6\/observability\/incidents\/([^/]+)\/transition$/);
      if (incTransMatch && method === "POST") {
        if (user && user.role === "viewer") {
          res.status(403).json({ error: "Forbidden: viewer role cannot transition incidents" });
          return;
        }
        const { getSharedM68Service } = await import("../m68/index.js");
        const m68 = getSharedM68Service();
        const incId = decodeURIComponent(incTransMatch[1]!);
        const body = (req.body || {}) as Record<string, unknown>;
        try {
          const updated = m68.incidentRca.transitionIncident(
            incId,
            String(body.status ?? "TRIAGED") as any,
            {
              confirmed_cause: typeof body.confirmed_cause === "string" ? body.confirmed_cause : undefined,
              mitigation: typeof body.mitigation === "string" ? body.mitigation : undefined,
              recovery_action: typeof body.recovery_action === "string" ? body.recovery_action : undefined,
              resolution_evidence: typeof body.resolution_evidence === "string" ? body.resolution_evidence : undefined,
              evidence_note: typeof body.evidence_note === "string" ? body.evidence_note : undefined,
            }
          );
          res.json({ incident: updated });
        } catch (err) {
          res.status(400).json({ error: err instanceof Error ? err.message : String(err) });
        }
        return;
      }

      if (path === "/api/m6/observability/recovery" && method === "GET") {
        const { getSharedM68Service } = await import("../m68/index.js");
        const m68 = getSharedM68Service();
        const q = req.query ?? {};
        res.json({
          recovery_history: m68.recovery.listRecoveryRuns({
            job_id: q.jobId ? String(q.jobId) : undefined,
            limit: q.limit ? Number(q.limit) : 50,
          }),
          policy: m68.recovery.policy,
        });
        return;
      }

      const obsJobMatch = path.match(/^\/api\/m6\/observability\/jobs\/([^/]+)$/);
      if (obsJobMatch && method === "GET") {
        const { getSharedM671Service } = await import("../m671/index.js");
        const svc = getSharedM671Service({ db: this.db });
        const jobId = decodeURIComponent(obsJobMatch[1]!);
        const found = svc.getJobAuthorized(jobId, user);
        if (!found.ok) {
          res.status(found.status).json({ error: found.error });
          return;
        }
        res.json({
          observability: svc.observability.getJobObservability(found.job.create_job_id, found.job.m6_job_id),
        });
        return;
      }

      if (path === "/api/pipeline/create-preview" && method === "GET") {
        const { previewCreateVoiceover } = await import("../content/createPreview.js");
        const { loadPriorProductions } = await import("../content/priorProductions.js");
        const priors = loadPriorProductions(this.db);
        const preview = previewCreateVoiceover({
          topic: String(req.query?.topic || ""),
          brandId: String(req.query?.brandId || ""),
          nicheId: req.query?.nicheId != null ? String(req.query.nicheId) : null,
          hookStyle: String(req.query?.hookStyle || ""),
          scriptTemplateId: String(req.query?.scriptTemplateId || ""),
          language: String(req.query?.language || "vi"),
          priorTopics: priors.map((row) => row.topic),
          priorScripts: priors.map((row) => row.script).filter(Boolean),
        });
        res.json(preview);
        return;
      }

      if (path === "/api/pipeline/free-produce" && method === "POST") {
        const language = String(req.body?.language || "vi");
        const {
          buildBrandStyleHint,
          resolveBrandTopic,
          readBrandPreference,
        } = await import("../content/brands/index.js");
        const pref = readBrandPreference();
        const brandId = String(req.body?.brandId || pref.brandId || "").trim() || undefined;
        const nicheId =
          req.body?.nicheId != null
            ? String(req.body.nicheId || "").trim() || null
            : pref.nicheId;
        const hookStyle =
          req.body?.hookStyle != null
            ? String(req.body.hookStyle || "").trim() || null
            : pref.hookStyle;
        const scriptTemplateId =
          req.body?.scriptTemplateId != null
            ? String(req.body.scriptTemplateId || "").trim() || null
            : pref.scriptTemplateId;
        let topic = String(req.body?.topic || "").trim();
        let topicAutoPicked = false;
        if (!topic) {
          const fromBrand = resolveBrandTopic({
            brandId,
            nicheId: nicheId || undefined,
          });
          if (fromBrand) {
            topic = fromBrand;
            topicAutoPicked = true;
          } else {
            // Hands-off: scheduler picks next free topic — no human prompt required
            const { dailyQuotaScheduler } = await import("../scheduler/dailyQuotaScheduler.js");
            topic = dailyQuotaScheduler.pickTopic();
            topicAutoPicked = true;
          }
        }
        let topicRedirectedFrom: string | undefined;
        try {
          const { loadPriorProductions, pickFreshTopic, topicTooClose } = await import(
            "../content/priorProductions.js"
          );
          const { brandTopicCandidates } = await import("../content/brands/registry.js");
          const priors = loadPriorProductions(getDb());
          const priorTopics = priors.map((row) => row.topic);
        // Only rotate away from prior topics when the topic was auto-picked (hands-off),
        // never silently hijack a topic explicitly entered or selected by the user.
        if (topicAutoPicked && (!topic || topicTooClose(topic, priorTopics))) {
            const fresh = pickFreshTopic(
              brandTopicCandidates({ brandId, nicheId }),
              priorTopics
            );
            if (fresh && fresh !== topic) {
              topicRedirectedFrom = topic || undefined;
              topic = fresh;
              topicAutoPicked = true;
            }
          }
        } catch (e) {
          logger.warn("Fresh-topic lookup skipped", {
            error: e instanceof Error ? e.message : String(e),
          });
        }
        const brandStyleHint = buildBrandStyleHint({
          brandId,
          nicheId: nicheId || undefined,
          hookStyle: hookStyle || undefined,
          scriptTemplateId: scriptTemplateId || undefined,
        });
        const clientStyleHint = String(req.body?.styleHint || "").trim();
        const gradeNum = Math.round(Number(req.body?.gradeLevel));
        const gradeLevel =
          Number.isFinite(gradeNum) && gradeNum >= 6 && gradeNum <= 12 ? gradeNum : undefined;
        const gradeStyleHint =
          gradeLevel == null
            ? ""
            : language.startsWith("en")
              ? `audience: Vietnamese secondary school grade ${gradeLevel}; clear educational board; age-appropriate pacing`
              : `đối tượng: học sinh phổ thông Việt Nam lớp ${gradeLevel}; bảng giáo dục rõ; nhịp phù hợp lứa tuổi`;
        const styleHint = [brandStyleHint, gradeStyleHint, clientStyleHint]
          .filter((s) => s && s.trim())
          .join("; ");
        const { pickDurationTargetFromBody } = await import("../pipeline/durationIntegrity.js");
        const durationTargetSec = pickDurationTargetFromBody(
          (req.body || {}) as Record<string, unknown>
        );
        const { FreeProductionPipeline, resolveFreeProduceMode } = await import(
          "../pipeline/freeProductionPipeline.js"
        );
        const pipeline = new FreeProductionPipeline();
        const owner = user?.id || "free-pipeline";
        const produceMode = resolveFreeProduceMode(
          req.body?.mode != null ? String(req.body.mode) : "cinematic"
        );
        // Default async — sync HTTP waits 3–5+ phút and browsers/proxies time out.
        // Pass async:false for callers that need the full result body.
        const wantAsync = req.body?.async !== false;
        try {
          if (wantAsync) {
            const accepted = await pipeline.produceAsync({
              topic,
              topicAutoPicked,
              language,
              userId: owner,
              mode: produceMode,
              styleHint,
              sceneCount: req.body?.sceneCount,
              durationTargetSec,
              preferPollinations: req.body?.preferPollinations !== false,
              virtualStudioMode: req.body?.virtualStudioMode,
              enableContentStrategy: !!req.body?.enableContentStrategy,
              strategyResearchDepth:
                req.body?.strategyResearchDepth === "QUICK" ||
                req.body?.strategyResearchDepth === "DEEP" ||
                req.body?.strategyResearchDepth === "STANDARD"
                  ? req.body.strategyResearchDepth
                  : undefined,
              enableContinuity: !!req.body?.enableContinuity,
              continuityPackageId: req.body?.continuityPackageId
                ? String(req.body.continuityPackageId)
                : undefined,
              enableCinematic:
                produceMode === "cinematic"
                  ? req.body?.enableCinematic !== false
                  : !!req.body?.enableCinematic,
              cinematicPreset:
                req.body?.cinematicPreset === "PREVIEW" ||
                req.body?.cinematicPreset === "STANDARD" ||
                req.body?.cinematicPreset === "CINEMATIC" ||
                req.body?.cinematicPreset === "MAXIMUM"
                  ? req.body.cinematicPreset
                  : produceMode === "cinematic"
                    ? "CINEMATIC"
                    : undefined,
              cinematicPackageId: req.body?.cinematicPackageId
                ? String(req.body.cinematicPackageId)
                : undefined,
              enableAdaptiveLearning: !!req.body?.enableAdaptiveLearning,
              learningMode:
                req.body?.learningMode === "RECOMMEND" ||
                req.body?.learningMode === "GUARDED" ||
                req.body?.learningMode === "OBSERVE"
                  ? req.body.learningMode
                  : undefined,
              learningPackageId: req.body?.learningPackageId
                ? String(req.body.learningPackageId)
                : undefined,
              enableAutonomousStudio: !!req.body?.enableAutonomousStudio,
              studioMode:
                req.body?.studioMode === "MANUAL" ||
                req.body?.studioMode === "ASSISTED" ||
                req.body?.studioMode === "AUTONOMOUS"
                  ? req.body.studioMode
                  : undefined,
              studioProductionId: req.body?.studioProductionId
                ? String(req.body.studioProductionId)
                : undefined,
            });
            res.status(202).json({
              ...accepted,
              topic,
              topicAutoPicked,
              topicRedirectedFrom: topicRedirectedFrom || null,
              brandId: brandId || null,
              nicheId: nicheId || null,
              hookStyle: hookStyle || null,
              scriptTemplateId: scriptTemplateId || null,
              styleHint,
              auto: true,
            });
            return;
          }
          const result = await pipeline.produce({
            topic,
            topicAutoPicked,
            language,
            userId: owner,
            mode: produceMode,
            styleHint,
            sceneCount: req.body?.sceneCount,
            durationTargetSec,
            preferPollinations: req.body?.preferPollinations !== false,
            virtualStudioMode: req.body?.virtualStudioMode,
            enableContentStrategy: !!req.body?.enableContentStrategy,
            strategyResearchDepth:
              req.body?.strategyResearchDepth === "QUICK" ||
              req.body?.strategyResearchDepth === "DEEP" ||
              req.body?.strategyResearchDepth === "STANDARD"
                ? req.body.strategyResearchDepth
                : undefined,
            enableContinuity: !!req.body?.enableContinuity,
            continuityPackageId: req.body?.continuityPackageId
              ? String(req.body.continuityPackageId)
              : undefined,
            enableCinematic:
              produceMode === "cinematic"
                ? req.body?.enableCinematic !== false
                : !!req.body?.enableCinematic,
            cinematicPreset:
              req.body?.cinematicPreset === "PREVIEW" ||
              req.body?.cinematicPreset === "STANDARD" ||
              req.body?.cinematicPreset === "CINEMATIC" ||
              req.body?.cinematicPreset === "MAXIMUM"
                ? req.body.cinematicPreset
                : produceMode === "cinematic"
                  ? "CINEMATIC"
                  : undefined,
            cinematicPackageId: req.body?.cinematicPackageId
              ? String(req.body.cinematicPackageId)
              : undefined,
            enableAdaptiveLearning: !!req.body?.enableAdaptiveLearning,
            learningMode:
              req.body?.learningMode === "RECOMMEND" ||
              req.body?.learningMode === "GUARDED" ||
              req.body?.learningMode === "OBSERVE"
                ? req.body.learningMode
                : undefined,
            learningPackageId: req.body?.learningPackageId
              ? String(req.body.learningPackageId)
              : undefined,
            enableAutonomousStudio: !!req.body?.enableAutonomousStudio,
            studioMode:
              req.body?.studioMode === "MANUAL" ||
              req.body?.studioMode === "ASSISTED" ||
              req.body?.studioMode === "AUTONOMOUS"
                ? req.body.studioMode
                : undefined,
            studioProductionId: req.body?.studioProductionId
              ? String(req.body.studioProductionId)
              : undefined,
          });
          res.status(201).json({
            ...result,
            topic,
            topicAutoPicked,
            topicRedirectedFrom: topicRedirectedFrom || null,
            brandId: brandId || null,
            nicheId: nicheId || null,
            hookStyle: hookStyle || null,
            scriptTemplateId: scriptTemplateId || null,
            styleHint,
            auto: true,
            note: "Free 9-agent pipeline (executePipeline freeOnlyLive); no TikTok publish",
          });
        } catch (e) {
          const msg = e instanceof Error ? e.message : String(e);
          if (/paused|target reached|Missing ready/i.test(msg)) {
            res.status(409).json({ error: msg });
            return;
          }
          throw e;
        }
        return;
      }

      // One-shot auto batch (hands-off daily produce)
      if (path === "/api/scheduler/daily/run" && method === "POST") {
        const count = Math.min(Math.max(finiteOr(req.body?.count, 1), 1), 5);
        const language = String(req.body?.language || "vi");
        const { dailyQuotaScheduler } = await import("../scheduler/dailyQuotaScheduler.js");
        try {
          const result = await dailyQuotaScheduler.runBatch(count, language);
          res.status(result.produced.length ? 201 : 409).json({
            ...result,
            auto: true,
            note: "Scheduler auto-picked topics → FreeProduction → 9-agent freeOnlyLive",
          });
        } catch (e) {
          const msg = e instanceof Error ? e.message : String(e);
          if (/paused|target reached|Missing ready|exhausted|429/i.test(msg)) {
            res.status(409).json({ error: msg });
            return;
          }
          throw e;
        }
        return;
      }

      // Settings - budgets
      if (path === "/api/settings/budgets" && method === "GET") {
        const rows = this.db
          .prepare("SELECT * FROM budget_policies ORDER BY created_at DESC")
          .all() as Array<Record<string, unknown>>;
        res.json(
          rows.map((r) => {
            const lim = r.limit_cents;
            const warn = r.warning_threshold;
            return {
              ...r,
              limit_cents:
                typeof lim === "number" && Number.isFinite(lim) && lim >= 0 ? lim : null,
              warning_threshold:
                typeof warn === "number" && Number.isFinite(warn) ? warn : null,
            };
          })
        );
        return;
      }

      // Brand packs — list + detail (no render)
      if (path === "/api/brands" && method === "GET") {
        const { listBrandSummaries } = await import("../content/brands/index.js");
        res.json({ brands: listBrandSummaries() });
        return;
      }

      if (path.startsWith("/api/brands/") && method === "GET") {
        const id = decodeURIComponent(path.replace("/api/brands/", "").split("/")[0] || "");
        const { getBrandPack } = await import("../content/brands/index.js");
        const pack = getBrandPack(id);
        if (!pack) {
          res.status(404).json({ error: `Unknown brand: ${id}` });
          return;
        }
        res.json({ brand: pack });
        return;
      }

      // Default brand / niche / hook / template preference (Create + Settings)
      if (path === "/api/settings/brand" && method === "GET") {
        const { readBrandPreference, getBrandPack } = await import("../content/brands/index.js");
        const preference = readBrandPreference();
        const brand = getBrandPack(preference.brandId);
        res.json({ preference, brand: brand || null });
        return;
      }

      if (path === "/api/settings/brand" && (method === "PUT" || method === "POST")) {
        const { writeBrandPreference, getBrandPack } = await import("../content/brands/index.js");
        try {
          const preference = writeBrandPreference({
            brandId: req.body?.brandId,
            nicheId: req.body?.nicheId,
            hookStyle: req.body?.hookStyle,
            scriptTemplateId: req.body?.scriptTemplateId,
          });
          res.json({ preference, brand: getBrandPack(preference.brandId) });
        } catch (e) {
          res.status(400).json({ error: e instanceof Error ? e.message : String(e) });
        }
        return;
      }

      // Visual Intelligence — asset cache / providers / scene plan preview / quality thresholds
      if (path === "/api/visual/status" && method === "GET") {
        const { VisualIntelligenceEngine } = await import("../visual/visualEngine.js");
        const { VISUAL_SCORE_PASS } = await import("../visual/types.js");
        const { isPexelsConfigured } = await import("../providers/adapters/pexelsAdapter.js");
        const { isPixabayConfigured } = await import("../providers/adapters/pixabayAdapter.js");
        const engine = new VisualIntelligenceEngine();
        const cacheStats = engine.getCache().stats();
        const recent = engine.getCache().list(20);
        const stockReady = isPexelsConfigured() || isPixabayConfigured();
        const stockN = recent.filter((e) => e.provider === "pexels" || e.provider === "pixabay").length;
        const svgN = recent.filter((e) => e.provider === "local_svg" || e.kind === "svg").length;
        res.json({
          visualScorePass: VISUAL_SCORE_PASS,
          solidColorIsDefault: false,
          providers: {
            pexels: { configured: isPexelsConfigured(), license: "Pexels License", docs: "https://www.pexels.com/api/" },
            pixabay: {
              configured: isPixabayConfigured(),
              license: "Pixabay Content License",
              docs: "https://pixabay.com/api/docs/",
            },
            freellmapi: { configured: !!process.env.FREELLM_API_KEY, license: "upstream ToS" },
            local_svg: { configured: true, license: "Generated locally" },
            ffmpeg_local: { configured: true, license: "FFmpeg LGPL/GPL — last-resort stills only" },
          },
          cache: cacheStats,
          recentAssets: recent.map((e) => ({
            provider: e.provider,
            kind: e.kind,
            bytes: e.bytes,
            createdAt: e.createdAt,
            attribution: e.attribution
              ? { author: e.attribution.author, license: e.attribution.license, sourceUrl: e.attribution.sourceUrl }
              : null,
          })),
          qualityRepair: {
            milestone: "M15.1",
            stockConfigured: stockReady,
            recentStockAssets: stockN,
            recentSvgAssets: svgN,
            stockPreferredOverSvg: true,
            allSvgFailsGate: true,
            transitionsSafe: ["fade"],
            finalMp4Gate: true,
            englishStockQueries: true,
          },
          features: {
            kenBurns: true,
            transitions: ["fade"],
            overlays: true,
            safeZones: true,
            voiceSubSync: true,
            finalMp4Gate: true,
          },
        });
        return;
      }

      // Audio Intelligence — providers / voice plan / quality thresholds
      if (path === "/api/audio/status" && method === "GET") {
        const { AUDIO_SCORE_PASS } = await import("../audio/types.js");
        const {
          edgeTtsHealth,
          listVietnameseEdgeVoices,
          getEdgeTtsCircuitSnapshot,
          isEdgeTtsCircuitOpen,
        } = await import("../providers/adapters/edgeTtsAdapter.js");
        const { isFreeLlmConfigured, freeLlmListModels } = await import(
          "../providers/adapters/freeLlmApiAdapter.js"
        );
        const { isEpidemicConfigured } = await import("../audio/epidemicMcp.js");
        const edge = await edgeTtsHealth();
        const circuit = getEdgeTtsCircuitSnapshot();
        const viVoices = edge.ok && !isEdgeTtsCircuitOpen() ? await listVietnameseEdgeVoices() : [];
        let freeLlmSpeech = { configured: isFreeLlmConfigured(), modelsHint: [] as string[] };
        if (isFreeLlmConfigured()) {
          const models = await freeLlmListModels(true);
          freeLlmSpeech.modelsHint = (models.models || [])
            .map((m) => m.id)
            .filter((id) => /audio|speech|tts|omni|music/i.test(id))
            .slice(0, 12);
        }
        const epidemicConfigured = isEpidemicConfigured();
        const epidemicMusicOff =
          String(process.env.EPIDEMIC_MUSIC || "1").trim().toLowerCase() === "0" ||
          String(process.env.EPIDEMIC_MUSIC || "").trim().toLowerCase() === "false";
        const epidemicAllowPreview = !["0", "false", "no"].includes(
          String(process.env.EPIDEMIC_ALLOW_PREVIEW ?? "1").trim().toLowerCase()
        );
        res.json({
          audioScorePass: AUDIO_SCORE_PASS,
          ttsCircuit: circuit,
          features: {
            voiceSelectionByContent: true,
            pacingPauses: true,
            pronunciationExpansion: true,
            wordTimestamps: true,
            moodMusic: true,
            ducking: true,
            loudnorm: true,
            limiter: true,
            subtitleSyncGates: true,
            epidemicMusic: epidemicConfigured && !epidemicMusicOff,
          },
          providers: {
            edge_tts: {
              configured: edge.ok,
              circuitOpen: circuit.open,
              circuit: circuit,
              error: circuit.open
                ? `circuit open until ${circuit.openUntil} (${circuit.reason || "unknown"})`
                : edge.error,
              vietnameseVoices: viVoices,
              license: "Microsoft Edge read-aloud via edge-tts — verify ToS before commercial publish",
            },
            freellmapi: {
              configured: freeLlmSpeech.configured,
              audioRelatedModels: freeLlmSpeech.modelsHint,
              endpoint: "/v1/audio/speech",
              license: "Upstream FreeLLM TTS ToS",
            },
            sapi_tts: {
              configured: process.platform === "win32",
              license: "Windows SAPI local",
            },
            epidemic_sound: {
              configured: epidemicConfigured,
              enabled: !epidemicMusicOff,
              allowPreview: epidemicAllowPreview,
              role: "primary epic BGM for music_only (MCP SearchRecordings → DownloadRecording or LQ preview)",
              docs: "https://www.epidemicsound.com/account/api-keys",
              keyFile: "server/data/.epidemic_mcp_api_key",
              license:
                "Epidemic Sound MCP — HQ needs subscription DownloadRecording; LQ preview is not claimed commercialUse",
            },
            ffmpeg_local: {
              configured: true,
              role: "mood BGM/SFX lavfi beds — fallback after Epidemic / local music",
              license: "Generated locally",
            },
            elevenlabs: {
              configured: false,
              blockedUnderFreeOnly: true,
              note: "Paid/trial — never auto-selected under COST_MODE=free_only",
            },
          },
          discoveredFreeLlmAudio: {
            note: "Models matching audio/speech/tts/omni/music from ready list — speech uses /audio/speech; chat-only models are not claimed as TTS",
            models: freeLlmSpeech.modelsHint,
          },
        });
        return;
      }

      if (path === "/api/audio/plan" && method === "POST") {
        const { planVoice } = await import("../audio/voicePlanner.js");
        const topic = String(req.body?.topic || "demo").trim();
        const script = String(req.body?.script || topic).trim();
        const language = String(req.body?.language || "vi");
        const plan = planVoice({
          topic,
          script,
          language,
          styleHint: req.body?.styleHint,
          category: req.body?.category,
        });
        res.json({ topic, language, plan, note: "Preview only — no TTS network call" });
        return;
      }

      if (path === "/api/visual/plan" && method === "POST") {
        const { planAllScenes } = await import("../visual/sceneVisualPlanner.js");
        const topic = String(req.body?.topic || "demo topic").trim();
        const language = String(req.body?.language || "vi");
        const scenesIn = Array.isArray(req.body?.scenes)
          ? req.body.scenes
          : [
              { text: topic, role: "hook" },
              { text: `${topic} detail`, role: "visual" },
              { text: "CTA follow", role: "cta" },
            ];
        const plans = planAllScenes(
          scenesIn.map((s: { text?: string; role?: string }, i: number) => ({
            text: String(s?.text || `scene ${i + 1}`),
            role: String(s?.role || (i === 0 ? "hook" : i === scenesIn.length - 1 ? "cta" : "visual")),
          })),
          topic,
          { language, styleHint: req.body?.styleHint }
        );
        res.json({ topic, language, plans, note: "Preview only — no network fetch" });
        return;
      }

      // Content Intelligence — topic/scripts/hooks/scores/history
      if (path === "/api/content/status" && method === "GET") {
        const { CONTENT_SCORE_PASS } = await import("../content/types.js");
        const { SCORE_DISCLAIMER } = await import("../content/contentScore.js");
        const outRoot = nodePath.resolve(process.cwd(), "outputs", "free");
        const history: Array<{ jobId: string; topic?: string; contentPassed?: boolean; overall?: number }> = [];
        if (fs.existsSync(outRoot)) {
          for (const dir of fs.readdirSync(outRoot).slice(-40)) {
            const reportPath = nodePath.join(outRoot, dir, "content_report.json");
            if (!fs.existsSync(reportPath)) continue;
            try {
              const r = JSON.parse(fs.readFileSync(reportPath, "utf8")) as {
                jobId?: string;
                selectedTopic?: { title?: string };
                contentPassed?: boolean;
                scores?: { overall?: number };
              };
              const overallRaw = r.scores?.overall;
              history.push({
                jobId: r.jobId || dir,
                topic: r.selectedTopic?.title,
                contentPassed: r.contentPassed,
                overall:
                  typeof overallRaw === "number" && Number.isFinite(overallRaw)
                    ? overallRaw
                    : undefined,
              });
            } catch {
              /* skip */
            }
          }
        }
        res.json({
          contentScorePass: CONTENT_SCORE_PASS,
          disclaimer: SCORE_DISCLAIMER,
          features: {
            topicIntelligence: true,
            multiScriptAbc: true,
            hookEngine: true,
            storyArchitect: true,
            retentionEngine: true,
            factChecking: true,
            qualityGate: true,
            vietnamese: true,
            noFabricatedTrends: true,
            scoresNotViewPredictors: true,
            listCoverageGate: true,
            ctaDedupe: true,
            safeTopicLabels: true,
          },
          qualityRepair: {
            milestone: "M15.1",
            listCoverageGate: true,
            brokenHookTruncationGate: true,
            duplicatedCtaGate: true,
          },
          history: history.slice(-20).reverse(),
        });
        return;
      }

      if (path === "/api/content/plan" && method === "POST") {
        const { ContentIntelligenceEngine } = await import("../content/contentEngine.js");
        const {
          buildBrandStyleHint,
          resolveBrandTopic,
          readBrandPreference,
        } = await import("../content/brands/index.js");
        const pref = readBrandPreference();
        const brandId = String(req.body?.brandId || pref.brandId || "").trim() || undefined;
        const nicheId =
          req.body?.nicheId != null
            ? String(req.body.nicheId || "").trim() || undefined
            : pref.nicheId || undefined;
        const hookStyle =
          req.body?.hookStyle != null
            ? String(req.body.hookStyle || "").trim() || undefined
            : pref.hookStyle || undefined;
        const scriptTemplateId =
          req.body?.scriptTemplateId != null
            ? String(req.body.scriptTemplateId || "").trim() || undefined
            : pref.scriptTemplateId || undefined;
        let topic = String(req.body?.topic || "").trim();
        if (!topic) {
          topic =
            resolveBrandTopic({ brandId, nicheId }) ||
            "demo topic";
        }
        const styleHint =
          String(req.body?.styleHint || "").trim() ||
          buildBrandStyleHint({ brandId, nicheId, hookStyle, scriptTemplateId });
        const language = String(req.body?.language || "vi");
        const {
          pickDurationTargetFromBody,
          normalizeRequestedDurationSec,
        } = await import("../pipeline/durationIntegrity.js");
        const durationTargetSec = normalizeRequestedDurationSec(
          pickDurationTargetFromBody(req.body as Record<string, unknown>) ?? 22,
          22
        );
        const workDir = nodePath.join(
          nodePath.resolve(process.cwd(), "outputs", "free", "_content_preview"),
          `preview_${Date.now()}`
        );
        const engine = new ContentIntelligenceEngine();
        const report = await engine.resolveAll({
          jobId: `preview_${Date.now()}`,
          topic,
          language,
          category: req.body?.category || styleHint,
          styleHint,
          brandId,
          nicheId,
          hookStyle,
          scriptTemplateId,
          researchSummary: req.body?.researchSummary,
          durationTargetSec,
          workDir,
        });
        res.json({
          topic,
          language,
          durationTargetSec,
          brandId: brandId || null,
          nicheId: nicheId || null,
          hookStyle: hookStyle || null,
          scriptTemplateId: scriptTemplateId || null,
          styleHint,
          report: {
            selectedTopic: report.selectedTopic,
            topicIdeas: report.topicIdeas,
            scripts: report.scripts,
            selectedScript: report.selectedScript,
            hooks: report.hooks,
            selectedHook: report.selectedHook,
            story: report.story,
            retentionIssues: report.retentionIssues,
            optimizedScript: report.optimizedScript,
            claims: report.claims,
            scores: report.scores,
            contentPassed: report.contentPassed,
            failReasons: report.failReasons,
          },
          note: "Preview plan — FreeLLM enrich optional; no video render",
        });
        return;
      }

      // M30.1 Knowledge Architecture — taxonomy, objects, educational workflow
      if (path === "/api/knowledge/status" && method === "GET") {
        const { inventorySummary, KNOWLEDGE_ENGINE_VERSION, loadTaxonomy } = await import(
          "../knowledge/index.js"
        );
        const { surveyPromptsChatCapabilities } = await import("../knowledge/mcpCapabilities.js");
        const inv = inventorySummary();
        const tax = loadTaxonomy();
        const mcp = await surveyPromptsChatCapabilities({
          mock: String(req.query?.mock || "").toLowerCase() === "1",
        });
        res.json({
          milestone: "M30.1",
          product: "AI Knowledge Universe",
          engineVersion: KNOWLEDGE_ENGINE_VERSION,
          domainCount: tax.domains.length,
          taxonomyVersion: tax.version,
          inventoryCounts: inv.counts,
          mcp: {
            requiredForBasicFlow: false,
            mode: mcp.mode,
            capabilityCount: mcp.capabilities.length,
          },
          features: {
            dataDrivenTaxonomy: true,
            knowledgeObjectContracts: true,
            provenanceModel: true,
            algorithmExecutionSeed: true,
            scientificSimulationKernel: false,
            knowledgeGraphDb: false,
            videoCompatDocumented: true,
          },
          honesty:
            "scientificSimulationKernel and full knowledge graph are not implemented in M30.1 — contracts + bubble-sort seed only.",
        });
        return;
      }

      if (path === "/api/knowledge/taxonomy" && method === "GET") {
        const { loadTaxonomy } = await import("../knowledge/index.js");
        res.json(loadTaxonomy());
        return;
      }

      if (path === "/api/knowledge/inventory" && method === "GET") {
        const { inventorySummary } = await import("../knowledge/index.js");
        res.json(inventorySummary());
        return;
      }

      if (path === "/api/knowledge/objects" && method === "GET") {
        const { listKnowledgeObjects, searchKnowledgeObjects } = await import(
          "../knowledge/index.js"
        );
        const q = String(req.query?.q || "").trim();
        const objects = q ? searchKnowledgeObjects(q) : listKnowledgeObjects();
        res.json({
          count: objects.length,
          objects: objects.map((o) => ({
            id: o.id,
            title: o.title,
            kind: o.kind,
            domainId: o.domainId,
            verificationStatus: o.verificationStatus,
            tags: o.tags,
          })),
        });
        return;
      }

      if (path.startsWith("/api/knowledge/objects/") && method === "GET") {
        const { getKnowledgeObject } = await import("../knowledge/index.js");
        const id = path.replace("/api/knowledge/objects/", "").split("/")[0];
        const obj = getKnowledgeObject(id || "");
        if (!obj) {
          res.status(404).json({ error: "knowledge_object_not_found", id });
          return;
        }
        res.json({ object: obj });
        return;
      }

      if (path === "/api/knowledge/mcp" && method === "GET") {
        const { surveyPromptsChatCapabilities } = await import("../knowledge/mcpCapabilities.js");
        const survey = await surveyPromptsChatCapabilities({
          mock: String(req.query?.mock || "").toLowerCase() === "1",
        });
        res.json(survey);
        return;
      }

      if (path === "/api/knowledge/workflow" && method === "POST") {
        const { runEducationalKnowledgeWorkflow } = await import("../knowledge/index.js");
        try {
          const pkg = await runEducationalKnowledgeWorkflow({
            query: req.body?.query != null ? String(req.body.query) : undefined,
            knowledgeObjectId:
              req.body?.knowledgeObjectId != null
                ? String(req.body.knowledgeObjectId)
                : undefined,
            level: req.body?.level,
            executionInput: req.body?.executionInput,
            persist: req.body?.persist !== false,
            mcpMock:
              req.body?.mcpMock === true ||
              String(req.query?.mock || "").toLowerCase() === "1",
          });
          res.json({ package: pkg });
        } catch (e) {
          res.status(400).json({
            error: "knowledge_workflow_failed",
            message: e instanceof Error ? e.message : String(e),
          });
        }
        return;
      }

      if (path === "/api/knowledge/packages" && method === "GET") {
        const { listKnowledgePackageIndex } = await import("../knowledge/index.js");
        res.json({ packages: listKnowledgePackageIndex() });
        return;
      }

      // M30.2 Research Intelligence
      if (path === "/api/research/status" && method === "GET") {
        const { RESEARCH_ENGINE_VERSION, listResearchJobs } = await import("../research/index.js");
        res.json({
          milestone: "M30.2",
          engineVersion: RESEARCH_ENGINE_VERSION,
          adapters: {
            local_corpus: { implemented: true, paid: false },
            openalex: {
              implemented: true,
              paid: false,
              note: "Polite pool; metadata/abstract only; RESEARCH_LIVE=0 forces offline",
            },
            crossref: {
              implemented: true,
              paid: false,
              note: "Polite pool; metadata/abstract only",
            },
            semantic_scholar: { implemented: false },
            pubmed: { implemented: false },
          },
          features: {
            queryPlanner: true,
            claimExtraction: true,
            crossSourceVerification: true,
            contradictionRecords: true,
            teacherBridge: true,
            fabricatedCitations: false,
          },
          recentJobs: listResearchJobs().slice(0, 10),
        });
        return;
      }

      if (path === "/api/research/plan" && method === "POST") {
        const { planResearch } = await import("../research/index.js");
        try {
          const query = String(req.body?.query || "").trim();
          const plan = planResearch(query);
          res.json({ plan });
        } catch (e) {
          res.status(400).json({
            error: "research_plan_failed",
            message: e instanceof Error ? e.message : String(e),
          });
        }
        return;
      }

      if (path === "/api/research/run" && method === "POST") {
        const { runResearchJob } = await import("../research/index.js");
        try {
          const query = String(req.body?.query || "").trim();
          const offline =
            req.body?.offline === true ||
            req.body?.preferLocalOnly === true ||
            String(req.query?.offline || "").toLowerCase() === "1";
          const job = await runResearchJob({
            query,
            preferLocalOnly: offline,
            persist: req.body?.persist !== false,
          });
          res.json({ job });
        } catch (e) {
          res.status(400).json({
            error: "research_run_failed",
            message: e instanceof Error ? e.message : String(e),
          });
        }
        return;
      }

      if (path === "/api/research/jobs" && method === "GET") {
        const { listResearchJobs } = await import("../research/index.js");
        res.json({ jobs: listResearchJobs() });
        return;
      }

      if (path.startsWith("/api/research/jobs/") && method === "GET") {
        const { loadResearchJob } = await import("../research/index.js");
        const id = path.replace("/api/research/jobs/", "").split("/")[0];
        const job = loadResearchJob(id || "");
        if (!job) {
          res.status(404).json({ error: "research_job_not_found", id });
          return;
        }
        res.json({ job });
        return;
      }

      if (path === "/api/research/manual-source" && method === "POST") {
        const { registerManualSource } = await import("../research/index.js");
        try {
          const source = registerManualSource({
            title: String(req.body?.title || "").trim(),
            authors: Array.isArray(req.body?.authors)
              ? req.body.authors.map((a: unknown) => String(a))
              : undefined,
            canonicalUrl: req.body?.canonicalUrl ? String(req.body.canonicalUrl) : undefined,
            doi: req.body?.doi ? String(req.body.doi) : undefined,
            abstract: req.body?.abstract ? String(req.body.abstract) : undefined,
            excerpt: req.body?.excerpt ? String(req.body.excerpt) : undefined,
            sourceType: req.body?.sourceType,
          });
          if (!source.title) {
            res.status(400).json({ error: "title_required" });
            return;
          }
          res.json({ source });
        } catch (e) {
          res.status(400).json({
            error: "manual_source_failed",
            message: e instanceof Error ? e.message : String(e),
          });
        }
        return;
      }

      // M30.3 Knowledge Graph
      if (path === "/api/graph/status" && method === "GET") {
        const kg = await import("../knowledgeGraph/index.js");
        kg.seedGradientDescentSubgraph();
        res.json({
          milestone: "M30.3",
          engineVersion: kg.KG_ENGINE_VERSION,
          schemaVersion: kg.KG_SCHEMA_VERSION,
          stats: kg.graphStats(),
          relationTypeCount: kg.listRelationTypes().length,
          features: {
            sqliteAdjacency: true,
            evidenceBackedEdges: true,
            proposedNotAutoVerified: true,
            boundedTraversal: true,
            teacherBridge: true,
          },
        });
        return;
      }

      if (path === "/api/graph/seed" && method === "POST") {
        const { seedGradientDescentSubgraph, graphStats } = await import(
          "../knowledgeGraph/index.js"
        );
        const seeded = seedGradientDescentSubgraph();
        res.json({ seeded, stats: graphStats() });
        return;
      }

      if (path === "/api/graph/resolve" && method === "GET") {
        const { resolveConcept, seedGradientDescentSubgraph } = await import(
          "../knowledgeGraph/index.js"
        );
        seedGradientDescentSubgraph();
        const q = String(req.query?.q || "").trim();
        res.json(resolveConcept(q, { domainId: req.query?.domainId ? String(req.query.domainId) : undefined }));
        return;
      }

      if (path === "/api/graph/nodes" && method === "GET") {
        const { listNodes, seedGradientDescentSubgraph } = await import("../knowledgeGraph/index.js");
        seedGradientDescentSubgraph();
        res.json({
          nodes: listNodes({
            domainId: req.query?.domainId ? String(req.query.domainId) : undefined,
            nodeType: req.query?.nodeType ? String(req.query.nodeType) : undefined,
            limit: req.query?.limit ? Number(req.query.limit) : 50,
            offset: req.query?.offset ? Number(req.query.offset) : 0,
          }),
        });
        return;
      }

      if (path.startsWith("/api/graph/nodes/") && method === "GET") {
        const { getNode, getNeighbors, buildTeacherGraphContext, seedGradientDescentSubgraph } =
          await import("../knowledgeGraph/index.js");
        seedGradientDescentSubgraph();
        const id = decodeURIComponent(path.replace("/api/graph/nodes/", "").split("/")[0] || "");
        const node = getNode(id);
        if (!node) {
          res.status(404).json({ error: "node_not_found", id });
          return;
        }
        res.json({
          node,
          neighbors: getNeighbors(id).map((n) => ({
            direction: n.direction,
            node: { id: n.node.id, canonicalName: n.node.canonicalName, nodeType: n.node.nodeType },
            edge: {
              id: n.edge.id,
              relationshipType: n.edge.relationshipType,
              verificationStatus: n.edge.verificationStatus,
              description: n.edge.description,
              lifecycle: n.edge.lifecycle,
              linkKind: n.edge.linkKind,
              evidenceCount: n.edge.evidenceRefs.length,
            },
          })),
          teacher: buildTeacherGraphContext(id),
        });
        return;
      }

      if (path === "/api/graph/subgraph" && method === "GET") {
        const { extractSubgraph, seedGradientDescentSubgraph } = await import(
          "../knowledgeGraph/index.js"
        );
        seedGradientDescentSubgraph();
        const id = String(req.query?.center || "kg-gradient-descent");
        const depth = Math.min(Math.max(Number(req.query?.depth) || 1, 0), 3);
        res.json(extractSubgraph(id, depth));
        return;
      }

      if (path === "/api/graph/path" && method === "GET") {
        const { shortestPath, explainPath, seedGradientDescentSubgraph } = await import(
          "../knowledgeGraph/index.js"
        );
        seedGradientDescentSubgraph();
        const from = String(req.query?.from || "");
        const to = String(req.query?.to || "");
        const pathResult = shortestPath(from, to);
        res.json({
          path: pathResult,
          explanation: pathResult ? explainPath(pathResult) : null,
        });
        return;
      }

      if (path === "/api/graph/validate" && method === "GET") {
        const { validateGraph, seedGradientDescentSubgraph } = await import(
          "../knowledgeGraph/index.js"
        );
        seedGradientDescentSubgraph();
        res.json({ issues: validateGraph() });
        return;
      }

      if (path === "/api/graph/propose" && method === "POST") {
        const { proposeRelationship } = await import("../knowledgeGraph/index.js");
        try {
          const edge = proposeRelationship({
            sourceNodeId: String(req.body?.sourceNodeId || ""),
            targetNodeId: String(req.body?.targetNodeId || ""),
            relationshipType: String(req.body?.relationshipType || ""),
            description: String(req.body?.description || "Proposed relationship"),
            conditions: Array.isArray(req.body?.conditions) ? req.body.conditions.map(String) : [],
            assumptions: Array.isArray(req.body?.assumptions) ? req.body.assumptions.map(String) : [],
            linkKind: req.body?.linkKind,
          });
          res.json({ edge });
        } catch (e) {
          res.status(400).json({
            error: "propose_failed",
            message: e instanceof Error ? e.message : String(e),
          });
        }
        return;
      }

      if (path === "/api/graph/review" && method === "POST") {
        const { reviewProposedEdge } = await import("../knowledgeGraph/index.js");
        try {
          const decision = String(req.body?.decision || "");
          if (decision !== "approve" && decision !== "reject") {
            res.status(400).json({ error: "decision_must_be_approve_or_reject" });
            return;
          }
          const edge = reviewProposedEdge(String(req.body?.edgeId || ""), decision);
          res.json({ edge });
        } catch (e) {
          res.status(400).json({
            error: "review_failed",
            message: e instanceof Error ? e.message : String(e),
          });
        }
        return;
      }

      // M30.4 AI Teacher
      if (path === "/api/teacher/status" && method === "GET") {
        const { TEACHER_ENGINE_VERSION, STRATEGY_REGISTRY } = await import("../teacher/index.js");
        res.json({
          milestone: "M30.4",
          engineVersion: TEACHER_ENGINE_VERSION,
          strategies: STRATEGY_REGISTRY.map((s) => s.id),
          features: {
            learnerModel: true,
            lessonPlanner: true,
            adaptiveLevels: true,
            socratic: true,
            misconceptionDetection: true,
            graphIntegration: true,
            researchIntegration: true,
            offlineDeterministic: true,
            fakeMasteryForbidden: true,
          },
        });
        return;
      }

      if (path === "/api/teacher/learners" && method === "POST") {
        const { createLearner } = await import("../teacher/index.js");
        const learner = createLearner({
          language: req.body?.language ? String(req.body.language) : "vi",
          goals: Array.isArray(req.body?.goals) ? req.body.goals.map(String) : [],
        });
        res.json({ learner });
        return;
      }

      if (path.startsWith("/api/teacher/learners/") && method === "GET") {
        const { getLearner, listSessionsForLearner, exportLearnerData } = await import(
          "../teacher/index.js"
        );
        const id = path.replace("/api/teacher/learners/", "").split("/")[0] || "";
        if (path.endsWith("/export")) {
          res.json(exportLearnerData(id));
          return;
        }
        const learner = getLearner(id);
        if (!learner) {
          res.status(404).json({ error: "learner_not_found" });
          return;
        }
        res.json({ learner, sessions: listSessionsForLearner(id) });
        return;
      }

      if (path.startsWith("/api/teacher/learners/") && method === "DELETE") {
        const { deleteLearnerData } = await import("../teacher/index.js");
        const id = path.replace("/api/teacher/learners/", "").split("/")[0] || "";
        res.json(deleteLearnerData(id));
        return;
      }

      if (path === "/api/teacher/sessions" && method === "POST") {
        const { startSession } = await import("../teacher/index.js");
        const { clampExplanationLevel } = await import("../teacher/types.js");
        try {
          const session = startSession({
            topic: String(req.body?.topic || "").trim(),
            learnerId: req.body?.learnerId ? String(req.body.learnerId) : undefined,
            level:
              req.body?.level != null && req.body?.level !== ""
                ? clampExplanationLevel(Number(req.body.level))
                : undefined,
            language: req.body?.language ? String(req.body.language) : undefined,
            preferSocratic: req.body?.preferSocratic === true,
          });
          res.json({ session });
        } catch (e) {
          res.status(400).json({
            error: "session_start_failed",
            message: e instanceof Error ? e.message : String(e),
          });
        }
        return;
      }

      if (path.startsWith("/api/teacher/sessions/") && path.endsWith("/plan") && method === "POST") {
        const { planSession } = await import("../teacher/index.js");
        const id = path.replace("/api/teacher/sessions/", "").replace(/\/plan$/, "");
        try {
          const result = await planSession(id, {
            strategy: req.body?.strategy,
            allowLive: req.body?.allowLive === true,
          });
          res.json(result);
        } catch (e) {
          res.status(400).json({
            error: "plan_failed",
            message: e instanceof Error ? e.message : String(e),
          });
        }
        return;
      }

      if (path.startsWith("/api/teacher/sessions/") && path.endsWith("/teach") && method === "POST") {
        const { teachOrSocratic } = await import("../teacher/index.js");
        const id = path.replace("/api/teacher/sessions/", "").replace(/\/teach$/, "");
        try {
          const result = await teachOrSocratic(id, {
            learnerReply: req.body?.learnerReply ? String(req.body.learnerReply) : undefined,
            allowLive: req.body?.allowLive === true,
          });
          res.json(result);
        } catch (e) {
          res.status(400).json({
            error: "teach_failed",
            message: e instanceof Error ? e.message : String(e),
          });
        }
        return;
      }

      if (path.startsWith("/api/teacher/sessions/") && path.endsWith("/answer") && method === "POST") {
        const { submitPracticeAnswer } = await import("../teacher/index.js");
        const id = path.replace("/api/teacher/sessions/", "").replace(/\/answer$/, "");
        try {
          const result = submitPracticeAnswer(
            id,
            String(req.body?.questionId || ""),
            String(req.body?.answer || "")
          );
          res.json(result);
        } catch (e) {
          res.status(400).json({
            error: "answer_failed",
            message: e instanceof Error ? e.message : String(e),
          });
        }
        return;
      }

      if (path.startsWith("/api/teacher/sessions/") && path.endsWith("/pause") && method === "POST") {
        const { pauseSession } = await import("../teacher/index.js");
        const id = path.replace("/api/teacher/sessions/", "").replace(/\/pause$/, "");
        try {
          res.json({ session: pauseSession(id) });
        } catch (e) {
          res.status(400).json({ error: "pause_failed", message: e instanceof Error ? e.message : String(e) });
        }
        return;
      }

      if (path.startsWith("/api/teacher/sessions/") && path.endsWith("/resume") && method === "POST") {
        const { resumeSession } = await import("../teacher/index.js");
        const id = path.replace("/api/teacher/sessions/", "").replace(/\/resume$/, "");
        try {
          res.json({ session: resumeSession(id) });
        } catch (e) {
          res.status(400).json({ error: "resume_failed", message: e instanceof Error ? e.message : String(e) });
        }
        return;
      }

      if (path.startsWith("/api/teacher/sessions/") && method === "GET") {
        const { getSession } = await import("../teacher/index.js");
        const id = path.replace("/api/teacher/sessions/", "").split("/")[0] || "";
        const session = getSession(id);
        if (!session) {
          res.status(404).json({ error: "session_not_found" });
          return;
        }
        res.json({ session });
        return;
      }

      if (path === "/api/teacher/run" && method === "POST") {
        const { runDiagnosticToCompletion } = await import("../teacher/index.js");
        const { clampExplanationLevel } = await import("../teacher/types.js");
        try {
          const result = await runDiagnosticToCompletion({
            topic: String(req.body?.topic || "").trim(),
            level: clampExplanationLevel(req.body?.level != null ? Number(req.body.level) : 2),
            learnerId: req.body?.learnerId ? String(req.body.learnerId) : undefined,
            answers: req.body?.answers,
          });
          res.json(result);
        } catch (e) {
          res.status(400).json({
            error: "teacher_run_failed",
            message: e instanceof Error ? e.message : String(e),
          });
        }
        return;
      }

      // Prompt Intelligence — prompts.chat MCP (M15.2)
      if (path === "/api/prompts/status" && method === "GET") {
        const { promptsKeyStatus } = await import("../prompts/promptsKey.js");
        const { getPromptsChatMcp, resolvePromptsMcpMock } = await import(
          "../prompts/promptsChatMcp.js"
        );
        const { loadLocalLibrary } = await import("../prompts/localLibrary.js");
        const ks = promptsKeyStatus();
        const mock = resolvePromptsMcpMock({ queryMock: req.query?.mock });
        const client = getPromptsChatMcp(mock ? { mock: true } : undefined);
        const survey = await client.survey();
        res.json({
          milestone: "M17.1",
          endpoint: survey.endpoint,
          transport: survey.transport,
          protocolVersion: survey.protocolVersion,
          liveOk: survey.liveOk,
          mock: client.isMock(),
          keyPresent: ks.present,
          keyFingerprint: ks.fingerprint,
          keySource: ks.source,
          serverName: survey.serverName,
          serverVersion: survey.serverVersion,
          toolCount: survey.toolCount,
          tools: survey.tools,
          librarySize: loadLocalLibrary().length,
          spendCents: 0,
          features: {
            mcpConnector: true,
            promptIntelligence: true,
            promptIntelligenceCore: true,
            freeProduceWiring: true,
            verifiedCache: true,
            circuitBreaker: true,
            agentWiring: true,
            localLibrary: true,
            securityRedaction: true,
            workflows: ["discoverAndRank", "enrichAgents", "curateLibrary"],
          },
          note: "API key never returned — fingerprint only. mock≠live: PROMPTS_MCP_MODE=mock|offline is labeled mcp_mock, never mcp_live.",
        });
        return;
      }

      if (path === "/api/prompts/search" && method === "GET") {
        const { PromptIntelligenceEngine } = await import("../prompts/promptIntelligence.js");
        const { getPromptsChatMcp, resolvePromptsMcpMock } = await import(
          "../prompts/promptsChatMcp.js"
        );
        const q = String(req.query?.q || req.query?.query || "short form script").trim();
        const role = String(req.query?.role || "script") as
          | "script"
          | "hook"
          | "storyboard"
          | "visual"
          | "research"
          | "audio"
          | "growth"
          | "vs_camera"
          | "general";
        const mock = resolvePromptsMcpMock({ queryMock: req.query?.mock });
        const client = getPromptsChatMcp(mock ? { mock: true } : undefined);
        const engine = new PromptIntelligenceEngine();
        const report = await engine.resolve({
          query: q,
          role,
          language: String(req.query?.language || "vi"),
          limit: Math.min(Math.max(finiteOr(req.query?.limit, 8), 1), 32),
          client,
          cacheToLocal: true,
        });
        res.json({
          query: q,
          role,
          mock: client.isMock(),
          mcpConnected: report.mcpConnected,
          keyFingerprint: report.keyFingerprint,
          spendCents: 0,
          selected: report.selected,
          discovered: report.discovered,
          agentHints: report.agentHints,
          warnings: report.warnings,
        });
        return;
      }

      if (path === "/api/prompts/library" && method === "GET") {
        const { loadLocalLibrary } = await import("../prompts/localLibrary.js");
        const lib = loadLocalLibrary();
        res.json({
          count: lib.length,
          items: lib.map((e) => ({
            id: e.id,
            title: e.title,
            role: e.role,
            description: e.description,
            tags: e.tags,
            source: e.source,
            curatedAt: e.curatedAt,
            contentPreview: e.content.slice(0, 200),
          })),
        });
        return;
      }

      if (path === "/api/prompts/plan" && method === "POST") {
        const { runAllPromptWorkflows } = await import("../prompts/workflows.js");
        const { resolvePromptsMcpMock } = await import("../prompts/promptsChatMcp.js");
        const topic = String(req.body?.topic || req.body?.query || "short form hook").trim();
        const language = String(req.body?.language || "vi");
        const mock = resolvePromptsMcpMock({ bodyMock: req.body?.mock });
        const { results, outPath, spendCents } = await runAllPromptWorkflows({
          topic,
          language,
          mock,
          saveRemote: Boolean(req.body?.saveRemote),
        });
        res.json({
          topic,
          language,
          mock,
          spendCents,
          outPath,
          workflows: results.map((r) => ({
            workflow: r.workflow,
            ok: r.ok,
            summary: r.summary,
            curatedId: r.curatedId,
            agentHints: r.agentHints,
            selected: r.report?.selected
              ? {
                  id: r.report.selected.id,
                  title: r.report.selected.title,
                  role: r.report.selected.role,
                  relevanceScore: r.report.selected.relevanceScore,
                  source: r.report.selected.source,
                }
              : undefined,
            error: r.error,
          })),
          note: "3 workflows · $0 · key fingerprint only in logs",
        });
        return;
      }

      // Analysis Intelligence — M15.3
      if (path === "/api/analysis/status" && method === "GET") {
        const { listJobs, loadLearningMemory } = await import("../analysis/analysisStore.js");
        const { listExperiments } = await import("../analysis/experiments.js");
        const { ANALYSIS_ENGINE_VERSION, ANALYSIS_PROMPT_VERSION, SCORE_DISCLAIMER } = await import(
          "../analysis/types.js"
        );
        // Match GET /api/analysis/jobs scoping — do not list cross-tenant history the client cannot open.
        const scope = scopedUserFilter(user);
        let scopedJobs = listJobs(40);
        if (!scope.admin && scope.userId) {
          scopedJobs = scopedJobs.filter((j) => !j.tenantUserId || j.tenantUserId === scope.userId);
        }
        const history = scopedJobs.slice(0, 20).map((j) => ({
          id: j.id,
          status: j.status,
          qualityStatus: j.qualityStatus,
          mode: j.mode,
          topic: j.topic,
          videoJobId: j.videoJobId,
          demo: j.demo,
          createdAt: j.createdAt,
          scores: {
            technical: j.scores.technical,
            editorial: j.scores.editorial,
            fact: j.scores.fact,
            heuristicRetention: j.scores.heuristicRetention,
            realPerformance: j.scores.realPerformance,
          },
          performanceStatus: j.performance.status,
        }));
        res.json({
          milestone: "M15.3.2",
          engineVersion: ANALYSIS_ENGINE_VERSION,
          promptVersion: ANALYSIS_PROMPT_VERSION,
          disclaimer: SCORE_DISCLAIMER,
          spendCents: 0,
          features: {
            orchestratorModes: ["quick", "deep", "full", "content", "script", "visual", "audio", "performance"],
            moduleProvenance: true,
            separateScores: true,
            recommendOnly: true,
            learningMemory: true,
            experimentsAb: true,
            noFakeSignificance: true,
            performanceNotConnected: true,
            csvImport: true,
            e2eJobMetricsImport: true,
            metricProvenance: true,
            noFakeTikTokScrape: true,
            tenantScopedAnalytics: true,
            noAutoEditProdPrompts: true,
            calibratedScoring: true,
            noVanityDefaults: true,
            mp4TimelineSampling: true,
            forceReanalyze: true,
            analysisCache: true,
            qualityStatusSeparateFromJob: true,
            historyTenantScoped: true,
          },
          learningMemoryCount: loadLearningMemory().length,
          experimentCount: listExperiments().length,
          history,
          liveVsMock: {
            analysisEngine: "live_local",
            performancePlatformApis: "NOT_CONNECTED",
            recommendations: "evidence_only",
          },
        });
        return;
      }

      if (path === "/api/analysis/run" && method === "POST") {
        const { AnalysisIntelligenceEngine } = await import("../analysis/analysisEngine.js");
        const mode = String(req.body?.mode || "full");
        const videoJobId = req.body?.videoJobId ? String(req.body.videoJobId) : undefined;
        if (videoJobId && user) {
          const owner = this.getVideoJobOwner(videoJobId);
          // Free-pipeline jobs may not be in DB — only enforce when owner row exists
          if (owner && canAccessResource(user, owner) === "deny") {
            res.status(404).json({ error: "Video job not found" });
            return;
          }
        }
        const engine = new AnalysisIntelligenceEngine();
        const job = await engine.run({
          mode: mode as import("../analysis/types.js").AnalysisMode,
          videoJobId,
          workDir: req.body?.workDir ? String(req.body.workDir) : undefined,
          topic: req.body?.topic ? String(req.body.topic) : undefined,
          language: req.body?.language ? String(req.body.language) : "vi",
          script: req.body?.script ? String(req.body.script) : undefined,
          tenantUserId: user?.id,
          demo: !!req.body?.demo,
          historyParentId: req.body?.historyParentId ? String(req.body.historyParentId) : undefined,
          performanceCsvPath: req.body?.performanceCsvPath
            ? String(req.body.performanceCsvPath)
            : undefined,
          timeoutMs: (() => {
            if (req.body?.timeoutMs == null || req.body?.timeoutMs === "") return undefined;
            const n = Number(req.body.timeoutMs);
            return Number.isFinite(n) && n > 0 ? n : undefined;
          })(),
          forceReanalyze: !!req.body?.forceReanalyze || !!req.body?.force,
        });
        // Job completed ≠ quality pass
        res.status(job.status === "failed" ? 422 : 200).json({
          job,
          qualityStatus: job.qualityStatus,
          cache: job.cache,
          note: job.demo
            ? "DEMO analysis"
            : `Analysis ${job.status} · qualityStatus=${job.qualityStatus || "UNKNOWN"} · cacheHit=${job.cache?.hit ?? false}`,
        });
        return;
      }

      if (path === "/api/analysis/jobs" && method === "GET") {
        const { listJobs } = await import("../analysis/analysisStore.js");
        const scope = scopedUserFilter(user);
        let jobs = listJobs(40);
        if (!scope.admin && scope.userId) {
          jobs = jobs.filter((j) => !j.tenantUserId || j.tenantUserId === scope.userId);
        }
        res.json({ jobs });
        return;
      }

      if (path.startsWith("/api/analysis/jobs/") && method === "GET") {
        const { loadJob } = await import("../analysis/analysisStore.js");
        const id = path.replace("/api/analysis/jobs/", "").split("/")[0];
        const job = loadJob(id);
        if (!job) {
          res.status(404).json({ error: "Analysis job not found" });
          return;
        }
        if (user && job.tenantUserId && canAccessResource(user, job.tenantUserId) === "deny") {
          res.status(404).json({ error: "Analysis job not found" });
          return;
        }
        res.json({ job });
        return;
      }

      if (path === "/api/analysis/performance/import" && method === "POST") {
        const {
          parsePerformanceCsv,
          manualPerformanceEntry,
          loadPerformanceFromCsvPath,
          loadDefaultE2eJobMetrics,
          summarizeProvenance,
          DEFAULT_E2E_JOB_METRICS_CSV,
        } = await import("../analysis/performance.js");
        const jobId =
          req.body?.jobId != null && String(req.body.jobId).trim()
            ? String(req.body.jobId).trim()
            : undefined;

        // Seed / path import — e2e-job-metrics.csv (no TikTok scrape)
        if (req.body?.useDefaultE2eSeed || req.body?.csvPath) {
          const csvPath = req.body?.useDefaultE2eSeed
            ? DEFAULT_E2E_JOB_METRICS_CSV
            : String(req.body.csvPath);
          const metrics = req.body?.useDefaultE2eSeed
            ? loadDefaultE2eJobMetrics({ jobId })
            : loadPerformanceFromCsvPath(csvPath, { jobId });
          if (!metrics.jobMetrics?.length && metrics.status === "NOT_CONNECTED" && metrics.source === "none") {
            res.status(400).json({ error: metrics.note, metrics, path: csvPath });
            return;
          }
          res.json({
            metrics,
            rows: metrics.jobMetrics?.length ?? 0,
            format: metrics.format,
            provenance: summarizeProvenance(metrics),
            path: csvPath,
            scrapedTikTok: false,
          });
          return;
        }

        if (req.body?.csvText) {
          const parsed = parsePerformanceCsv(String(req.body.csvText), { jobId });
          if (!parsed.metrics) {
            res.status(400).json({ error: parsed.error || "CSV parse failed", format: parsed.format });
            return;
          }
          res.json({
            metrics: parsed.metrics,
            rows: parsed.rows.length,
            format: parsed.format,
            provenance: summarizeProvenance(parsed.metrics),
            scrapedTikTok: false,
          });
          return;
        }
        const optNum = (raw: unknown): number | undefined => {
          if (raw == null || raw === "") return undefined;
          const n = Number(raw);
          return Number.isFinite(n) ? n : undefined;
        };
        const metrics = manualPerformanceEntry({
          views: optNum(req.body?.views),
          likes: optNum(req.body?.likes),
          comments: optNum(req.body?.comments),
          shares: optNum(req.body?.shares),
          awtSec: optNum(req.body?.awtSec),
          completionRate: optNum(req.body?.completionRate),
          demo: !!req.body?.demo,
        });
        if (metrics.status === "NOT_CONNECTED") {
          res.status(400).json({ error: metrics.note, metrics });
          return;
        }
        res.json({
          metrics,
          format: metrics.format,
          provenance: summarizeProvenance(metrics),
          scrapedTikTok: false,
        });
        return;
      }

      if (path === "/api/analysis/experiments" && method === "GET") {
        const { listExperiments } = await import("../analysis/experiments.js");
        res.json({ experiments: listExperiments() });
        return;
      }

      if (path === "/api/analysis/experiments" && method === "POST") {
        const { createExperiment } = await import("../analysis/experiments.js");
        try {
          const exp = createExperiment({
            name: String(req.body?.name || "Untitled experiment"),
            hypothesis: String(req.body?.hypothesis || ""),
            variants: Array.isArray(req.body?.variants) ? req.body.variants : [],
            metricsSource: req.body?.metricsSource || "none",
          });
          res.json({ experiment: exp });
        } catch (e) {
          res.status(400).json({ error: e instanceof Error ? e.message : String(e) });
        }
        return;
      }

      // ── M15.6V / M19 Virtual Studio ──
      if (path === "/api/virtual-studio/status" && method === "GET") {
        const { assertNoThirteenthAgent, VIRTUAL_PRODUCTION_AGENT_MAP } = await import(
          "../virtualProduction/agentMapping.js"
        );
        const { listVirtualStudioOutputs } = await import("../virtualProduction/studio.js");
        const { listScenes } = await import("../virtualProduction/sceneStudio.js");
        const { probeVpHardware } = await import("../virtualProduction/hardwareCaps.js");
        try {
          assertNoThirteenthAgent();
        } catch (e) {
          res.status(500).json({ error: e instanceof Error ? e.message : String(e) });
          return;
        }
        const hardware = probeVpHardware({
          gpuName: process.env.VP_GPU_NAME || "NVIDIA GeForce GTX 1660",
          gpuVramMiB: Number(process.env.VP_GPU_VRAM_MIB) || 6144,
        });
        res.json({
          milestone: "M19",
          modules: [
            "A-world",
            "B-camera",
            "C-plan",
            "D-freellm",
            "E-2.5d",
            "F-true3d",
            "G-timeline",
            "H-ffmpeg",
            "I-ui",
            "J-agents",
            "M19-engines",
            "M19-scene-io",
            "M19-prompt-to-world",
          ],
          engines: [
            "VirtualWorldEngine",
            "VirtualCameraEngine",
            "VirtualLightingEngine",
            "VirtualAssetSystem",
            "VirtualRenderEngine",
            "VirtualAnimationEngine",
          ],
          agentMap: VIRTUAL_PRODUCTION_AGENT_MAP,
          agentCount: (await import("../agents/agentRegistry.js")).expectedAgentCount(),
          outputs: listVirtualStudioOutputs().slice(0, 20),
          scenes: listScenes().slice(0, 20),
          hardware,
          honesty: {
            offlineRenderer: "cpu_software",
            gpuOffline: "unimplemented",
            interactiveViewport: "real_projection",
            mode25d: "parallax_not_mesh_perspective",
          },
        });
        return;
      }

      if (path === "/api/virtual-studio/plan" && method === "POST") {
        const { previewCameraPlan } = await import("../virtualProduction/studio.js");
        try {
          const body = virtualStudioNumericBody(req.body as Record<string, unknown>, {
            defaultDurationSec: 6,
          });
          const plan = await previewCameraPlan({
            topic: body.topic,
            durationSec: body.durationSec,
            mode: body.mode,
            fps: body.fps,
            width: body.width,
            height: body.height,
            script: body.script,
            useFreeLlm: body.useFreeLlm,
          });
          res.json({ plan });
        } catch (e) {
          res.status(400).json({ error: e instanceof Error ? e.message : String(e) });
        }
        return;
      }

      if (path === "/api/virtual-studio/produce" && method === "POST") {
        const { produceViaVirtualStudio } = await import("../virtualProduction/pipelineHook.js");
        const { VirtualStudioComposeError } = await import("../virtualProduction/types.js");
        try {
          const body = virtualStudioNumericBody(req.body as Record<string, unknown>, {
            defaultDurationSec: 4,
          });
          const out = await produceViaVirtualStudio({
            topic: body.topic,
            durationSec: body.durationSec,
            mode: body.mode,
            fps: body.fps,
            width: body.width,
            height: body.height,
            script: body.script,
            useFreeLlm: body.useFreeLlm,
            jobId: body.jobId,
          });
          res.status(201).json({
            ok: true,
            status: "completed",
            jobId: out.result.jobId,
            outputPath: out.result.outputPath,
            mode: out.result.mode,
            durationSec: out.result.durationSec,
            ffprobeDurationSec: out.result.ffprobeDurationSec,
            frameCount: out.result.frameCount,
            plan: out.result.plan,
            storyboardHints: out.storyboardHints,
            videoClips: out.videoGeneratorOutput.data?.clips || [],
            providerHints: out.result.providerHints,
            mappedAgent: "VideoGeneratorAgent",
            gatePassed: out.result.gatePassed !== false,
            spentCents: 0,
          });
        } catch (e) {
          if (e instanceof VirtualStudioComposeError) {
            res.status(422).json({
              ok: false,
              status: "failed",
              error: e.message,
              failReasons: e.failReasons,
              jobId: e.jobId,
              outputPath: e.outputPath,
              spentCents: 0,
            });
            return;
          }
          res.status(500).json({
            ok: false,
            status: "failed",
            error: e instanceof Error ? e.message : String(e),
          });
        }
        return;
      }

      if (
        (path === "/api/virtual-studio/outputs" || path === "/api/virtual-studio/list") &&
        method === "GET"
      ) {
        const { listVirtualStudioOutputs } = await import("../virtualProduction/studio.js");
        res.json({ outputs: listVirtualStudioOutputs() });
        return;
      }

      if (path.match(/^\/api\/virtual-studio\/video\/[^/]+$/) && method === "GET") {
        const jobId = decodeURIComponent(path.split("/").pop() || "");
        const { resolveVirtualStudioVideoPath } = await import("../virtualProduction/studio.js");
        const resolved = resolveVirtualStudioVideoPath(jobId);
        if (!resolved) {
          res.status(404).json({ error: "Virtual Studio video not found" });
          return;
        }
        if (typeof res.sendFile === "function") {
          res.sendFile(resolved, "video/mp4");
        } else {
          res.status(200).json({
            path: resolved,
            note: "sendFile not wired — open path locally",
          });
        }
        return;
      }

      // ── M19 scene graph / engines ──
      if (path === "/api/virtual-studio/scenes" && method === "GET") {
        const { listScenes } = await import("../virtualProduction/sceneStudio.js");
        res.json({ scenes: listScenes() });
        return;
      }

      if (path === "/api/virtual-studio/scene" && method === "POST") {
        const { createAndSaveScene, putScene } = await import("../virtualProduction/sceneStudio.js");
        try {
          if (req.body?.scene && typeof req.body.scene === "object") {
            const out = putScene(req.body.scene);
            res.status(201).json({ ok: true, scene: out.scene, path: out.path });
            return;
          }
          const out = createAndSaveScene({
            topic: String(req.body?.topic || "studio"),
            mode: req.body?.mode === "2.5d" ? "2.5d" : "true3d",
            durationSec: Number(req.body?.durationSec) || undefined,
            width: Number(req.body?.width) || undefined,
            height: Number(req.body?.height) || undefined,
            fps: Number(req.body?.fps) || undefined,
            name: req.body?.name ? String(req.body.name) : undefined,
          });
          res.status(201).json({ ok: true, scene: out.scene, path: out.path });
        } catch (e) {
          res.status(400).json({ ok: false, error: e instanceof Error ? e.message : String(e) });
        }
        return;
      }

      if (path.match(/^\/api\/virtual-studio\/scene\/[^/]+$/) && method === "GET") {
        const id = decodeURIComponent(path.split("/").pop() || "");
        const { getScene } = await import("../virtualProduction/sceneStudio.js");
        try {
          res.json({ ok: true, scene: getScene(id) });
        } catch (e) {
          res.status(404).json({ ok: false, error: e instanceof Error ? e.message : String(e) });
        }
        return;
      }

      if (path.match(/^\/api\/virtual-studio\/scene\/[^/]+\/preview-frame$/) && method === "POST") {
        const id = decodeURIComponent(path.split("/")[4] || "");
        const { previewSceneFrame } = await import("../virtualProduction/sceneStudio.js");
        try {
          const frame = await previewSceneFrame({
            sceneId: id,
            scene: req.body?.scene,
            timeSec: Number(req.body?.timeSec) || 0,
            width: Number(req.body?.width) || undefined,
            height: Number(req.body?.height) || undefined,
          });
          res.json({ ok: true, ...frame });
        } catch (e) {
          res.status(400).json({ ok: false, error: e instanceof Error ? e.message : String(e) });
        }
        return;
      }

      if (path.match(/^\/api\/virtual-studio\/scene\/[^/]+\/render$/) && method === "POST") {
        const id = decodeURIComponent(path.split("/")[4] || "");
        const { renderSceneJob } = await import("../virtualProduction/sceneStudio.js");
        const { VirtualStudioComposeError } = await import("../virtualProduction/types.js");
        try {
          const out = await renderSceneJob({
            sceneId: id,
            scene: req.body?.scene,
            jobId: req.body?.jobId ? String(req.body.jobId) : undefined,
          });
          res.status(201).json({ ok: true, status: "completed", ...out });
        } catch (e) {
          if (e instanceof VirtualStudioComposeError) {
            res.status(422).json({
              ok: false,
              status: "failed",
              error: e.message,
              failReasons: e.failReasons,
              jobId: e.jobId,
              outputPath: e.outputPath,
              spentCents: 0,
            });
            return;
          }
          res.status(500).json({ ok: false, status: "failed", error: e instanceof Error ? e.message : String(e) });
        }
        return;
      }

      if (path === "/api/virtual-studio/prompt-to-world" && method === "POST") {
        const { promptToWorld } = await import("../virtualProduction/promptToWorld.js");
        try {
          const out = await promptToWorld({
            prompt: String(req.body?.prompt || req.body?.topic || ""),
            language: String(req.body?.language || "vi"),
            durationSec: Number(req.body?.durationSec) || 4,
            mode: req.body?.mode === "2.5d" ? "2.5d" : "true3d",
            mock: req.body?.mock !== false,
            persist: req.body?.persist !== false,
          });
          res.status(201).json({ ok: true, ...out, spentCents: 0 });
        } catch (e) {
          res.status(500).json({ ok: false, error: e instanceof Error ? e.message : String(e) });
        }
        return;
      }

      if (path === "/api/virtual-studio/storyboard-to-scenes" && method === "POST") {
        const { storyboardToScenes } = await import("../virtualProduction/storyboardToScenes.js");
        try {
          const out = storyboardToScenes({
            topic: String(req.body?.topic || "storyboard"),
            beats: req.body?.beats,
            mode: req.body?.mode === "2.5d" ? "2.5d" : "true3d",
            persist: req.body?.persist !== false,
          });
          res.status(201).json({ ok: true, ...out, spentCents: 0 });
        } catch (e) {
          res.status(500).json({ ok: false, error: e instanceof Error ? e.message : String(e) });
        }
        return;
      }

      // ── M20 Production Quality Intelligence ──
      if (path === "/api/production-qa/status" && method === "GET") {
        const { listReports } = await import("../productionQa/store.js");
        const {
          PRODUCTION_QA_ENGINE_VERSION,
          PRODUCTION_QA_RUBRIC_VERSION,
          PRESERVED_M15_ANALYZER_VERSION,
          PRESERVED_M15_RUBRIC_VERSION,
        } = await import("../productionQa/types.js");
        const { PRODUCTION_QA_AGENT_MAP, PRODUCTION_QA_SUPPORT_AGENTS } = await import(
          "../productionQa/rubrics.js"
        );
        const { expectedAgentCount } = await import("../agents/agentRegistry.js");
        res.json({
          milestone: "M20",
          engineVersion: PRODUCTION_QA_ENGINE_VERSION,
          rubricVersion: PRODUCTION_QA_RUBRIC_VERSION,
          preservedM15: {
            analyzerVersion: PRESERVED_M15_ANALYZER_VERSION,
            rubricVersion: PRESERVED_M15_RUBRIC_VERSION,
          },
          agentCount: expectedAgentCount(),
          agentMapping: { ...PRODUCTION_QA_AGENT_MAP, ...PRODUCTION_QA_SUPPORT_AGENTS },
          spendCents: 0,
          features: {
            ffmpegMeasuredFirst: true,
            ocrAsr: "NOT_CONNECTED",
            separateVirtualSceneInspector: true,
            m15CalibrationPreserved: true,
            m18IdempotentSafeFixes: true,
            noThirteenthAgent: true,
            evidenceKinds: ["measured", "heuristic", "subjective", "unavailable", "mocked"],
          },
          recentReports: listReports(20),
        });
        return;
      }

      if (path === "/api/production-qa/reports" && method === "GET") {
        const { listReports, loadReport } = await import("../productionQa/store.js");
        const summaries = listReports(40);
        const full = req.query?.full === "1" || req.query?.full === "true";
        if (!full) {
          res.json({ reports: summaries });
          return;
        }
        res.json({
          reports: summaries.map((s) => loadReport(s.id)).filter(Boolean),
        });
        return;
      }

      if (path.startsWith("/api/production-qa/reports/") && method === "GET") {
        const { loadReport } = await import("../productionQa/store.js");
        const id = path.replace("/api/production-qa/reports/", "").split("/")[0];
        const report = loadReport(id);
        if (!report) {
          res.status(404).json({ error: "Production QA report not found" });
          return;
        }
        res.json({ report });
        return;
      }

      if (path === "/api/production-qa/run" && method === "POST") {
        const { ProductionQualityIntelligenceCore } = await import(
          "../productionQa/productionQualityIntelligenceCore.js"
        );
        const videoPath = req.body?.videoPath ? String(req.body.videoPath) : undefined;
        const workDir = req.body?.workDir ? String(req.body.workDir) : undefined;
        const videoJobId = req.body?.videoJobId ? String(req.body.videoJobId) : undefined;
        if (videoJobId && user) {
          const owner = this.getVideoJobOwner(videoJobId);
          if (owner && canAccessResource(user, owner) === "deny") {
            res.status(404).json({ error: "Video job not found" });
            return;
          }
        }
        const core = new ProductionQualityIntelligenceCore();
        const report = await core.run({
          videoPath,
          workDir,
          videoJobId,
          subsPath: req.body?.subsPath ? String(req.body.subsPath) : undefined,
          script: req.body?.script ? String(req.body.script) : undefined,
          storyboardJson: req.body?.storyboardJson,
          sceneJsonPath: req.body?.sceneJsonPath ? String(req.body.sceneJsonPath) : undefined,
          virtualStudio: !!req.body?.virtualStudio,
          expectedDurationSec:
            typeof req.body?.expectedDurationSec === "number"
              ? req.body.expectedDurationSec
              : undefined,
          contentFailReasons: Array.isArray(req.body?.contentFailReasons)
            ? req.body.contentFailReasons.map(String)
            : undefined,
          applySafeFixes: !!req.body?.applySafeFixes,
          mocked: !!req.body?.mocked,
          tenantUserId: user?.id,
        });
        res.json({
          report: {
            id: report.id,
            overallStatus: report.overallStatus,
            overallScore: report.overallScore,
            confidence: report.confidence,
            pathKind: report.pathKind,
            corrections: report.corrections,
            limitations: report.limitations,
            mocked: report.mocked,
            createdAt: report.createdAt,
            evidenceRoot: report.evidenceRoot,
            inspectors: report.inspectors.map((i) => ({
              inspectorId: i.inspectorId,
              status: i.status,
              score: i.score,
              confidence: i.confidence,
              findingCount: i.findings.length,
              owningAgent: i.owningAgent,
            })),
          },
          spendCents: 0,
        });
        return;
      }

      // ── M21 Intelligent Creative Director ──
      if (path === "/api/creative/status" && method === "GET") {
        const { listPackages } = await import("../creative/store.js");
        const { CREATIVE_ENGINE_VERSION, CREATIVE_PACKAGE_VERSION, MAX_CREATIVE_REVIEW_ROUNDS } =
          await import("../creative/types.js");
        const { CREATIVE_DIRECTOR_AGENT_MAP, assertCreativeNoThirteenthAgent } = await import(
          "../creative/agentMapping.js"
        );
        const { SUPPORTED_VP_MOVES } = await import("../creative/cinematographyDirectorEngine.js");
        const { expectedAgentCount } = await import("../agents/agentRegistry.js");
        assertCreativeNoThirteenthAgent();
        res.json({
          milestone: "M21",
          engineVersion: CREATIVE_ENGINE_VERSION,
          packageVersion: CREATIVE_PACKAGE_VERSION,
          agentCount: expectedAgentCount(),
          agentMapping: { ...CREATIVE_DIRECTOR_AGENT_MAP },
          maxReviewRounds: MAX_CREATIVE_REVIEW_ROUNDS,
          supportedCameraMoves: [...SUPPORTED_VP_MOVES],
          spendCents: 0,
          features: {
            intelligentCreativeDirector: true,
            adaptiveProductionPlanner: true,
            m17_1PromptIntelligence: true,
            m19CamerasWithFallbacks: true,
            m14AudioDirection: true,
            m20CreativeFeedback: true,
            noFakeEngagement: true,
            noThirteenthAgent: true,
            separateVirtualStudio: true,
          },
          recentPackages: listPackages(20),
        });
        return;
      }

      if (path === "/api/creative/packages" && method === "GET") {
        const { listPackages, loadPackage } = await import("../creative/store.js");
        const summaries = listPackages(40);
        const full = req.query?.full === "1" || req.query?.full === "true";
        if (!full) {
          res.json({ packages: summaries });
          return;
        }
        res.json({
          packages: summaries.map((s) => loadPackage(s.id)).filter(Boolean),
        });
        return;
      }

      if (path.startsWith("/api/creative/packages/") && method === "GET") {
        const { loadPackage } = await import("../creative/store.js");
        const id = path.replace("/api/creative/packages/", "").split("/")[0];
        const pkg = loadPackage(id);
        if (!pkg) {
          res.status(404).json({ error: "Creative package not found" });
          return;
        }
        res.json({ package: pkg });
        return;
      }

      if (path === "/api/creative/compose" && method === "POST") {
        const { IntelligentCreativeDirector } = await import(
          "../creative/intelligentCreativeDirector.js"
        );
        const topic = String(req.body?.topic || "").trim();
        if (!topic) {
          res.status(400).json({ error: "topic is required" });
          return;
        }
        const director = new IntelligentCreativeDirector();
        const pkg = await director.compose({
          topic,
          language: req.body?.language ? String(req.body.language) : undefined,
          durationTargetSec:
            typeof req.body?.durationTargetSec === "number"
              ? req.body.durationTargetSec
              : undefined,
          genreHint: req.body?.genreHint ? String(req.body.genreHint) : undefined,
          audience: req.body?.audience ? String(req.body.audience) : undefined,
          goal: req.body?.goal ? String(req.body.goal) : undefined,
          tone: req.body?.tone ? String(req.body.tone) : undefined,
          brandHints: Array.isArray(req.body?.brandHints)
            ? req.body.brandHints.map(String)
            : undefined,
          scriptOverride: req.body?.scriptOverride
            ? String(req.body.scriptOverride)
            : undefined,
          forceMethod: req.body?.forceMethod,
          preferVp: !!req.body?.preferVp,
          lowResources: !!req.body?.lowResources,
          requestedMoves: Array.isArray(req.body?.requestedMoves)
            ? req.body.requestedMoves.map(String)
            : undefined,
          usePromptIntelligence: req.body?.usePromptIntelligence !== false,
          qaReportId: req.body?.qaReportId ? String(req.body.qaReportId) : undefined,
          persist: req.body?.persist !== false,
        });
        res.json({
          package: {
            id: pkg.id,
            engineVersion: pkg.engineVersion,
            createdAt: pkg.createdAt,
            brief: pkg.brief,
            concept: pkg.concept,
            adaptivePlan: pkg.adaptivePlan,
            cinematography: {
              shotCount: pkg.cinematography.shots.length,
              executableOnVp: pkg.cinematography.executableOnVp,
              unsupportedRequested: pkg.cinematography.unsupportedRequested,
              notes: pkg.cinematography.notes,
            },
            audioDirection: pkg.audioDirection,
            feedback: {
              itemCount: pkg.feedback.items.length,
              qaReportId: pkg.feedback.qaReportId,
              overallFromQa: pkg.feedback.overallFromQa,
              reviewRounds: pkg.feedback.reviewRounds,
              engagementMetrics: pkg.feedback.engagementMetrics,
              honestyNote: pkg.feedback.honestyNote,
            },
            promptHints: {
              used: pkg.promptHints.used,
              source: pkg.promptHints.source,
            },
            agentMapping: pkg.agentMapping,
            limitations: pkg.limitations,
            spendCents: 0,
          },
          spendCents: 0,
        });
        return;
      }

      // ── M22 Content & Trend Strategy ──
      if (path === "/api/strategy/status" && method === "GET") {
        const { listPackages } = await import("../strategy/store.js");
        const { STRATEGY_ENGINE_VERSION, STRATEGY_PACKAGE_VERSION } = await import(
          "../strategy/types.js"
        );
        const { CONTENT_STRATEGY_AGENT_MAP, assertStrategyNoThirteenthAgent } = await import(
          "../strategy/agentMapping.js"
        );
        const { expectedAgentCount } = await import("../agents/agentRegistry.js");
        assertStrategyNoThirteenthAgent();
        res.json({
          milestone: "M22",
          engineVersion: STRATEGY_ENGINE_VERSION,
          packageVersion: STRATEGY_PACKAGE_VERSION,
          agentCount: expectedAgentCount(),
          agentMapping: { ...CONTENT_STRATEGY_AGENT_MAP },
          researchDepths: ["QUICK", "STANDARD", "DEEP"],
          evidenceStatuses: [
            "VERIFIED",
            "PARTIALLY_VERIFIED",
            "ESTIMATED",
            "HYPOTHESIS",
            "INSUFFICIENT_EVIDENCE",
            "UNAVAILABLE",
          ],
          spendCents: 0,
          features: {
            contentIntelligenceCore: true,
            trendDiscovery: true,
            audienceIntelligence: true,
            competitorIntelligenceLocalOnly: true,
            trendScoringNoViewForecasts: true,
            contentOpportunity: true,
            contentStrategy: true,
            contentIdea: true,
            contentMemory: true,
            strategyFeedback: true,
            m17_1PromptIntelligence: true,
            m21CreativeBriefFeed: true,
            optionalFreeProduceStage: true,
            noFakeEngagement: true,
            noThirteenthAgent: true,
            noTikTokAutoPublish: true,
          },
          recentPackages: listPackages(20),
        });
        return;
      }

      if (path === "/api/strategy/packages" && method === "GET") {
        const { listPackages, loadPackage } = await import("../strategy/store.js");
        const summaries = listPackages(40);
        const full = req.query?.full === "1" || req.query?.full === "true";
        if (!full) {
          res.json({ packages: summaries });
          return;
        }
        res.json({
          packages: summaries.map((s) => loadPackage(s.id)).filter(Boolean),
        });
        return;
      }

      if (path.startsWith("/api/strategy/packages/") && method === "GET") {
        const { loadPackage } = await import("../strategy/store.js");
        const id = path.replace("/api/strategy/packages/", "").split("/")[0];
        const pkg = loadPackage(id);
        if (!pkg) {
          res.status(404).json({ error: "Strategy package not found" });
          return;
        }
        res.json({ package: pkg });
        return;
      }

      if (path === "/api/strategy/analyze" && method === "POST") {
        const { ContentIntelligenceCore } = await import(
          "../strategy/contentIntelligenceCore.js"
        );
        const topic = String(req.body?.topic || "").trim();
        if (!topic) {
          res.status(400).json({ error: "topic is required" });
          return;
        }
        const depthRaw = String(req.body?.depth || req.body?.researchDepth || "STANDARD")
          .trim()
          .toUpperCase();
        const depth =
          depthRaw === "QUICK" || depthRaw === "DEEP" || depthRaw === "STANDARD"
            ? depthRaw
            : "STANDARD";
        const core = new ContentIntelligenceCore();
        const pkg = await core.analyze({
          topic,
          language: req.body?.language ? String(req.body.language) : undefined,
          category: req.body?.category ? String(req.body.category) : undefined,
          depth,
          brandHints: Array.isArray(req.body?.brandHints)
            ? req.body.brandHints.map(String)
            : undefined,
          allowFreeLlm: !!req.body?.allowFreeLlm,
          usePromptIntelligence: req.body?.usePromptIntelligence !== false,
          qaReportId: req.body?.qaReportId ? String(req.body.qaReportId) : undefined,
          contentPassed:
            typeof req.body?.contentPassed === "boolean" ? req.body.contentPassed : undefined,
          contentScore:
            typeof req.body?.contentScore === "number" ? req.body.contentScore : undefined,
          persist: req.body?.persist !== false,
        });
        res.json({
          package: {
            id: pkg.id,
            engineVersion: pkg.engineVersion,
            createdAt: pkg.createdAt,
            seedTopic: pkg.seedTopic,
            depth: pkg.depth,
            audience: pkg.audience,
            trends: pkg.trends.map((t) => ({
              id: t.id,
              angle: t.angle,
              hookStyle: t.hookStyle,
              status: t.status,
              confidence: t.confidence,
              engagementMetrics: null,
            })),
            scoredTrends: pkg.scoredTrends.map((s) => ({
              trendId: s.trendId,
              topic: s.topic,
              overall: s.overall,
              status: s.status,
              predictedViews: null,
              predictedEngagement: null,
            })),
            opportunities: pkg.opportunities,
            strategy: pkg.strategy,
            ideas: pkg.ideas,
            memory: pkg.memory,
            feedback: {
              itemCount: pkg.feedback.items.length,
              items: pkg.feedback.items,
              qaReportId: pkg.feedback.qaReportId,
              overallFromQa: pkg.feedback.overallFromQa,
              engagementMetrics: null,
              honestyNote: pkg.feedback.honestyNote,
            },
            creativeBriefFeed: pkg.creativeBriefFeed,
            promptHints: {
              used: pkg.promptHints.used,
              source: pkg.promptHints.source,
            },
            agentMapping: pkg.agentMapping,
            limitations: pkg.limitations,
            spendCents: 0,
          },
          spendCents: 0,
        });
        return;
      }

      if (path === "/api/strategy/to-creative" && method === "POST") {
        const { loadPackage } = await import("../strategy/store.js");
        const { ContentIntelligenceCore } = await import(
          "../strategy/contentIntelligenceCore.js"
        );
        const { IntelligentCreativeDirector } = await import(
          "../creative/intelligentCreativeDirector.js"
        );
        const id = String(req.body?.strategyPackageId || req.body?.id || "").trim();
        if (!id) {
          res.status(400).json({ error: "strategyPackageId is required" });
          return;
        }
        const strategyPkg = loadPackage(id);
        if (!strategyPkg) {
          res.status(404).json({ error: "Strategy package not found" });
          return;
        }
        const core = new ContentIntelligenceCore();
        const feed = core.toCreativeDirectorInput(strategyPkg);
        const director = new IntelligentCreativeDirector();
        const creative = await director.compose({
          ...feed,
          durationTargetSec:
            typeof req.body?.durationTargetSec === "number"
              ? req.body.durationTargetSec
              : 22,
          usePromptIntelligence: req.body?.usePromptIntelligence !== false,
          persist: req.body?.persist !== false,
        });
        res.json({
          strategyPackageId: strategyPkg.id,
          creativePackageId: creative.id,
          brief: creative.brief,
          concept: creative.concept,
          spendCents: 0,
        });
        return;
      }

      // ── M23 Character & World Continuity ──
      if (path === "/api/continuity/status" && method === "GET") {
        const { listPackages } = await import("../continuity/store.js");
        const { CONTINUITY_ENGINE_VERSION, CONTINUITY_PACKAGE_VERSION } = await import(
          "../continuity/types.js"
        );
        const { CONTINUITY_AGENT_MAP, assertContinuityNoThirteenthAgent } = await import(
          "../continuity/agentMapping.js"
        );
        const { expectedAgentCount } = await import("../agents/agentRegistry.js");
        assertContinuityNoThirteenthAgent();
        res.json({
          milestone: "M23",
          engineVersion: CONTINUITY_ENGINE_VERSION,
          packageVersion: CONTINUITY_PACKAGE_VERSION,
          agentCount: expectedAgentCount(),
          agentMapping: { ...CONTINUITY_AGENT_MAP },
          evidenceStatuses: [
            "VERIFIED",
            "PARTIALLY_VERIFIED",
            "ESTIMATED",
            "HYPOTHESIS",
            "INSUFFICIENT_EVIDENCE",
            "UNAVAILABLE",
          ],
          spendCents: 0,
          features: {
            continuityCore: true,
            characterBible: true,
            worldBible: true,
            locationContinuity: true,
            propAndAssetContinuity: true,
            relationshipGraph: true,
            worldState: true,
            continuityValidation: true,
            continuityCorrection: true,
            referencePipeline: true,
            m13_2dStableIds: true,
            m19_3dSceneBind: true,
            m17_1PromptIntelligence: true,
            m21StyleNotesBridge: true,
            m22BrandHintsBridge: true,
            optionalFreeProduceStage: true,
            visionSimilarity: false,
            fabricatedSimilarityScores: false,
            noThirteenthAgent: true,
            noTikTokAutoPublish: true,
          },
          recentPackages: listPackages(20),
        });
        return;
      }

      if (path === "/api/continuity/packages" && method === "GET") {
        const { listPackages, loadPackage } = await import("../continuity/store.js");
        const summaries = listPackages(40);
        const full = req.query?.full === "1" || req.query?.full === "true";
        if (!full) {
          res.json({ packages: summaries });
          return;
        }
        res.json({
          packages: summaries.map((s) => loadPackage(s.id)).filter(Boolean),
        });
        return;
      }

      if (path.startsWith("/api/continuity/packages/") && method === "GET") {
        const { loadPackage } = await import("../continuity/store.js");
        const id = path.replace("/api/continuity/packages/", "").split("/")[0];
        const pkg = loadPackage(id);
        if (!pkg) {
          res.status(404).json({ error: "Continuity package not found" });
          return;
        }
        res.json({ package: pkg });
        return;
      }

      if (path === "/api/continuity/resolve" && method === "POST") {
        const { ContinuityCore } = await import("../continuity/continuityCore.js");
        const topic = String(req.body?.topic || "").trim();
        if (!topic) {
          res.status(400).json({ error: "topic is required" });
          return;
        }
        const modeRaw = String(req.body?.mode || "2d").trim().toLowerCase();
        const mode =
          modeRaw === "true3d" || modeRaw === "mixed" || modeRaw === "2d" ? modeRaw : "2d";
        const core = new ContinuityCore();
        const pkg = await core.resolve({
          topic,
          language: req.body?.language ? String(req.body.language) : undefined,
          mode,
          faceless: !!req.body?.faceless,
          sceneCount:
            typeof req.body?.sceneCount === "number" ? req.body.sceneCount : undefined,
          characters: Array.isArray(req.body?.characters) ? req.body.characters : undefined,
          brandHints: Array.isArray(req.body?.brandHints)
            ? req.body.brandHints.map(String)
            : undefined,
          styleCharacterNotes: req.body?.styleCharacterNotes
            ? String(req.body.styleCharacterNotes)
            : undefined,
          locationName: req.body?.locationName ? String(req.body.locationName) : undefined,
          theme: req.body?.theme ? String(req.body.theme) : undefined,
          tone: req.body?.tone ? String(req.body.tone) : undefined,
          usePromptIntelligence: req.body?.usePromptIntelligence !== false,
          autoCorrect: req.body?.autoCorrect !== false,
          persist: req.body?.persist !== false,
        });
        res.json({
          package: pkg,
          spendCents: 0,
        });
        return;
      }

      if (path === "/api/continuity/validate" && method === "POST") {
        const { loadPackage } = await import("../continuity/store.js");
        const { ContinuityCore } = await import("../continuity/continuityCore.js");
        const id = String(req.body?.continuityPackageId || req.body?.id || "").trim();
        if (!id) {
          res.status(400).json({ error: "continuityPackageId is required" });
          return;
        }
        const pkg = loadPackage(id);
        if (!pkg) {
          res.status(404).json({ error: "Continuity package not found" });
          return;
        }
        const report = new ContinuityCore().validatePackage(pkg);
        res.json({
          continuityPackageId: id,
          validation: {
            ...report,
            appearanceSimilarityScore: null,
            appearanceSimilarityStatus: "UNAVAILABLE",
          },
          spendCents: 0,
        });
        return;
      }

      if (path === "/api/continuity/correct" && method === "POST") {
        const { loadPackage } = await import("../continuity/store.js");
        const { ContinuityCore } = await import("../continuity/continuityCore.js");
        const id = String(req.body?.continuityPackageId || req.body?.id || "").trim();
        if (!id) {
          res.status(400).json({ error: "continuityPackageId is required" });
          return;
        }
        const pkg = loadPackage(id);
        if (!pkg) {
          res.status(404).json({ error: "Continuity package not found" });
          return;
        }
        const next = new ContinuityCore().correctPackage(pkg);
        res.json({
          package: next,
          spendCents: 0,
        });
        return;
      }

      if (path === "/api/continuity/to-character" && method === "POST") {
        const { loadPackage } = await import("../continuity/store.js");
        const { ContinuityCore } = await import("../continuity/continuityCore.js");
        const id = String(req.body?.continuityPackageId || req.body?.id || "").trim();
        if (!id) {
          res.status(400).json({ error: "continuityPackageId is required" });
          return;
        }
        const pkg = loadPackage(id);
        if (!pkg) {
          res.status(404).json({ error: "Continuity package not found" });
          return;
        }
        const profiles = new ContinuityCore().toCharacterProfiles(pkg);
        res.json({
          continuityPackageId: id,
          characters: profiles,
          spendCents: 0,
        });
        return;
      }

      if (path === "/api/continuity/bind-scene" && method === "POST") {
        const { loadPackage } = await import("../continuity/store.js");
        const { ContinuityCore } = await import("../continuity/continuityCore.js");
        const id = String(req.body?.continuityPackageId || req.body?.id || "").trim();
        if (!id) {
          res.status(400).json({ error: "continuityPackageId is required" });
          return;
        }
        const pkg = loadPackage(id);
        if (!pkg) {
          res.status(404).json({ error: "Continuity package not found" });
          return;
        }
        const sceneIndex =
          typeof req.body?.sceneIndex === "number" && Number.isFinite(req.body.sceneIndex)
            ? Math.max(1, Math.floor(req.body.sceneIndex))
            : 1;
        const bind = new ContinuityCore().bindScene(pkg, sceneIndex);
        res.json({
          continuityPackageId: id,
          bind,
          spendCents: 0,
        });
        return;
      }

      // ── M24 Cinematic Rendering ──────────────────────────────────────────
      if (path === "/api/cinematic/status" && method === "GET") {
        const { listPackages } = await import("../cinematic/store.js");
        const { CINEMATIC_ENGINE_VERSION, CINEMATIC_PACKAGE_VERSION } = await import(
          "../cinematic/types.js"
        );
        const { CINEMATIC_AGENT_MAP, assertCinematicNoThirteenthAgent } = await import(
          "../cinematic/agentMapping.js"
        );
        const { listCinematicPresets } = await import("../cinematic/presets.js");
        const { effectHonestyCatalog } = await import("../cinematic/cinematicEffects.js");
        const { expectedAgentCount } = await import("../agents/agentRegistry.js");
        const { probeHardware } = await import("../perf/hardwareProbe.js");
        assertCinematicNoThirteenthAgent();
        const hw = probeHardware();
        res.json({
          milestone: "M24",
          engineVersion: CINEMATIC_ENGINE_VERSION,
          packageVersion: CINEMATIC_PACKAGE_VERSION,
          agentCount: expectedAgentCount(),
          agentMapping: { ...CINEMATIC_AGENT_MAP },
          presets: listCinematicPresets().map((p) => ({
            id: p.id,
            width: p.width,
            height: p.height,
            fps: p.fps,
            crf: p.crf,
            description: p.description,
          })),
          effectHonesty: effectHonestyCatalog(),
          hardware: {
            cpuModel: hw.cpuModel,
            logicalCpus: hw.logicalCpus,
            totalMemGb: Math.round(hw.totalMemGb * 100) / 100,
            gpuName: hw.gpu.name,
            gpuVramMiB: hw.gpu.memoryTotalMiB,
            offlineRaster: "cpu_software",
            gpuOffline: "unimplemented",
            dualXeon120GbNarrative: false,
          },
          spendCents: 0,
          features: {
            cinematicRenderCore: true,
            renderStrategyEngine: true,
            cinematicCamera: true,
            cinematicLighting: true,
            cinematicMotion: true,
            cinematicCompositing: true,
            cinematicEffects: true,
            cinematicColor: true,
            renderOptimization: true,
            renderQualityM20: true,
            hybridCompositing: true,
            adaptiveScheduler: true,
            presets: true,
            optionalFreeProduceStage: true,
            noThirteenthAgent: true,
            noTikTokAutoPublish: true,
          },
          recentPackages: listPackages(20),
        });
        return;
      }

      if (path === "/api/cinematic/packages" && method === "GET") {
        const { listPackages, loadPackage } = await import("../cinematic/store.js");
        const summaries = listPackages(40);
        const full = req.query?.full === "1" || req.query?.full === "true";
        if (!full) {
          res.json({ packages: summaries });
          return;
        }
        res.json({
          packages: summaries.map((s) => loadPackage(s.id)).filter(Boolean),
        });
        return;
      }

      if (path.startsWith("/api/cinematic/packages/") && method === "GET") {
        const { loadPackage } = await import("../cinematic/store.js");
        const id = path.replace("/api/cinematic/packages/", "").split("/")[0];
        const pkg = loadPackage(id);
        if (!pkg) {
          res.status(404).json({ error: "Cinematic package not found" });
          return;
        }
        res.json({ package: pkg });
        return;
      }

      if (path === "/api/cinematic/presets" && method === "GET") {
        const { listCinematicPresets } = await import("../cinematic/presets.js");
        res.json({ presets: listCinematicPresets() });
        return;
      }

      if (path === "/api/cinematic/compose" && method === "POST") {
        const { CinematicRenderCore } = await import("../cinematic/cinematicRenderCore.js");
        const topic = String(req.body?.topic || "").trim();
        if (!topic) {
          res.status(400).json({ error: "topic is required" });
          return;
        }
        const presetRaw = String(req.body?.preset || "STANDARD").toUpperCase();
        const preset =
          presetRaw === "PREVIEW" ||
          presetRaw === "STANDARD" ||
          presetRaw === "CINEMATIC" ||
          presetRaw === "MAXIMUM"
            ? presetRaw
            : "STANDARD";
        const methodRaw = String(req.body?.method || "").trim();
        const method =
          methodRaw === "vp_25d" ||
          methodRaw === "vp_true3d" ||
          methodRaw === "classic_2d_ffmpeg" ||
          methodRaw === "hybrid"
            ? methodRaw
            : undefined;
        const executeRender = req.body?.executeRender !== false;
        const workDir = req.body?.workDir
          ? String(req.body.workDir)
          : undefined;
        const core = new CinematicRenderCore();
        const pkg = await core.compose({
          topic,
          language: req.body?.language ? String(req.body.language) : undefined,
          preset,
          method,
          cameraMove: req.body?.cameraMove ? String(req.body.cameraMove) : undefined,
          lightingLook: req.body?.lightingLook,
          durationSec:
            typeof req.body?.durationSec === "number" ? req.body.durationSec : undefined,
          workDir,
          executeRender,
          persist: req.body?.persist !== false,
          runM20Quality: req.body?.runM20Quality !== false,
          platePath: req.body?.platePath ? String(req.body.platePath) : undefined,
        });
        res.json({
          package: pkg,
          spendCents: 0,
        });
        return;
      }

      if (path === "/api/cinematic/plan" && method === "POST") {
        const { RenderStrategyEngine } = await import("../cinematic/renderStrategyEngine.js");
        const topic = String(req.body?.topic || "").trim();
        if (!topic) {
          res.status(400).json({ error: "topic is required" });
          return;
        }
        const strategy = new RenderStrategyEngine().plan({
          topic,
          preset: req.body?.preset,
          method: req.body?.method,
          cameraMove: req.body?.cameraMove,
          lightingLook: req.body?.lightingLook,
          platePath: req.body?.platePath,
        });
        res.json({ strategy, spendCents: 0 });
        return;
      }

      // ── M25 Adaptive Creative Learning ────────────────────────────────────
      if (path === "/api/learning/status" && method === "GET") {
        const { listPackages, loadLearningMemory } = await import("../learning/store.js");
        const { LEARNING_ENGINE_VERSION, LEARNING_PACKAGE_VERSION } = await import(
          "../learning/types.js"
        );
        const { LEARNING_AGENT_MAP, assertLearningNoThirteenthAgent } = await import(
          "../learning/agentMapping.js"
        );
        const { listLearningExperiments } = await import("../learning/experiments.js");
        const { PromptVersionControl } = await import("../learning/promptVersionControl.js");
        const { expectedAgentCount } = await import("../agents/agentRegistry.js");
        assertLearningNoThirteenthAgent();
        const promptVersions = new PromptVersionControl().snapshot();
        res.json({
          milestone: "M25",
          engineVersion: LEARNING_ENGINE_VERSION,
          packageVersion: LEARNING_PACKAGE_VERSION,
          agentCount: expectedAgentCount(),
          agentMapping: { ...LEARNING_AGENT_MAP },
          modes: ["OBSERVE", "RECOMMEND", "GUARDED"],
          promptVersions,
          spendCents: 0,
          modelWeightTraining: false,
          trainingClaim: "none",
          features: {
            adaptiveLearningCore: true,
            productionKnowledge: true,
            creativeLearning: true,
            productionLearning: true,
            audienceLearning: true,
            feedbackInterpretation: true,
            learningEvaluation: true,
            adaptiveOptimization: true,
            learningMemory: true,
            learningGovernance: true,
            experiments: true,
            promptVersionRollback: true,
            m22m24Hooks: true,
            optionalFreeProduceStage: true,
            noThirteenthAgent: true,
            noTikTokAutoPublish: true,
            noFabricatedMetrics: true,
          },
          tikTokAnalyticsDefault: "NOT_CONNECTED",
          memoryCount: loadLearningMemory().length,
          experimentCount: listLearningExperiments().length,
          recentPackages: listPackages(20),
        });
        return;
      }

      if (path === "/api/learning/packages" && method === "GET") {
        const { listPackages, loadPackage } = await import("../learning/store.js");
        const summaries = listPackages(40);
        const full = req.query?.full === "1" || req.query?.full === "true";
        if (!full) {
          res.json({ packages: summaries });
          return;
        }
        res.json({
          packages: summaries.map((s) => loadPackage(s.id)).filter(Boolean),
        });
        return;
      }

      if (path.startsWith("/api/learning/packages/") && method === "GET") {
        const { loadPackage } = await import("../learning/store.js");
        const id = path.replace("/api/learning/packages/", "").split("/")[0];
        const pkg = loadPackage(id);
        if (!pkg) {
          res.status(404).json({ error: "Learning package not found" });
          return;
        }
        res.json({ package: pkg });
        return;
      }

      if (path === "/api/learning/memory" && method === "GET") {
        const { loadLearningMemory } = await import("../learning/store.js");
        res.json({ memory: loadLearningMemory().slice(0, 100) });
        return;
      }

      if (path === "/api/learning/experiments" && method === "GET") {
        const { listLearningExperiments } = await import("../learning/experiments.js");
        res.json({ experiments: listLearningExperiments() });
        return;
      }

      if (path === "/api/learning/experiments" && method === "POST") {
        const { createLearningExperiment } = await import("../learning/experiments.js");
        try {
          const exp = createLearningExperiment({
            name: String(req.body?.name || "Untitled learning experiment"),
            hypothesis: String(req.body?.hypothesis || ""),
            variants: Array.isArray(req.body?.variants) ? req.body.variants : [],
            metricsSource: req.body?.metricsSource === "imported" ? "imported" : "none",
            promptVersion: req.body?.promptVersion ? String(req.body.promptVersion) : undefined,
          });
          res.status(201).json({ experiment: exp, fabricatedResults: false, spendCents: 0 });
        } catch (err) {
          res.status(400).json({ error: err instanceof Error ? err.message : String(err) });
        }
        return;
      }

      if (path === "/api/learning/prompt-versions" && method === "GET") {
        const { PromptVersionControl } = await import("../learning/promptVersionControl.js");
        res.json({
          promptVersions: new PromptVersionControl().snapshot(),
          modelWeightTraining: false,
        });
        return;
      }

      if (path === "/api/learning/prompt-rollback" && method === "POST") {
        const { PromptVersionControl } = await import("../learning/promptVersionControl.js");
        const version = String(req.body?.version || "").trim();
        if (!version) {
          res.status(400).json({ error: "version is required" });
          return;
        }
        try {
          const promptVersions = new PromptVersionControl().rollbackTo(
            version,
            String(req.body?.reason || "api_guarded_rollback")
          );
          res.json({
            promptVersions,
            modelWeightTraining: false,
            trainingClaim: "none",
            spendCents: 0,
          });
        } catch (err) {
          res.status(400).json({ error: err instanceof Error ? err.message : String(err) });
        }
        return;
      }

      if (path === "/api/learning/learn" && method === "POST") {
        const { AdaptiveLearningCore } = await import("../learning/adaptiveLearningCore.js");
        const topic = String(req.body?.topic || "").trim();
        if (!topic) {
          res.status(400).json({ error: "topic is required" });
          return;
        }
        const modeRaw = String(req.body?.mode || "OBSERVE").toUpperCase();
        const mode =
          modeRaw === "RECOMMEND" || modeRaw === "GUARDED" || modeRaw === "OBSERVE"
            ? modeRaw
            : "OBSERVE";
        const core = new AdaptiveLearningCore();
        const pkg = await core.learn({
          topic,
          mode,
          jobId: req.body?.jobId ? String(req.body.jobId) : undefined,
          workflowId: req.body?.workflowId ? String(req.body.workflowId) : undefined,
          visualPassed:
            typeof req.body?.visualPassed === "boolean" ? req.body.visualPassed : undefined,
          audioPassed:
            typeof req.body?.audioPassed === "boolean" ? req.body.audioPassed : undefined,
          contentPassed:
            typeof req.body?.contentPassed === "boolean" ? req.body.contentPassed : undefined,
          qaOverall: req.body?.qaOverall != null ? String(req.body.qaOverall) : undefined,
          productionSuccess:
            typeof req.body?.productionSuccess === "boolean"
              ? req.body.productionSuccess
              : undefined,
          creativeFeedbackItems: Array.isArray(req.body?.creativeFeedbackItems)
            ? req.body.creativeFeedbackItems
            : undefined,
          importedAudienceMetrics: req.body?.importedAudienceMetrics || null,
          nicheHints: Array.isArray(req.body?.nicheHints) ? req.body.nicheHints : undefined,
          hooks: req.body?.hooks && typeof req.body.hooks === "object" ? req.body.hooks : undefined,
          createExperiment: req.body?.createExperiment !== false,
          applyGuardedPromptRollback: !!req.body?.applyGuardedPromptRollback,
          guardedPromptTargetVersion: req.body?.guardedPromptTargetVersion
            ? String(req.body.guardedPromptTargetVersion)
            : undefined,
          persist: req.body?.persist !== false,
        });
        res.json({
          package: pkg,
          spendCents: 0,
          modelWeightTraining: false,
          trainingClaim: "none",
        });
        return;
      }

      // ── M26 Autonomous Studio (MasterOrchestrator) ─────────────────────────
      if (path === "/api/studio/status" && method === "GET") {
        const { listProductions, loadReliability } = await import("../studio/store.js");
        const { STUDIO_ENGINE_VERSION, STUDIO_PACKAGE_VERSION } = await import("../studio/types.js");
        const { STUDIO_AGENT_MAP, assertStudioNoThirteenthAgent } = await import(
          "../studio/agentMapping.js"
        );
        const { expectedAgentCount } = await import("../agents/agentRegistry.js");
        assertStudioNoThirteenthAgent();
        res.json({
          milestone: "M26",
          engineVersion: STUDIO_ENGINE_VERSION,
          packageVersion: STUDIO_PACKAGE_VERSION,
          agentCount: expectedAgentCount(),
          agentMapping: { ...STUDIO_AGENT_MAP },
          modes: ["MANUAL", "ASSISTED", "AUTONOMOUS", "BATCH", "SERIES"],
          spendCents: 0,
          tikTokAutoPublish: false,
          fabricatedStatus: false,
          features: {
            masterOrchestrator: true,
            requestUnderstanding: true,
            productionPlanning: true,
            persistentDag: true,
            agentRegistry: true,
            agentDispatcher: true,
            communicationBus: true,
            agentMemoryContext: true,
            resultValidation: true,
            conflictResolution: true,
            productionCompletion: true,
            agentReliability: true,
            m18RecoveryHooks: true,
            m25LearningFeedbackHooks: true,
            optionalFreeProduceStage: true,
            noThirteenthAgent: true,
            noTikTokAutoPublish: true,
            jobsRemainsMonitor: true,
            virtualStudioSeparate: true,
          },
          reliability: loadReliability(),
          recentProductions: listProductions(20),
        });
        return;
      }

      if (path === "/api/studio/productions" && method === "GET") {
        const { listProductions, loadProduction } = await import("../studio/store.js");
        const summaries = listProductions(40);
        const full = req.query?.full === "1" || req.query?.full === "true";
        if (!full) {
          res.json({ productions: summaries });
          return;
        }
        res.json({
          productions: summaries.map((s) => loadProduction(s.id)).filter(Boolean),
        });
        return;
      }

      if (path.startsWith("/api/studio/productions/") && method === "GET") {
        const { loadProduction } = await import("../studio/store.js");
        const id = path.replace("/api/studio/productions/", "").split("/")[0];
        const prod = loadProduction(id);
        if (!prod) {
          res.status(404).json({ error: "Studio production not found" });
          return;
        }
        res.json({ production: prod });
        return;
      }

      if (path === "/api/studio/reliability" && method === "GET") {
        const { loadReliability } = await import("../studio/store.js");
        res.json({ reliability: loadReliability(), fabricated: false });
        return;
      }

      if (path === "/api/studio/orchestrate" && method === "POST") {
        const { MasterOrchestrator } = await import("../studio/masterOrchestrator.js");
        const topic = String(req.body?.topic || req.body?.brief?.topic || "").trim();
        if (!topic && !req.body?.productionId) {
          res.status(400).json({ error: "topic (or brief.topic) is required unless resuming productionId" });
          return;
        }
        try {
          const orch = new MasterOrchestrator();
          const result = await orch.orchestrate({
            brief: {
              topic: topic || "resume",
              niche: req.body?.niche || req.body?.brief?.niche,
              goal: req.body?.goal || req.body?.brief?.goal,
              count: req.body?.count ?? req.body?.brief?.count,
              language: req.body?.language || req.body?.brief?.language,
              durationTargetSec:
                req.body?.durationTargetSec ?? req.body?.brief?.durationTargetSec,
              seriesTitle: req.body?.seriesTitle || req.body?.brief?.seriesTitle,
              notes: req.body?.notes || req.body?.brief?.notes,
            },
            mode: req.body?.mode,
            approve: !!req.body?.approve,
            productionId: req.body?.productionId ? String(req.body.productionId) : undefined,
            dispatch: req.body?.dryRun ? { dryRun: true } : undefined,
            jobId: req.body?.jobId ? String(req.body.jobId) : undefined,
            tryHeal: !!req.body?.tryHeal,
            persist: req.body?.persist !== false,
            briefs: Array.isArray(req.body?.briefs) ? req.body.briefs : undefined,
          });
          if ("productions" in result) {
            res.json({
              batch: result,
              spendCents: 0,
              tikTokAutoPublish: false,
              fabricatedStatus: false,
            });
          } else {
            res.json({
              production: result,
              spendCents: 0,
              tikTokAutoPublish: false,
              fabricatedStatus: false,
            });
          }
        } catch (err) {
          res.status(400).json({ error: err instanceof Error ? err.message : String(err) });
        }
        return;
      }

      // ── M27 Creator Studio (aggregation over M17–M26; not a new engine) ─────
      if (path === "/api/creator-studio/status" && method === "GET") {
        const { creatorStudioCore } = await import("../creatorStudio/creatorStudioCore.js");
        res.json(creatorStudioCore.status());
        return;
      }

      if (path === "/api/creator-studio/dashboard" && method === "GET") {
        const { creatorStudioCore } = await import("../creatorStudio/creatorStudioCore.js");
        const scope = scopedUserFilter(user);
        const whereUser = scope.admin ? "" : " WHERE user_id = ?";
        const params = scope.admin ? [] : [scope.userId!];
        const andOrWhere = whereUser ? `${whereUser} AND` : " WHERE";
        const total = (
          this.db.prepare(`SELECT COUNT(*) AS c FROM video_jobs${whereUser}`).get(...params) as {
            c: number;
          }
        ).c;
        const inProgress = (
          this.db
            .prepare(
              `SELECT COUNT(*) AS c FROM video_jobs${andOrWhere} status IN (
                 ${videoJobInProgressSqlList()}
               )`
            )
            .get(...params) as { c: number }
        ).c;
        const completed = (
          this.db
            .prepare(
              `SELECT COUNT(*) AS c FROM video_jobs${andOrWhere} status IN (${videoJobCompletedSqlList()})`
            )
            .get(...params) as { c: number }
        ).c;
        const failed = (
          this.db
            .prepare(
              `SELECT COUNT(*) AS c FROM video_jobs${andOrWhere} status IN (${videoJobFailedSqlList()})`
            )
            .get(...params) as { c: number }
        ).c;
        const dashboard = await creatorStudioCore.buildDashboard({
          totalVideos: total,
          inProgress,
          completed,
          failed,
          source: "video_jobs",
        });
        res.json(dashboard);
        return;
      }

      if (path === "/api/creator-studio/projects" && method === "GET") {
        const { creatorStudioCore } = await import("../creatorStudio/creatorStudioCore.js");
        const full = req.query?.full === "1" || req.query?.full === "true";
        const summaries = creatorStudioCore.listProjects(40);
        if (!full) {
          res.json({ projects: summaries });
          return;
        }
        res.json({
          projects: summaries.map((s) => creatorStudioCore.getProject(s.id)).filter(Boolean),
        });
        return;
      }

      if (path === "/api/creator-studio/projects" && method === "POST") {
        const { creatorStudioCore } = await import("../creatorStudio/creatorStudioCore.js");
        try {
          const project = creatorStudioCore.createProject(req.body || {});
          res.json({ project, spendCents: 0, fabricatedMetrics: false });
        } catch (err) {
          res.status(400).json({ error: err instanceof Error ? err.message : String(err) });
        }
        return;
      }

      if (path.startsWith("/api/creator-studio/projects/") && method === "GET") {
        const { creatorStudioCore } = await import("../creatorStudio/creatorStudioCore.js");
        const id = path.replace("/api/creator-studio/projects/", "").split("/")[0];
        const project = creatorStudioCore.getProject(id);
        if (!project) {
          res.status(404).json({ error: "Project not found" });
          return;
        }
        res.json({ project });
        return;
      }

      if (path.startsWith("/api/creator-studio/projects/") && method === "PATCH") {
        const { creatorStudioCore } = await import("../creatorStudio/creatorStudioCore.js");
        const id = path.replace("/api/creator-studio/projects/", "").split("/")[0];
        try {
          const project = creatorStudioCore.updateProject(id, req.body || {});
          res.json({ project, spendCents: 0, fabricatedMetrics: false });
        } catch (err) {
          res.status(400).json({ error: err instanceof Error ? err.message : String(err) });
        }
        return;
      }

      if (path === "/api/creator-studio/campaigns" && method === "GET") {
        const { creatorStudioCore } = await import("../creatorStudio/creatorStudioCore.js");
        const full = req.query?.full === "1" || req.query?.full === "true";
        const summaries = creatorStudioCore.listCampaigns(40);
        if (!full) {
          res.json({ campaigns: summaries });
          return;
        }
        res.json({
          campaigns: summaries.map((s) => creatorStudioCore.getCampaign(s.id)).filter(Boolean),
        });
        return;
      }

      if (path === "/api/creator-studio/campaigns" && method === "POST") {
        const { creatorStudioCore } = await import("../creatorStudio/creatorStudioCore.js");
        try {
          const campaign = creatorStudioCore.createCampaign(req.body || {});
          res.json({ campaign, spendCents: 0, fabricatedMetrics: false });
        } catch (err) {
          res.status(400).json({ error: err instanceof Error ? err.message : String(err) });
        }
        return;
      }

      if (path.startsWith("/api/creator-studio/campaigns/") && method === "GET") {
        const { creatorStudioCore } = await import("../creatorStudio/creatorStudioCore.js");
        const id = path.replace("/api/creator-studio/campaigns/", "").split("/")[0];
        const campaign = creatorStudioCore.getCampaign(id);
        if (!campaign) {
          res.status(404).json({ error: "Campaign not found" });
          return;
        }
        res.json({ campaign });
        return;
      }

      if (path === "/api/creator-studio/series" && method === "GET") {
        const { creatorStudioCore } = await import("../creatorStudio/creatorStudioCore.js");
        const full = req.query?.full === "1" || req.query?.full === "true";
        const summaries = creatorStudioCore.listSeries(40);
        if (!full) {
          res.json({ series: summaries });
          return;
        }
        res.json({
          series: summaries.map((s) => creatorStudioCore.getSeries(s.id)).filter(Boolean),
        });
        return;
      }

      if (path === "/api/creator-studio/series" && method === "POST") {
        const { creatorStudioCore } = await import("../creatorStudio/creatorStudioCore.js");
        try {
          const series = creatorStudioCore.createSeries(req.body || {});
          res.json({ series, spendCents: 0, fabricatedMetrics: false });
        } catch (err) {
          res.status(400).json({ error: err instanceof Error ? err.message : String(err) });
        }
        return;
      }

      if (path.startsWith("/api/creator-studio/series/") && method === "GET") {
        const { creatorStudioCore } = await import("../creatorStudio/creatorStudioCore.js");
        const id = path.replace("/api/creator-studio/series/", "").split("/")[0];
        const series = creatorStudioCore.getSeries(id);
        if (!series) {
          res.status(404).json({ error: "Series not found" });
          return;
        }
        res.json({ series });
        return;
      }

      if (path === "/api/creator-studio/storyboard" && method === "GET") {
        const { creatorStudioCore } = await import("../creatorStudio/creatorStudioCore.js");
        const creativePackageId = String(req.query?.creativePackageId || "").trim();
        if (!creativePackageId) {
          res.status(400).json({ error: "creativePackageId query is required" });
          return;
        }
        try {
          res.json({ storyboard: creatorStudioCore.getStoryboard(creativePackageId) });
        } catch (err) {
          res.status(404).json({ error: err instanceof Error ? err.message : String(err) });
        }
        return;
      }

      if (path === "/api/creator-studio/library" && method === "GET") {
        const { creatorStudioCore } = await import("../creatorStudio/creatorStudioCore.js");
        res.json({ library: creatorStudioCore.getLibrary(40) });
        return;
      }

      if (path === "/api/creator-studio/review" && method === "GET") {
        const { creatorStudioCore } = await import("../creatorStudio/creatorStudioCore.js");
        const jobId = req.query?.jobId ? String(req.query.jobId) : undefined;
        let jobTopic: string | undefined;
        let jobStatus: string | undefined;
        let videoPath: string | undefined;
        if (jobId) {
          const job = this.db.prepare("SELECT * FROM video_jobs WHERE id = ?").get(jobId) as
            | (Record<string, unknown> & { user_id: string; topic?: string; status?: string })
            | undefined;
          if (!job || canAccessResource(user, job.user_id) === "deny") {
            res.status(404).json({ error: "Job not found" });
            return;
          }
          jobTopic = job.topic ? String(job.topic) : undefined;
          jobStatus = job.status ? String(job.status) : undefined;
          const render = this.db
            .prepare(
              `SELECT local_path, output_url FROM render_jobs
               WHERE video_job_id = ? AND status = 'completed'
               ORDER BY created_at DESC LIMIT 1`
            )
            .get(jobId) as { local_path?: string | null; output_url?: string | null } | undefined;
          const wf = this.db
            .prepare(
              `SELECT state_json FROM workflows WHERE video_job_id = ? ORDER BY created_at DESC LIMIT 1`
            )
            .get(jobId) as { state_json?: string } | undefined;
          videoPath = render?.local_path || render?.output_url || undefined;
          if ((!videoPath || String(videoPath).startsWith("http")) && wf?.state_json) {
            try {
              const st = JSON.parse(wf.state_json) as { data?: { outputPath?: string } };
              if (st.data?.outputPath) videoPath = st.data.outputPath;
            } catch {
              /* ignore */
            }
          }
        }
        const review = creatorStudioCore.buildReview({
          jobId,
          videoPath: req.query?.videoPath ? String(req.query.videoPath) : videoPath,
          qaReportId: req.query?.qaReportId ? String(req.query.qaReportId) : undefined,
          cinematicPackageId: req.query?.cinematicPackageId
            ? String(req.query.cinematicPackageId)
            : undefined,
          jobTopic,
          jobStatus,
        });
        res.json({ review });
        return;
      }

      if (path === "/api/creator-studio/control" && method === "GET") {
        const { creatorStudioCore } = await import("../creatorStudio/creatorStudioCore.js");
        const control = await creatorStudioCore.buildControl();
        res.json(control);
        return;
      }

      // ── M28 Distribution (adaptation / calendar / gated publish; not a new agent) ─
      if (path === "/api/distribution/status" && method === "GET") {
        const { distributionCore } = await import("../distribution/distributionCore.js");
        res.json(distributionCore.status());
        return;
      }

      if (path === "/api/distribution/capabilities" && method === "GET") {
        const { distributionCore } = await import("../distribution/distributionCore.js");
        res.json(distributionCore.capabilities());
        return;
      }

      if (path === "/api/distribution/workspace" && method === "GET") {
        const { distributionCore } = await import("../distribution/distributionCore.js");
        res.json(distributionCore.workspaceSummary());
        return;
      }

      if (path === "/api/distribution/variants" && method === "GET") {
        const { distributionCore } = await import("../distribution/distributionCore.js");
        const full = req.query?.full === "1" || req.query?.full === "true";
        const summaries = distributionCore.listVariants(40);
        if (!full) {
          res.json({ packages: summaries, fabricatedMetrics: false, spendCents: 0 });
          return;
        }
        res.json({
          packages: summaries
            .map((s) => distributionCore.getVariantPackage(s.id))
            .filter(Boolean),
          fabricatedMetrics: false,
          spendCents: 0,
        });
        return;
      }

      if (path === "/api/distribution/variants" && method === "POST") {
        const { distributionCore } = await import("../distribution/distributionCore.js");
        try {
          const pkg = await distributionCore.createVariants(req.body || {});
          res.json({ package: pkg, spendCents: 0, fabricatedMetrics: false });
        } catch (err) {
          res.status(400).json({ error: err instanceof Error ? err.message : String(err) });
        }
        return;
      }

      if (path.startsWith("/api/distribution/variants/") && method === "GET") {
        const { distributionCore } = await import("../distribution/distributionCore.js");
        const id = path.replace("/api/distribution/variants/", "").split("/")[0];
        const pkg = distributionCore.getVariantPackage(id);
        if (!pkg) {
          res.status(404).json({ error: "Variant package not found" });
          return;
        }
        res.json({ package: pkg });
        return;
      }

      if (path === "/api/distribution/metadata" && method === "POST") {
        const { distributionCore } = await import("../distribution/distributionCore.js");
        try {
          const platforms = Array.isArray(req.body?.platforms)
            ? req.body.platforms
            : ["tiktok", "instagram", "youtube"];
          const metadata = distributionCore.buildMetadata(platforms, req.body || {});
          res.json({ metadata, spendCents: 0, fabricatedMetrics: false });
        } catch (err) {
          res.status(400).json({ error: err instanceof Error ? err.message : String(err) });
        }
        return;
      }

      if (path === "/api/distribution/calendar" && method === "GET") {
        const { distributionCore } = await import("../distribution/distributionCore.js");
        res.json({
          entries: distributionCore.listCalendar(80),
          fabricatedMetrics: false,
          spendCents: 0,
        });
        return;
      }

      if (path === "/api/distribution/calendar" && method === "POST") {
        const { distributionCore } = await import("../distribution/distributionCore.js");
        try {
          const entry = distributionCore.schedule(req.body || {});
          res.json({ entry, spendCents: 0, fabricatedMetrics: false, publishedLive: false });
        } catch (err) {
          res.status(400).json({ error: err instanceof Error ? err.message : String(err) });
        }
        return;
      }

      if (path.startsWith("/api/distribution/calendar/") && method === "GET") {
        const { distributionCore } = await import("../distribution/distributionCore.js");
        const id = path.replace("/api/distribution/calendar/", "").split("/")[0];
        const entry = distributionCore.getCalendarEntry(id);
        if (!entry) {
          res.status(404).json({ error: "Calendar entry not found" });
          return;
        }
        res.json({ entry });
        return;
      }

      if (path === "/api/distribution/approvals" && method === "POST") {
        const { distributionCore } = await import("../distribution/distributionCore.js");
        try {
          const approval = distributionCore.createApproval(req.body || {});
          res.json({ approval, spendCents: 0, fabricatedMetrics: false });
        } catch (err) {
          res.status(400).json({ error: err instanceof Error ? err.message : String(err) });
        }
        return;
      }

      if (path.startsWith("/api/distribution/approvals/") && method === "POST") {
        const { distributionCore } = await import("../distribution/distributionCore.js");
        const id = path.replace("/api/distribution/approvals/", "").split("/")[0];
        const action = path.replace(`/api/distribution/approvals/${id}/`, "").split("/")[0];
        try {
          if (action === "decide") {
            const decision = req.body?.decision === "rejected" ? "rejected" : "approved";
            const approval = distributionCore.decideApproval(id, decision, req.body?.reason);
            res.json({ approval, spendCents: 0, fabricatedMetrics: false });
            return;
          }
          if (action === "publish" || action === "attempt") {
            const result = await distributionCore.attemptPublish({
              approvalId: id,
              videoJobId: req.body?.videoJobId,
              forceDryRun: req.body?.forceDryRun,
            });
            res.json(result);
            return;
          }
          res.status(404).json({ error: "Unknown approval action" });
        } catch (err) {
          res.status(400).json({ error: err instanceof Error ? err.message : String(err) });
        }
        return;
      }

      if (path === "/api/distribution/analytics" && method === "GET") {
        const { distributionCore } = await import("../distribution/distributionCore.js");
        const platforms = req.query?.platform
          ? [String(req.query.platform)]
          : undefined;
        res.json(distributionCore.analytics(platforms as never));
        return;
      }

      // ——— M29 Business Intelligence ———
      if (path === "/api/business-intelligence/status" && method === "GET") {
        const { businessIntelligenceCore } = await import("../businessIntelligence/businessIntelligenceCore.js");
        res.json(businessIntelligenceCore.status());
        return;
      }

      if (path === "/api/business-intelligence/workspace" && method === "GET") {
        const { businessIntelligenceCore } = await import("../businessIntelligence/businessIntelligenceCore.js");
        res.json(businessIntelligenceCore.workspaceSummary());
        return;
      }

      if (path === "/api/business-intelligence/packages" && method === "GET") {
        const { businessIntelligenceCore } = await import("../businessIntelligence/businessIntelligenceCore.js");
        const full = req.query?.full === "1" || req.query?.full === "true";
        const summaries = businessIntelligenceCore.listPackages(40);
        if (!full) {
          res.json({ packages: summaries, fabricatedMetrics: false, spendCents: 0 });
          return;
        }
        res.json({
          packages: summaries
            .map((s) => businessIntelligenceCore.getPackage(s.id))
            .filter(Boolean),
          fabricatedMetrics: false,
          spendCents: 0,
        });
        return;
      }

      if (path.startsWith("/api/business-intelligence/packages/") && method === "GET") {
        const { businessIntelligenceCore } = await import("../businessIntelligence/businessIntelligenceCore.js");
        const id = path.replace("/api/business-intelligence/packages/", "").split("/")[0];
        const pkg = businessIntelligenceCore.getPackage(id);
        if (!pkg) {
          res.status(404).json({ error: "BI package not found" });
          return;
        }
        res.json({ package: pkg, fabricatedMetrics: false, spendCents: 0 });
        return;
      }

      if (path === "/api/business-intelligence/analyze" && method === "POST") {
        const { businessIntelligenceCore } = await import("../businessIntelligence/businessIntelligenceCore.js");
        try {
          const pkg = await businessIntelligenceCore.analyzeAndPersist(req.body || {});
          res.json({ package: pkg, spendCents: 0, fabricatedMetrics: false });
        } catch (err) {
          res.status(400).json({ error: err instanceof Error ? err.message : String(err) });
        }
        return;
      }

      if (path === "/api/business-intelligence/revenue" && method === "GET") {
        const { businessIntelligenceCore } = await import("../businessIntelligence/businessIntelligenceCore.js");
        res.json(businessIntelligenceCore.revenue());
        return;
      }

      if (path === "/api/business-intelligence/performance" && method === "GET") {
        const { businessIntelligenceCore } = await import("../businessIntelligence/businessIntelligenceCore.js");
        const videoJobId = req.query?.videoJobId ? String(req.query.videoJobId) : undefined;
        res.json({
          report: businessIntelligenceCore.videoPerformance(videoJobId),
          fabricatedMetrics: false,
          spendCents: 0,
        });
        return;
      }

      if (path === "/api/business-intelligence/campaigns" && method === "GET") {
        const { campaignAnalyzer } = await import("../businessIntelligence/campaignAnalyzer.js");
        res.json({
          campaigns: campaignAnalyzer.analyzeAll(40),
          fabricatedMetrics: false,
          spendCents: 0,
        });
        return;
      }

      if (path.startsWith("/api/business-intelligence/campaigns/") && method === "GET") {
        const { businessIntelligenceCore } = await import("../businessIntelligence/businessIntelligenceCore.js");
        const id = path.replace("/api/business-intelligence/campaigns/", "").split("/")[0];
        const report = businessIntelligenceCore.campaign(id);
        if (!report) {
          res.status(404).json({ error: "Campaign BI report not found" });
          return;
        }
        res.json({ campaign: report, fabricatedMetrics: false, spendCents: 0 });
        return;
      }

      if (path === "/api/business-intelligence/series" && method === "GET") {
        const { seriesAnalyzer } = await import("../businessIntelligence/seriesAnalyzer.js");
        res.json({
          series: seriesAnalyzer.analyzeAll(40),
          fabricatedMetrics: false,
          spendCents: 0,
        });
        return;
      }

      if (path.startsWith("/api/business-intelligence/series/") && method === "GET") {
        const { businessIntelligenceCore } = await import("../businessIntelligence/businessIntelligenceCore.js");
        const id = path.replace("/api/business-intelligence/series/", "").split("/")[0];
        const report = businessIntelligenceCore.series(id);
        if (!report) {
          res.status(404).json({ error: "Series BI report not found" });
          return;
        }
        res.json({ series: report, fabricatedMetrics: false, spendCents: 0 });
        return;
      }

      if (path === "/api/business-intelligence/efficiency" && method === "GET") {
        const { businessIntelligenceCore } = await import("../businessIntelligence/businessIntelligenceCore.js");
        res.json({
          efficiency: businessIntelligenceCore.productionEfficiency(),
          fabricatedMetrics: false,
          spendCents: 0,
        });
        return;
      }

      if (path === "/api/business-intelligence/strategy" && method === "GET") {
        const { businessIntelligenceCore } = await import("../businessIntelligence/businessIntelligenceCore.js");
        res.json({
          strategy: businessIntelligenceCore.strategy(),
          fabricatedMetrics: false,
          spendCents: 0,
        });
        return;
      }

      if (path === "/api/business-intelligence/experiments" && method === "GET") {
        const { businessIntelligenceCore } = await import("../businessIntelligence/businessIntelligenceCore.js");
        res.json({
          experiments: businessIntelligenceCore.experiments(),
          fabricatedMetrics: false,
          spendCents: 0,
        });
        return;
      }

      if (path === "/api/business-intelligence/advisor" && method === "GET") {
        const { businessIntelligenceCore } = await import("../businessIntelligence/businessIntelligenceCore.js");
        const ws = businessIntelligenceCore.buildWorkspace();
        res.json({ advisor: ws.advisor, fabricatedMetrics: false, spendCents: 0 });
        return;
      }

      // ——— M30 Creative Autopilot ———
      if (path === "/api/autopilot/status" && method === "GET") {
        const { autopilotCore } = await import("../autopilot/autopilotCore.js");
        res.json(autopilotCore.status());
        return;
      }

      if (path === "/api/autopilot/policy" && method === "GET") {
        const { autopilotCore } = await import("../autopilot/autopilotCore.js");
        res.json(autopilotCore.policy());
        return;
      }

      if (path === "/api/autopilot/policy" && method === "POST") {
        const { autopilotCore } = await import("../autopilot/autopilotCore.js");
        try {
          res.json(autopilotCore.setPolicy(req.body || {}));
        } catch (err) {
          res.status(400).json({ error: err instanceof Error ? err.message : String(err) });
        }
        return;
      }

      if (path === "/api/autopilot/workspace" && method === "GET") {
        const { autopilotCore } = await import("../autopilot/autopilotCore.js");
        res.json(await autopilotCore.workspace());
        return;
      }

      if (path === "/api/autopilot/plan" && method === "POST") {
        const { autopilotCore } = await import("../autopilot/autopilotCore.js");
        try {
          const plan = await autopilotCore.plan(req.body || {});
          res.json({ plan, spendCents: 0, fabricatedMetrics: false, publishingDisabled: true });
        } catch (err) {
          const status = httpStatusFromError(err, 400);
          res.status(status).json({ error: err instanceof Error ? err.message : String(err) });
        }
        return;
      }

      if (path === "/api/autopilot/tick" && method === "POST") {
        const { autopilotCore } = await import("../autopilot/autopilotCore.js");
        try {
          const tick = await autopilotCore.tick(req.body || {});
          res.json({
            tick,
            spendCents: 0,
            fabricatedMetrics: false,
            publishingDisabled: true,
            financialOpsDisabled: true,
          });
        } catch (err) {
          const status = httpStatusFromError(err, 400);
          res.status(status).json({ error: err instanceof Error ? err.message : String(err) });
        }
        return;
      }

      if (path === "/api/autopilot/loop" && method === "POST") {
        const { autopilotCore } = await import("../autopilot/autopilotCore.js");
        try {
          const action = String(req.body?.action || "status") as "start" | "stop" | "status";
          res.json(autopilotCore.loop(action));
        } catch (err) {
          const status = httpStatusFromError(err, 400);
          res.status(status).json({ error: err instanceof Error ? err.message : String(err) });
        }
        return;
      }

      if (path === "/api/autopilot/packages" && method === "GET") {
        const { autopilotCore } = await import("../autopilot/autopilotCore.js");
        res.json({
          packages: autopilotCore.listPackages(40),
          fabricatedMetrics: false,
          spendCents: 0,
        });
        return;
      }

      if (path.startsWith("/api/autopilot/packages/") && method === "GET") {
        const { autopilotCore } = await import("../autopilot/autopilotCore.js");
        const id = path.replace("/api/autopilot/packages/", "").split("/")[0];
        const pkg = autopilotCore.getPackage(id);
        if (!pkg) {
          res.status(404).json({ error: "Autopilot package not found" });
          return;
        }
        res.json({ package: pkg, fabricatedMetrics: false, spendCents: 0 });
        return;
      }

      // 404
      res.status(404).json({ error: "Not found" });

    } catch (e) {
      const status = httpStatusFromError(e, 500);
      logger.error("API error", {
        error: e instanceof Error ? e.message : String(e),
        path: req.path,
        method: req.method,
        status,
      });
      res.status(status).json({ error: e instanceof Error ? e.message : String(e) });
    }
  }
}

export const apiRouter = new ApiRouter();
