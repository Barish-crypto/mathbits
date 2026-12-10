/**
 * Legacy API Sub-Router — Health, Ops, Auth, Stats, Jobs, Workflows, Render, Publishing, Analytics & Providers.
 */
import { randomUUID } from "node:crypto";
import fs from "node:fs";
import { getWorkflowEngine } from "../../workflows/engine.js";
import { normalizeRenderProgress } from "../../rendering/renderJobManager.js";
import { coerceAnalyticsCount } from "../../analytics/analyticsService.js";
import { checkHealth } from "../../security/healthCheck.js";
import { getResourceSnapshot } from "../../utils/resourcePreflight.js";
import { logger } from "../../utils/logger.js";
import { withTransaction } from "../../db/transaction.js";
import {
  validateCreateVideoJob,
  validateCreateRenderJob,
  validatePublishVideo,
} from "../../utils/validation.js";
import { resolveJwtSecret, signJwt, isUsableJwtSecret } from "../../security/jwt.js";
import {
  canAccessResource,
  resolveOwnerId,
  scopedUserFilter,
} from "../../security/ownership.js";
import { isDemoAuthEnabled, isProductionEnv } from "../../security/secrets.js";
import {
  videoJobCompletedSqlList,
  videoJobFailedSqlList,
  videoJobInProgressSqlList,
} from "../../utils/videoJobStatuses.js";
import { finiteOr } from "../../utils/finiteNumber.js";
import type { SocialPlatform } from "../../publishing/oauth/types.js";
import { parsePageParams, sqlLimitOffset } from "../../perf/listPagination.js";
import { resolveAdaptiveConcurrency } from "../../perf/adaptiveConcurrency.js";
import { probeHardware } from "../../perf/hardwareProbe.js";
import {
  getActiveProducePipelines,
  getProduceWaiters,
} from "../../perf/produceConcurrencyGate.js";
import { autonomousOperationsCore } from "../../ops/autonomousOperationsCore.js";
import {
  VALID_PLATFORMS,
  httpStatusFromError,
  opsActorFromRequest,
  type LegacyApiRouteContext,
  type LegacyApiSubRouterModule,
} from "./types.js";

export async function handleCoreOpsJobsRoutes(ctx: LegacyApiRouteContext): Promise<boolean> {
  const { db, req, res, path, method, user, renderManager, publisher, analytics, getVideoJobOwner, assertVideoJobAccess } = ctx;

  if (path === "/health" && method === "GET") {
    const health = checkHealth();
    res.json(health);
    return true;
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
    return true;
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
      renderQueue: renderManager.getQueueStats(),
      produceGate: {
        active: getActiveProducePipelines(),
        waiting: getProduceWaiters(),
      },
      note: "queued≠completed; preferNvenc requires RENDER_VIDEO_ENCODER=h264_nvenc + probe",
      timestamp: new Date().toISOString(),
    });
    return true;
  }

  // M18 Autonomous Ops control plane (mutations require owner/admin via assertOpsMutationAllowed)
  if (path === "/api/ops/autonomous" && method === "GET") {
    const snap = await autonomousOperationsCore.snapshot();
    res.json(snap);
    return true;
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
    return true;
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
    return true;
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
    return true;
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
    return true;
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
    return true;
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
    return true;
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
      return true;
    }
    if (!isUsableJwtSecret(process.env.JWT_SECRET)) {
      res.status(503).json({
        error: "Set usable JWT_SECRET before minting tokens",
      });
      return true;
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
          return true;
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
    return true;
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
      db.prepare(`SELECT COUNT(*) AS c FROM video_jobs${whereUser}`).get(...params) as {
        c: number;
      }
    ).c;
    const inProgress = (
      db
        .prepare(
          `SELECT COUNT(*) AS c FROM video_jobs${andOrWhere} status IN (
             ${videoJobInProgressSqlList()}
           )`
        )
        .get(...params) as { c: number }
    ).c;
    const completed = (
      db
        .prepare(
          `SELECT COUNT(*) AS c FROM video_jobs${andOrWhere} status IN (${videoJobCompletedSqlList()})`
        )
        .get(...params) as { c: number }
    ).c;
    const failed = (
      db
        .prepare(
          `SELECT COUNT(*) AS c FROM video_jobs${andOrWhere} status IN (${videoJobFailedSqlList()})`
        )
        .get(...params) as { c: number }
    ).c;
    res.json({ totalVideos: total, inProgress, completed, failed });
    return true;
  }

  // Video jobs - LIST (tenant scoped)
  if (path === "/api/jobs" && method === "GET") {
    // Heal free jobs stuck in generating_* after BE restart / killed process
    try {
      const { reconcileStaleFreeJobs, abandonStaleFreeJobs } = await import(
        "../../pipeline/staleJobReconcile.js"
      );
      reconcileStaleFreeJobs(db, {
        cwd: process.cwd(),
        // Allow immediate heal when final.mp4 already on disk (smoke / mid-restart)
        maxAgeMs: 2 * 60_000,
      });
      abandonStaleFreeJobs(db, {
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
        db.prepare("SELECT COUNT(*) AS c FROM video_jobs").get() as { c: number }
      ).c;
      rows = db
        .prepare(`SELECT * FROM video_jobs ORDER BY created_at DESC${lim.sql}`)
        .all(...lim.params) as Array<Record<string, unknown>>;
    } else {
      total = (
        db
          .prepare("SELECT COUNT(*) AS c FROM video_jobs WHERE user_id = ?")
          .get(scope.userId!) as { c: number }
      ).c;
      rows = db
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
    return true;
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
    return true;
  }

  // Render retry — POST /api/render-jobs/:id/retry (before generic GET by id)
  if (path.startsWith("/api/render-jobs/") && path.endsWith("/retry") && method === "POST") {
    const parts = path.split("/");
    const id = parts[3];
    if (!id) {
      res.status(400).json({ error: "Missing render job id" });
      return true;
    }
    const row = db
      .prepare(
        `SELECT rj.id, rj.status, vj.user_id AS owner_id
         FROM render_jobs rj
         LEFT JOIN video_jobs vj ON vj.id = rj.video_job_id
         WHERE rj.id = ?`
      )
      .get(id) as { id: string; status: string; owner_id?: string } | undefined;
    if (!row || canAccessResource(user, row.owner_id) === "deny") {
      res.status(404).json({ error: "Render job not found" });
      return true;
    }
    const ok = await renderManager.retryJob(id);
    if (!ok) {
      res.status(409).json({
        error: "Retry refused — job must be failed/cancelled with recoverable config_json",
        status: row.status,
      });
      return true;
    }
    res.json({ jobId: id, status: "queued", retried: true });
    return true;
  }

  // Video job media — stream local MP4 (tenant-scoped)
  if (path.match(/^\/api\/jobs\/[^/]+\/video$/) && method === "GET") {
    const id = path.split("/")[3];
    const job = db.prepare("SELECT * FROM video_jobs WHERE id = ?").get(id) as
      | { id: string; user_id: string }
      | undefined;
    if (!job || canAccessResource(user, job.user_id) === "deny") {
      res.status(404).json({ error: "Job not found" });
      return true;
    }
    const render = db
      .prepare(
        `SELECT local_path, output_url FROM render_jobs
         WHERE video_job_id = ? AND status = 'completed'
         ORDER BY created_at DESC LIMIT 1`
      )
      .get(id) as { local_path?: string | null; output_url?: string | null } | undefined;
    const wf = db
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
      return true;
    }
    if (typeof res.sendFile === "function") {
      res.sendFile(resolved, "video/mp4");
    } else {
      res.status(200).json({
        path: resolved,
        note: "sendFile not wired — open path locally",
      });
    }
    return true;
  }

  // Video job - GET by ID (404 on IDOR) — includes production summary when available
  if (path.startsWith("/api/jobs/") && method === "GET") {
    const id = path.split("/").pop();
    if (id) {
      // Same heal path as list — detail poll after restart should flip stuck free jobs
      try {
        const { reconcileStaleFreeJobs, abandonStaleFreeJobs } = await import(
          "../../pipeline/staleJobReconcile.js"
        );
        reconcileStaleFreeJobs(db, {
          cwd: process.cwd(),
          maxAgeMs: 2 * 60_000,
        });
        abandonStaleFreeJobs(db, {
          cwd: process.cwd(),
          maxAgeMs: 30 * 60_000,
        });
      } catch {
        /* non-fatal */
      }
      const job = db.prepare("SELECT * FROM video_jobs WHERE id = ?").get(id) as
        | Record<string, unknown> & { user_id: string }
        | undefined;
      if (job && canAccessResource(user, job.user_id) === "allow") {
        const render = db
          .prepare(
            `SELECT id, status, progress, output_url, local_path, error, created_at
             FROM render_jobs WHERE video_job_id = ? ORDER BY created_at DESC LIMIT 1`
          )
          .get(id) as Record<string, unknown> | undefined;
        const wfRow = db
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
        return true;
      }
    }
    res.status(404).json({ error: "Job not found" });
    return true;
  }

  // Workflows — gated via parent video_job owner
  if (path.startsWith("/api/workflows/") && method === "GET") {
    const id = path.split("/").pop();
    if (id) {
      const link = db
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
          return true;
        }
      }
    }
    res.status(404).json({ error: "Workflow not found" });
    return true;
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
        db.prepare("SELECT COUNT(*) AS c FROM render_jobs").get() as { c: number }
      ).c;
      rows = db
        .prepare(`SELECT * FROM render_jobs ORDER BY created_at DESC${lim.sql}`)
        .all(...lim.params) as Array<Record<string, unknown>>;
    } else {
      total = (
        db
          .prepare(
            `SELECT COUNT(*) AS c FROM render_jobs rj
             JOIN video_jobs vj ON vj.id = rj.video_job_id
             WHERE vj.user_id = ?`
          )
          .get(scope.userId!) as { c: number }
      ).c;
      rows = db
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
    return true;
  }

  // Render jobs - CREATE (must own parent video job)
  if (path === "/api/render-jobs" && method === "POST") {
    try {
      const input = validateCreateRenderJob(req.body || {});
      if (!assertVideoJobAccess(user, input.videoJobId)) {
        res.status(404).json({ error: "Video job not found" });
        return true;
      }
      const jobId = await renderManager.createJob(input.videoJobId, {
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
    return true;
  }

  // Social accounts — filter persisted rows by tenant
  if (path === "/api/social-accounts" && method === "GET") {
    const accounts = await publisher.listSocialAccounts(user?.id, user?.role === "admin");
    res.json(accounts);
    return true;
  }

  // OAuth authorize URL (H5)
  if (path === "/api/oauth/authorize" && method === "GET") {
    const platform = (req.query?.platform || "") as SocialPlatform;
    if (!VALID_PLATFORMS.has(platform)) {
      res.status(400).json({ error: "platform must be tiktok|instagram|youtube" });
      return true;
    }
    const redirectUri =
      req.query?.redirectUri ||
      process.env.OAUTH_REDIRECT_URI ||
      "http://127.0.0.1:3000/oauth/callback";
    const state = `${platform}:${randomUUID()}`;
    try {
      const url = publisher.getAuthorizationUrl(platform, state, redirectUri);
      res.json({ platform, state, authorizationUrl: url, redirectUri });
    } catch (e) {
      // Missing client credentials → activationRequired (not a 500)
      const report = publisher.getActivationReport().find((r) => r.platform === platform);
      res.status(409).json({
        platform,
        state,
        redirectUri,
        activationRequired: true,
        activationHints: report?.activationHints || [],
        error: e instanceof Error ? e.message : String(e),
      });
    }
    return true;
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
        return true;
      }
      const ownerId = resolveOwnerId(user, body.userId);
      const account = await publisher.connectAccount(
        body.platform as SocialPlatform,
        body.code,
        body.redirectUri,
        ownerId
      );
      res.status(201).json(account);
    } catch (e) {
      res.status(400).json({ error: e instanceof Error ? e.message : String(e) });
    }
    return true;
  }

  // OAuth HTTP callback (H4/H5) — also available without /api prefix in index
  if ((path === "/oauth/callback" || path === "/api/oauth/callback") && method === "GET") {
    const result = await publisher.handleOAuthCallback({
      code: req.query?.code,
      state: req.query?.state,
      error: req.query?.error,
      platform: req.query?.platform,
    });
    if (!result.ok) {
      res.status(400).json(result);
      return true;
    }
    res.json(result);
    return true;
  }

  // QA runs - LIST (tenant scoped)
  if (path === "/api/qa-runs" && method === "GET") {
    const scope = scopedUserFilter(user);
    const rows = scope.admin
      ? (db.prepare("SELECT * FROM qa_runs ORDER BY created_at DESC").all() as Array<
          Record<string, unknown>
        >)
      : (db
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
    return true;
  }

  // Publishing jobs - LIST (tenant scoped)
  if (path === "/api/publishing-jobs" && method === "GET") {
    const scope = scopedUserFilter(user);
    const rows = scope.admin
      ? (db
          .prepare("SELECT * FROM publishing_jobs ORDER BY created_at DESC")
          .all() as Array<Record<string, unknown>>)
      : (db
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
    return true;
  }

  // Publish video — require owning the video job; FK-safe insert
  // free_only / dryRun never hits TikTok or other platforms
  if (path === "/api/publish" && method === "POST") {
    try {
      const input = validatePublishVideo(req.body || {});
      if (!assertVideoJobAccess(user, input.videoJobId)) {
        res.status(404).json({ error: "Video job not found" });
        return true;
      }
      const { shouldDryRunPublish } = await import("../../publishing/publishPolicy.js");
      const dryPolicy = shouldDryRunPublish({
        dryRun: input.dryRun,
        costMode: process.env.COST_MODE,
        publishDryRunEnv: process.env.PUBLISH_DRY_RUN,
      });
      if (dryPolicy.dryRun) {
        const dry = await publisher.dryRunPublish(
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
        return true;
      }
      const job = await publisher.createPublishingJob(input.videoJobId, input.platform);
      const result = await publisher.publishVideo(job, {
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
    return true;
  }

  // Analytics snapshots — tenant scoped via published_posts → publishing_jobs → video_jobs
  if (path === "/api/analytics/snapshots" && method === "GET") {
    const scope = scopedUserFilter(user);
    const rows = scope.admin
      ? (db
          .prepare("SELECT * FROM analytics_snapshots ORDER BY captured_at DESC")
          .all() as Array<Record<string, unknown>>)
      : (db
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
    return true;
  }

  // Analytics recommendations — AuthZ when authenticated; open debug allows unknown ids
  if (path === "/api/analytics/recommendations" && method === "GET") {
    const videoJobId = req.query?.videoJobId || "";
    if (videoJobId && user) {
      const owner = getVideoJobOwner(videoJobId);
      if (!owner || canAccessResource(user, owner) === "deny") {
        res.status(404).json({ error: "Video job not found" });
        return true;
      }
    }
    const recs = await analytics.generateGrowthRecommendations(videoJobId);
    res.json({ recommendations: recs });
    return true;
  }

  // Settings - providers (never return api_key_encrypted ciphertext)
  if (path === "/api/settings/providers" && method === "GET") {
    const rows = db
      .prepare(
        `SELECT id, name, type, base_url, is_active, created_at, updated_at,
                CASE WHEN api_key_encrypted IS NOT NULL AND length(api_key_encrypted) > 0
                     THEN 1 ELSE 0 END AS has_api_key
         FROM ai_providers
         ORDER BY created_at DESC`
      )
      .all();
    res.json(rows);
    return true;
  }

  // Free-provider status board (capabilities, quota hints, $0 cost mode)
  // Alias /api/stats/providers kept for smoke/checklist + discoverability.
  if (
    (path === "/api/providers/status" || path === "/api/stats/providers") &&
    method === "GET"
  ) {
    const { quotaStore } = await import("../../providers/quotaStore.js");
    // Drop stale cooldown timestamps so the board does not look permanently stuck
    quotaStore.clearExpiredCooldowns();
    const { providerManager } = await import("../../providers/providerManager.js");
    const board = await providerManager.getStatusBoard();
    res.json(board);
    return true;
  }

  if (path === "/api/providers/catalog" && method === "GET") {
    const { PROVIDER_CATALOG } = await import("../../providers/providerCatalog.js");
    const { resolveCostMode, isCostTierAllowed } = await import("../../providers/costPolicy.js");
    const mode = resolveCostMode();
    res.json({
      costMode: mode,
      providers: PROVIDER_CATALOG.map((p) => ({
        ...p,
        allowedUnderCostMode: isCostTierAllowed(p.costTier, mode),
      })),
    });
    return true;
  }

  // Secure key setup — accepts plaintext once, stores encrypted, returns fingerprint only
  if (path === "/api/providers/keys" && method === "POST") {
    const providerId = String(req.body?.providerId || "").trim();
    const apiKey = String(req.body?.apiKey || "").trim();
    const baseUrl = req.body?.baseUrl ? String(req.body.baseUrl).trim() : undefined;
    if (!providerId || !apiKey) {
      res.status(400).json({ error: "providerId and apiKey required" });
      return true;
    }
    const { getCatalogEntry } = await import("../../providers/providerCatalog.js");
    const { assertCostAllowed } = await import("../../providers/costPolicy.js");
    const { isUsableSecret } = await import("../../providers/providerUtils.js");
    const entry = getCatalogEntry(providerId);
    if (!entry) {
      res.status(404).json({ error: "Unknown provider" });
      return true;
    }
    try {
      assertCostAllowed(providerId, entry.costTier);
    } catch (e) {
      res.status(403).json({ error: e instanceof Error ? e.message : String(e) });
      return true;
    }
    if (!isUsableSecret(apiKey)) {
      res.status(400).json({ error: "apiKey looks like a placeholder" });
      return true;
    }
    const { encryptSecret } = await import("../../security/tokenCrypto.js");
    let encrypted: string;
    try {
      encrypted = encryptSecret(apiKey);
    } catch (e) {
      res.status(500).json({ error: e instanceof Error ? e.message : String(e) });
      return true;
    }
    db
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
    return true;
  }

  if (path === "/api/scheduler/daily" && method === "GET") {
    const { dailyQuotaScheduler } = await import("../../scheduler/dailyQuotaScheduler.js");
    const plan = await dailyQuotaScheduler.plan();
    res.json(plan);
    return true;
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
    return true;
  }

  if (path === "/api/scheduler/daily/resume" && method === "POST") {
    const { dailyQuotaScheduler } = await import("../../scheduler/dailyQuotaScheduler.js");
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
    return true;
  }

  if (path === "/api/scheduler/daily/reset" && method === "POST") {
    const { dailyQuotaScheduler } = await import("../../scheduler/dailyQuotaScheduler.js");
    const plan = await dailyQuotaScheduler.resetDay();
    res.json({
      reset: true,
      canProduce: plan.canProduce,
      plan,
    });
    return true;
  }


  return false;
}

export const coreOpsJobsSubRouter: LegacyApiSubRouterModule = {
  id: "api.routes.core-ops-jobs",
  domain: "core_ops_auth_jobs_publishing",
  handler: handleCoreOpsJobsRoutes,
};
