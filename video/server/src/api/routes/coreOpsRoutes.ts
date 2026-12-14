/**
 * Legacy sub-router 1 — Core Ops, Auth-adjacent, Stats, Jobs, Render,
 * Publishing, Providers, Analytics.
 *
 * Restored after the M8.11 prune removed the handlers but left the facade
 * and tests in place (all legacy calls 404'd; callers then bound undefined
 * ids into SQLite). Built only on surviving modules: db, ownership,
 * resourcePreflight, ProviderManager/catalog, Publisher + publish policy,
 * AnalyticsService, RenderJobManager.
 */
import os from "node:os";
import { randomUUID } from "node:crypto";
import type { LegacyApiRouteContext, LegacyApiSubRouterModule } from "./types.js";
import { VALID_PLATFORMS } from "./types.js";
import { bodyRecord, ensureUserRow, finiteOrNull, pagination, queryString, send, tenantScope } from "./shared.js";
import { resolveOwnerId } from "../../security/ownership.js";
import { getResourceSnapshot } from "../../utils/resourcePreflight.js";
import {
  videoJobCompletedSqlList,
  videoJobFailedSqlList,
  videoJobInProgressSqlList,
} from "../../utils/videoJobStatuses.js";
import { finiteOr } from "../../utils/finiteNumber.js";
import { normalizeRenderProgress } from "../../rendering/renderJobManager.js";
import { coerceAnalyticsCount } from "../../analytics/analyticsService.js";
import { PROVIDER_CATALOG } from "../../providers/providerCatalog.js";
import { isCostTierAllowed, resolveCostMode } from "../../providers/costPolicy.js";
import { ProviderManager } from "../../providers/providerManager.js";
import { shouldDryRunPublish } from "../../publishing/publishPolicy.js";
import type { SocialPlatform } from "../../publishing/oauth/types.js";

interface VideoJobRow {
  id: string;
  user_id: string;
  project_id: string | null;
  topic: string | null;
  status: string;
  mode: string | null;
  language: string | null;
  duration_target: number | null;
  created_at: string;
  updated_at: string;
}

function mapVideoJob(r: VideoJobRow): Record<string, unknown> {
  const dt = r.duration_target;
  return {
    ...r,
    duration_target: Number.isFinite(dt) ? dt : null,
  };
}

function countScoped(ctx: LegacyApiRouteContext, where: string): number {
  const scope = tenantScope(ctx);
  const sql = scope.admin
    ? `SELECT COUNT(*) AS c FROM video_jobs WHERE ${where}`
    : `SELECT COUNT(*) AS c FROM video_jobs WHERE user_id = ? AND ${where}`;
  const row = (scope.admin ? ctx.db.prepare(sql).get() : ctx.db.prepare(sql).get(scope.userId)) as {
    c: number;
  };
  return row.c;
}

async function handleJobs(ctx: LegacyApiRouteContext): Promise<boolean> {
  const { method, path } = ctx;

  if (method === "POST" && path === "/api/jobs") {
    const body = bodyRecord(ctx);
    const topic = typeof body.topic === "string" ? body.topic.trim() : "";
    if (!topic) return send(ctx, 400, { error: "topic is required" });
    const ownerId = resolveOwnerId(
      ctx.user,
      typeof body.userId === "string" ? body.userId : undefined
    );
    ensureUserRow(ctx, ownerId, ctx.user?.email);
    const mode = typeof body.mode === "string" && body.mode ? body.mode : "faceless";
    const language = typeof body.language === "string" && body.language ? body.language : "en";
    const rawDuration = body.durationTarget ?? body.durationTargetSec ?? body.durationSec;
    const durationTarget =
      rawDuration == null ? null : Math.max(1, Math.floor(finiteOr(rawDuration, 0))) || null;
    const jobId = `job-${randomUUID()}`;
    ctx.db
      .prepare(
        `INSERT INTO video_jobs (id, user_id, topic, status, mode, language, duration_target)
         VALUES (?, ?, ?, 'created', ?, ?, ?)`
      )
      .run(jobId, ownerId, topic, mode, language, durationTarget);
    return send(ctx, 201, {
      jobId,
      userId: ownerId,
      topic,
      status: "created",
      mode,
      language,
      durationTarget,
    });
  }

  if (method === "GET" && path === "/api/jobs") {
    const { limit, offset } = pagination(ctx);
    const scope = tenantScope(ctx);
    const total = countScoped(ctx, "1=1");
    const rows = (
      scope.admin
        ? ctx.db
            .prepare("SELECT * FROM video_jobs ORDER BY created_at DESC, id DESC LIMIT ? OFFSET ?")
            .all(limit, offset)
        : ctx.db
            .prepare(
              "SELECT * FROM video_jobs WHERE user_id = ? ORDER BY created_at DESC, id DESC LIMIT ? OFFSET ?"
            )
            .all(scope.userId, limit, offset)
    ) as unknown as VideoJobRow[];
    const items = rows.map(mapVideoJob);
    return send(ctx, 200, {
      items,
      limit,
      offset,
      total,
      returned: items.length,
      hasMore: offset + items.length < total,
    });
  }

  const jobMatch = path.match(/^\/api\/jobs\/([^/]+)$/);
  if (method === "GET" && jobMatch) {
    const jobId = decodeURIComponent(jobMatch[1]);
    if (!ctx.assertVideoJobAccess(ctx.user, jobId)) {
      return send(ctx, 404, { error: "Job not found" });
    }
    const row = ctx.db.prepare("SELECT * FROM video_jobs WHERE id = ?").get(jobId) as
      | VideoJobRow
      | undefined;
    if (!row) return send(ctx, 404, { error: "Job not found" });
    const wf = ctx.db
      .prepare(
        "SELECT current_stage, state_json FROM workflows WHERE video_job_id = ? ORDER BY created_at DESC LIMIT 1"
      )
      .get(jobId) as { current_stage: string | null; state_json: string | null } | undefined;
    let production: { qualityScore: number | null; outputPath: string | null } | undefined;
    if (wf?.state_json) {
      try {
        const state = JSON.parse(wf.state_json) as {
          data?: { qa?: { qualityScore?: unknown }; outputPath?: unknown };
        };
        production = {
          qualityScore: finiteOrNull(state.data?.qa?.qualityScore),
          outputPath: typeof state.data?.outputPath === "string" ? state.data.outputPath : null,
        };
      } catch {
        production = { qualityScore: null, outputPath: null };
      }
    }
    return send(ctx, 200, { ...mapVideoJob(row), production });
  }

  return false;
}

async function handleRenderJobs(ctx: LegacyApiRouteContext): Promise<boolean> {
  const { method, path } = ctx;

  if (method === "GET" && path === "/api/render-jobs") {
    const { limit, offset } = pagination(ctx);
    const scope = tenantScope(ctx);
    const totalRow = (
      scope.admin
        ? ctx.db.prepare("SELECT COUNT(*) AS c FROM render_jobs").get()
        : ctx.db
            .prepare(
              `SELECT COUNT(*) AS c FROM render_jobs r
               JOIN video_jobs v ON v.id = r.video_job_id WHERE v.user_id = ?`
            )
            .get(scope.userId)
    ) as { c: number };
    const rows = (
      scope.admin
        ? ctx.db
            .prepare("SELECT * FROM render_jobs ORDER BY created_at DESC, id DESC LIMIT ? OFFSET ?")
            .all(limit, offset)
        : ctx.db
            .prepare(
              `SELECT r.* FROM render_jobs r
               JOIN video_jobs v ON v.id = r.video_job_id
               WHERE v.user_id = ? ORDER BY r.created_at DESC, r.id DESC LIMIT ? OFFSET ?`
            )
            .all(scope.userId, limit, offset)
    ) as unknown as Array<Record<string, unknown> & { progress: unknown }>;
    const items = rows.map((r) => ({
      ...r,
      progress: normalizeRenderProgress(r.progress),
    }));
    return send(ctx, 200, {
      items,
      limit,
      offset,
      total: totalRow.c,
      returned: items.length,
      hasMore: offset + items.length < totalRow.c,
    });
  }

  if (method === "POST" && path === "/api/render-jobs") {
    const body = bodyRecord(ctx);
    const videoJobId = typeof body.videoJobId === "string" ? body.videoJobId : "";
    if (!videoJobId || !ctx.assertVideoJobAccess(ctx.user, videoJobId)) {
      return send(ctx, 404, { error: "Video job not found" });
    }
    const outputPath =
      typeof body.outputPath === "string" && body.outputPath
        ? body.outputPath
        : `outputs/${videoJobId}/final.mp4`;
    const id = await ctx.renderManager.createJob(videoJobId, {
      width: Math.max(2, Math.floor(finiteOr(body.width, 1080))),
      height: Math.max(2, Math.floor(finiteOr(body.height, 1920))),
      fps: Math.max(1, Math.floor(finiteOr(body.fps, 30))),
      scenes: Array.isArray(body.scenes) ? (body.scenes as never[]) : [],
      audio: (body.audio && typeof body.audio === "object" ? body.audio : {}) as never,
      subtitles: Array.isArray(body.subtitles) ? (body.subtitles as never[]) : [],
      outputPath,
    });
    return send(ctx, 201, { id, renderJobId: id, videoJobId, status: "queued" });
  }

  const retryMatch = path.match(/^\/api\/render-jobs\/([^/]+)\/retry$/);
  if (method === "POST" && retryMatch) {
    const id = decodeURIComponent(retryMatch[1]);
    const row = ctx.db
      .prepare("SELECT id, video_job_id, status FROM render_jobs WHERE id = ?")
      .get(id) as { id: string; video_job_id: string; status: string } | undefined;
    if (!row || !ctx.assertVideoJobAccess(ctx.user, row.video_job_id)) {
      return send(ctx, 404, { error: "Render job not found" });
    }
    const requeued = await ctx.renderManager.retryJob(id);
    return send(ctx, 200, { id, requeued, status: requeued ? "queued" : row.status });
  }

  return false;
}

async function handlePublishAndOauth(ctx: LegacyApiRouteContext): Promise<boolean> {
  const { method, path } = ctx;

  if (method === "POST" && path === "/api/publish") {
    const body = bodyRecord(ctx);
    const videoJobId = typeof body.videoJobId === "string" ? body.videoJobId : "";
    const platform = typeof body.platform === "string" ? body.platform : "";
    if (!VALID_PLATFORMS.has(platform)) {
      return send(ctx, 400, { error: `platform must be one of ${[...VALID_PLATFORMS].join(", ")}` });
    }
    if (!videoJobId || !ctx.assertVideoJobAccess(ctx.user, videoJobId)) {
      return send(ctx, 404, { error: "Video job not found" });
    }
    const policy = shouldDryRunPublish({
      dryRun: body.dryRun === true,
      costMode: process.env.COST_MODE,
      publishDryRunEnv: process.env.PUBLISH_DRY_RUN,
    });
    if (policy.dryRun) {
      const result = await ctx.publisher.dryRunPublish(
        videoJobId,
        platform as SocialPlatform,
        policy.reason
      );
      return send(ctx, 200, result);
    }
    const job = await ctx.publisher.createPublishingJob(videoJobId, platform as SocialPlatform);
    const result = await ctx.publisher.publishVideo(job, {
      title: typeof body.title === "string" ? body.title : "Untitled",
      description: typeof body.description === "string" ? body.description : "",
      hashtags: Array.isArray(body.hashtags) ? body.hashtags.map(String) : [],
      videoUrl: typeof body.videoUrl === "string" ? body.videoUrl : undefined,
    });
    return send(ctx, 200, { ...result, jobId: job.id });
  }

  if (method === "GET" && path === "/api/oauth/authorize") {
    const platform = queryString(ctx, "platform") || "tiktok";
    if (!VALID_PLATFORMS.has(platform)) {
      return send(ctx, 400, { error: `platform must be one of ${[...VALID_PLATFORMS].join(", ")}` });
    }
    const state = `${platform}:${randomUUID()}`;
    const redirectUri =
      queryString(ctx, "redirectUri") ||
      process.env.OAUTH_REDIRECT_URI ||
      "http://127.0.0.1:3000/oauth/callback";
    const authorizationUrl = ctx.publisher.getAuthorizationUrl(
      platform as SocialPlatform,
      state,
      redirectUri
    );
    return send(ctx, 200, { platform, authorizationUrl, state });
  }

  if (method === "POST" && path === "/api/oauth/connect") {
    const body = bodyRecord(ctx);
    const platform = typeof body.platform === "string" ? body.platform : "";
    if (!VALID_PLATFORMS.has(platform)) {
      return send(ctx, 400, { error: `platform must be one of ${[...VALID_PLATFORMS].join(", ")}` });
    }
    const code = typeof body.code === "string" ? body.code : "";
    if (!code) return send(ctx, 400, { error: "code is required" });
    const ownerId = resolveOwnerId(ctx.user, typeof body.userId === "string" ? body.userId : undefined);
    ensureUserRow(ctx, ownerId, ctx.user?.email);
    const redirectUri =
      typeof body.redirectUri === "string" && body.redirectUri
        ? body.redirectUri
        : process.env.OAUTH_REDIRECT_URI || "http://127.0.0.1:3000/oauth/callback";
    const account = await ctx.publisher.connectAccount(
      platform as SocialPlatform,
      code,
      redirectUri,
      ownerId
    );
    return send(ctx, 201, {
      platform: account.platform,
      status: account.status,
      mode: account.mode,
      account,
    });
  }

  if (method === "GET" && path === "/api/oauth/callback") {
    const result = await ctx.publisher.handleOAuthCallback({
      code: queryString(ctx, "code"),
      state: queryString(ctx, "state"),
      error: queryString(ctx, "error"),
      platform: queryString(ctx, "platform"),
    });
    return send(ctx, result.ok ? 200 : 400, result);
  }

  return false;
}

export const coreOpsSubRouter: LegacyApiSubRouterModule = {
  id: "legacy-core-ops",
  domain: "core_ops_auth_jobs_publishing",
  handler: async (ctx) => {
    const { method, path } = ctx;

    if (method === "GET" && path === "/api/ops/resources") {
      return send(ctx, 200, getResourceSnapshot());
    }

    if (method === "GET" && path === "/api/ops/perf") {
      const cpus = os.cpus();
      const logicalCpus = Math.max(1, cpus.length);
      const renderQueue = ctx.renderManager.getQueueStats();
      return send(ctx, 200, {
        hardware: {
          logicalCpus,
          totalMemGb: Math.round((os.totalmem() / 1024 ** 3) * 10) / 10,
          cpuModel: cpus[0]?.model || "unknown",
          gpuClaim: process.env.M17_SKIP_GPU_PROBE === "1" ? "cpu-only" : "unproven",
        },
        concurrency: {
          render: Math.max(1, renderQueue.concurrency),
          scene: Math.max(1, Math.min(4, logicalCpus)),
          produce: Math.max(1, Math.min(2, logicalCpus)),
          // No GPU encoder is probed/enabled in this build — never claim NVENC.
          preferNvenc: false,
        },
        renderQueue,
        note: "queued≠completed — queue depth is not finished work; render concurrency is capped, not per-request.",
      });
    }

    if (method === "GET" && path === "/api/stats") {
      return send(ctx, 200, {
        totalVideos: countScoped(ctx, "1=1"),
        inProgress: countScoped(ctx, `status IN (${videoJobInProgressSqlList()})`),
        completed: countScoped(ctx, `status IN (${videoJobCompletedSqlList()})`),
        failed: countScoped(ctx, `status IN (${videoJobFailedSqlList()})`),
      });
    }

    if (method === "GET" && path === "/api/stats/providers") {
      const board = await new ProviderManager(process.env.DATABASE_PATH).getStatusBoard();
      return send(ctx, 200, board);
    }

    if (await handleJobs(ctx)) return true;
    if (await handleRenderJobs(ctx)) return true;
    if (await handlePublishAndOauth(ctx)) return true;

    if (method === "GET" && path === "/api/qa-runs") {
      const scope = tenantScope(ctx);
      const rows = (
        scope.admin
          ? ctx.db.prepare("SELECT * FROM qa_runs ORDER BY created_at DESC, id DESC LIMIT 100").all()
          : ctx.db
              .prepare(
                `SELECT q.* FROM qa_runs q JOIN video_jobs v ON v.id = q.video_job_id
                 WHERE v.user_id = ? ORDER BY q.created_at DESC, q.id DESC LIMIT 100`
              )
              .all(scope.userId)
      ) as unknown as Array<Record<string, unknown> & { overall_score: unknown }>;
      return send(
        ctx,
        200,
        rows.map((r) => ({ ...r, overall_score: finiteOrNull(r.overall_score) }))
      );
    }

    if (method === "GET" && path === "/api/publishing-jobs") {
      const scope = tenantScope(ctx);
      const rows = (
        scope.admin
          ? ctx.db
              .prepare("SELECT * FROM publishing_jobs ORDER BY created_at DESC, id DESC LIMIT 100")
              .all()
          : ctx.db
              .prepare(
                `SELECT p.* FROM publishing_jobs p JOIN video_jobs v ON v.id = p.video_job_id
                 WHERE v.user_id = ? ORDER BY p.created_at DESC, p.id DESC LIMIT 100`
              )
              .all(scope.userId)
      ) as unknown as Array<Record<string, unknown> & { progress: unknown }>;
      return send(
        ctx,
        200,
        rows.map((r) => ({ ...r, progress: normalizeRenderProgress(r.progress) }))
      );
    }

    if (method === "GET" && path === "/api/settings/providers") {
      const rows = ctx.db
        .prepare(
          `SELECT id, name, type, base_url, is_active, created_at, updated_at,
                  CASE WHEN api_key_encrypted IS NOT NULL AND api_key_encrypted <> '' THEN 1 ELSE 0 END AS has_api_key
           FROM ai_providers ORDER BY created_at ASC, id ASC`
        )
        .all();
      return send(ctx, 200, rows);
    }

    if (method === "GET" && path === "/api/settings/budgets") {
      const rows = ctx.db
        .prepare("SELECT * FROM budget_policies ORDER BY created_at ASC, id ASC")
        .all() as unknown as Array<Record<string, unknown>>;
      return send(
        ctx,
        200,
        rows.map((r) => {
          const lim = r.limit_cents;
          const warn = r.warning_threshold;
          return {
            ...r,
            limit_cents: Number.isFinite(lim) ? lim : null,
            warning_threshold: Number.isFinite(warn) ? warn : null,
          };
        })
      );
    }

    if (method === "GET" && path === "/api/providers/catalog") {
      const costMode = resolveCostMode();
      return send(ctx, 200, {
        costMode,
        providers: PROVIDER_CATALOG.map((entry) => ({
          ...entry,
          allowedUnderCostMode: isCostTierAllowed(entry.costTier, costMode),
        })),
      });
    }

    if (method === "GET" && path === "/api/analytics/recommendations") {
      const recommendations = await ctx.analytics.generateGrowthRecommendations(
        queryString(ctx, "videoJobId") || ""
      );
      return send(ctx, 200, { recommendations });
    }

    if (method === "GET" && path === "/api/analytics/snapshots") {
      const scope = tenantScope(ctx);
      const rows = (
        scope.admin
          ? ctx.db
              .prepare("SELECT * FROM analytics_snapshots ORDER BY captured_at DESC, id DESC LIMIT 100")
              .all()
          : ctx.db
              .prepare(
                `SELECT a.* FROM analytics_snapshots a
                 JOIN published_posts pp ON pp.id = a.published_post_id
                 JOIN publishing_jobs pj ON pj.id = pp.publishing_job_id
                 JOIN video_jobs v ON v.id = pj.video_job_id
                 WHERE v.user_id = ?
                 ORDER BY a.captured_at DESC, a.id DESC LIMIT 100`
              )
              .all(scope.userId)
      ) as unknown as Array<{
        id: string;
        published_post_id: string;
        views: unknown;
        likes: unknown;
        comments: unknown;
        shares: unknown;
        captured_at: string;
      }>;
      return send(
        ctx,
        200,
        rows.map((r) => ({
          id: r.id,
          published_post_id: r.published_post_id,
          views: coerceAnalyticsCount(r.views),
          likes: coerceAnalyticsCount(r.likes),
          comments: coerceAnalyticsCount(r.comments),
          shares: coerceAnalyticsCount(r.shares),
          captured_at: r.captured_at,
        }))
      );
    }

    return false;
  },
};
