/**
 * Legacy sub-router 2 — M4.3/M4.5/M5 educational pipelines.
 * Only M4.3 modules survived the prune; M4.5/M5 handlers stay absent
 * (404) rather than being faked.
 */
import type { LegacyApiRouteContext, LegacyApiSubRouterModule } from "./types.js";
import { bodyRecord, pagination, send } from "./shared.js";
import { M43JobStore } from "../../m43/jobStore.js";
import { listM43DomainCapabilities } from "../../m43/domainAdapter.js";
import { finiteOr } from "../../utils/finiteNumber.js";

function storeFor(ctx: LegacyApiRouteContext): M43JobStore {
  const location = (ctx.db as { location?: () => string | null }).location?.();
  return new M43JobStore({ dbPath: location || process.env.DATABASE_PATH });
}

export const m43SubRouter: LegacyApiSubRouterModule = {
  id: "legacy-m43-pipelines",
  domain: "m43_m45_m5_pipelines",
  handler: async (ctx) => {
    const { method, path } = ctx;

    if (method === "GET" && path === "/api/m43/domains") {
      return send(ctx, 200, { domains: listM43DomainCapabilities() });
    }

    if (method === "POST" && path === "/api/m43/jobs") {
      const body = bodyRecord(ctx);
      const topic = typeof body.topic === "string" ? body.topic.trim() : "";
      if (!topic) return send(ctx, 400, { error: "topic is required" });
      const job = storeFor(ctx).createJob({
        topic,
        language: typeof body.language === "string" ? body.language : undefined,
        targetAudience: typeof body.targetAudience === "string" ? body.targetAudience : undefined,
        targetDurationSec:
          body.targetDurationSec == null
            ? undefined
            : Math.max(5, Math.floor(finiteOr(body.targetDurationSec, 55))),
      });
      return send(ctx, 201, { jobId: job.jobId, status: job.status, job });
    }

    if (method === "GET" && path === "/api/m43/jobs") {
      const { limit } = pagination(ctx, 30);
      const jobs = storeFor(ctx).listJobs(limit);
      return send(ctx, 200, { jobs, total: jobs.length });
    }

    const cancelMatch = path.match(/^\/api\/m43\/jobs\/([^/]+)\/cancel$/);
    if (method === "POST" && cancelMatch) {
      const jobId = decodeURIComponent(cancelMatch[1]);
      try {
        const job = storeFor(ctx).requestCancel(jobId);
        return send(ctx, 200, { jobId: job.jobId, status: job.status, job });
      } catch {
        return send(ctx, 404, { error: "M4.3 job not found" });
      }
    }

    const jobMatch = path.match(/^\/api\/m43\/jobs\/([^/]+)$/);
    if (method === "GET" && jobMatch) {
      const job = storeFor(ctx).getJob(decodeURIComponent(jobMatch[1]));
      if (!job) return send(ctx, 404, { error: "M4.3 job not found" });
      return send(ctx, 200, job);
    }

    return false;
  },
};
