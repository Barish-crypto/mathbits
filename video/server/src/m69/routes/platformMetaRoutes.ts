/**
 * M6.9 Sub-Router 1 — Platform Meta, Auth-adjacent, Create Capabilities,
 * Templates, Analytics & Real-Time Events.
 *
 * Restored after the M8.11 prune (f134a69) deleted the handler modules and
 * left only the interactive-labs / experience-creator sub-routers registered,
 * so every platform endpoint below 404'd. Handlers are rebuilt only on
 * surviving modules: domain capability registry, health probe, realtime bus,
 * and tenant-scoped counts over the real video_jobs table.
 */
import os from "node:os";
import type { M69RouteContext, M69SubRouterModule } from "./types.js";
import { M69_API_VERSION, M69_SCHEMA_VERSION, parseBoundedPagination } from "../contracts.js";
import { M69_V1_ROUTE_CATALOG, buildM69OpenApiSpec } from "../openapi.js";
import { detectM43Domain, listM43DomainCapabilities } from "../../m43/domainAdapter.js";
import { checkHealth } from "../../security/healthCheck.js";
import { getResourceSnapshot } from "../../utils/resourcePreflight.js";

function bodyRecord(ctx: M69RouteContext): Record<string, unknown> {
  return ctx.req.body && typeof ctx.req.body === "object"
    ? (ctx.req.body as Record<string, unknown>)
    : {};
}

function scopedJobCount(ctx: M69RouteContext, where = "1=1"): number {
  const sql =
    ctx.user.role === "admin"
      ? `SELECT COUNT(*) AS c FROM video_jobs WHERE ${where}`
      : `SELECT COUNT(*) AS c FROM video_jobs WHERE user_id = ? AND ${where}`;
  const row = (
    ctx.user.role === "admin"
      ? ctx.db.prepare(sql).get()
      : ctx.db.prepare(sql).get(ctx.user.id)
  ) as { c: number };
  return row.c;
}

function createTemplates() {
  return listM43DomainCapabilities()
    .filter((d) => d.capability !== "UNSUPPORTED")
    .map((d) => ({
      template_id: `tpl-${d.domainId}`,
      domainId: d.domainId,
      domainName: d.domainName,
      capability: d.capability,
      supportedConcepts: d.supportedConcepts,
      limitations: d.limitations,
      liveVideoValidationStatus: d.liveVideoValidationStatus,
    }));
}

function planForTopic(topic: string) {
  const det = detectM43Domain(topic);
  if (!det.supported) return { det, template: null };
  const template = createTemplates().find((t) => t.domainId === det.domainId) ?? null;
  return { det, template };
}

export const platformMetaSubRouter: M69SubRouterModule = {
  id: "m69.routes.platform-meta",
  domain: "platform_meta",
  handler: async (ctx) => {
    const { path, method, sendOk, sendErr } = ctx;

    if (path === "/api/v1" && method === "GET") {
      sendOk({
        apiVersion: M69_API_VERSION,
        schemaVersion: M69_SCHEMA_VERSION,
        routeCount: M69_V1_ROUTE_CATALOG.length,
        deprecatedLegacyPrefixes: ["/api/create", "/api/m6"],
        domains: listM43DomainCapabilities().map((d) => d.domainId),
      });
      return true;
    }

    if (path === "/api/v1/openapi.json" && method === "GET") {
      sendOk(buildM69OpenApiSpec());
      return true;
    }

    if (path === "/api/v1/overview" && method === "GET") {
      const health = checkHealth();
      sendOk({
        health: { overall_status: health.status, ...health },
        jobs: {
          total: scopedJobCount(ctx),
          completed: scopedJobCount(ctx, "status = 'completed'"),
          failed: scopedJobCount(ctx, "status = 'failed'"),
          cancelled: scopedJobCount(ctx, "status = 'cancelled'"),
        },
        resources: {
          cpu_cores: os.cpus().length,
          ...getResourceSnapshot(),
        },
      });
      return true;
    }

    if (path === "/api/v1/create/capabilities" && method === "GET") {
      sendOk({
        domains: listM43DomainCapabilities(),
        templates: createTemplates(),
        createPath: "/api/v1/autonomous-creator/create",
      });
      return true;
    }

    if (path === "/api/v1/create/plan" && method === "POST") {
      const body = bodyRecord(ctx);
      const topic = typeof body.topic === "string" ? body.topic.trim() : "";
      if (!topic) {
        sendErr("VALIDATION_ERROR", "topic is required", { field: "topic" });
        return true;
      }
      const { det, template } = planForTopic(topic);
      sendOk({
        valid: det.supported,
        topic,
        domain: det.supported ? det.domainId : null,
        conceptId: det.supported ? det.conceptId : null,
        template,
        production_mode:
          typeof body.production_mode === "string" ? body.production_mode : null,
        duration: typeof body.duration === "number" ? body.duration : null,
        unsupportedReason: det.supported ? null : det.reason,
      });
      return true;
    }

    if (path === "/api/v1/templates" && method === "GET") {
      const { limit, offset } = parseBoundedPagination(ctx.query);
      const all = createTemplates();
      sendOk(
        { templates: all.slice(offset, offset + limit) },
        {
          pagination: {
            total: all.length,
            limit,
            offset,
            returned: Math.min(limit, Math.max(0, all.length - offset)),
            hasMore: offset + limit < all.length,
          },
        }
      );
      return true;
    }

    if (path === "/api/v1/templates/plan" && method === "POST") {
      const body = bodyRecord(ctx);
      const topic = typeof body.topic === "string" ? body.topic.trim() : "";
      if (!topic) {
        sendErr("VALIDATION_ERROR", "topic is required", { field: "topic" });
        return true;
      }
      const { det, template } = planForTopic(topic);
      sendOk({
        topic,
        supported: det.supported,
        template,
        unsupportedReason: det.supported ? null : det.reason,
      });
      return true;
    }

    if (path === "/api/v1/analytics" && method === "GET") {
      sendOk({
        totalJobs: scopedJobCount(ctx),
        completedJobs: scopedJobCount(ctx, "status = 'completed'"),
        failedJobs: scopedJobCount(ctx, "status = 'failed'"),
        cancelledJobs: scopedJobCount(ctx, "status = 'cancelled'"),
      });
      return true;
    }

    if (path === "/api/v1/events" && method === "GET") {
      const { limit } = parseBoundedPagination(ctx.query, { limit: 50 });
      const after = ctx.query.after;
      const result = ctx.bus.listEventsSince({
        user: ctx.user,
        afterEventId: after ?? null,
        jobId: ctx.query.jobId ?? null,
        limit,
      });
      sendOk({
        transport: "polling",
        sseEndpoint: "/api/v1/events/stream",
        events: result.events,
        latestSequence: result.latestSequence,
        hasMore: result.hasMore,
        truncated: result.truncated,
      });
      return true;
    }

    if (path === "/api/v1/events/stream" && method === "GET") {
      if (!ctx.req.rawReq || !ctx.req.rawRes) {
        sendErr(
          "DEPENDENCY_UNAVAILABLE",
          "SSE stream requires a live HTTP connection; use GET /api/v1/events polling fallback"
        );
        return true;
      }
      const opened = ctx.bus.openSseStream({
        req: ctx.req.rawReq,
        res: ctx.req.rawRes,
        user: ctx.user,
        lastEventId:
          typeof ctx.req.headers?.["last-event-id"] === "string"
            ? (ctx.req.headers["last-event-id"] as string)
            : null,
        jobId: ctx.query.jobId ?? null,
      });
      if (!opened.ok) {
        sendErr("RESOURCE_UNAVAILABLE", opened.reason, {}, opened.status);
      }
      return true;
    }

    return false;
  },
};
