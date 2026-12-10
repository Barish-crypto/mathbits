/**
 * M6.9 Sub-Router — Platform Meta, Auth Session, Ops Overview & Create Capabilities.
 */
import {
  M69_API_VERSION,
  M69_ERROR_CODES,
  M69_SCHEMA_VERSION,
  extractHeader,
} from "../contracts.js";
import { buildM69OpenApiSpec, M69_V1_ROUTE_CATALOG } from "../openapi.js";
import { M69_EVENT_TYPES } from "../realtimeBus.js";
import {
  filterRecordsForUserScope,
  getM610AbuseLimits,
  revokeJwtToken,
} from "../../m610/securityGuards.js";
import type { M69RouteContext, M69SubRouterModule } from "./types.js";

export async function handlePlatformMetaRoutes(ctx: M69RouteContext): Promise<boolean> {
  const { db, req, path, method, user, query, bus, sendOk, sendErr, loadOwnershipScope } = ctx;

  // ── 0. Auth Session & Security Limits (M6.10 Phase C & H) ────────────
  if (path === "/api/v1/auth/me" && method === "GET") {
    sendOk({
      user: { id: user.id, email: user.email, role: user.role },
      authenticated: true,
    });
    return true;
  }

  if (path === "/api/v1/auth/logout" && method === "POST") {
    const authHeader = extractHeader(req.headers, "authorization") || "";
    const rawToken = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
    if (!rawToken) {
      sendErr("AUTHENTICATION_REQUIRED", "Bearer token required to revoke session");
      return true;
    }
    const revoked = revokeJwtToken(rawToken, Math.floor(Date.now() / 1000) + 86_400, "user_logout");
    sendOk({
      loggedOut: true,
      revokedAt: revoked.revokedAt,
      tokenDigestPrefix: revoked.digestPrefix,
    });
    return true;
  }

  if (path === "/api/v1/security/limits" && method === "GET") {
    sendOk({ limits: getM610AbuseLimits() });
    return true;
  }

  // ── 1. Platform Meta & OpenAPI Documentation ─────────────────────────
  if (path === "/api/v1" && method === "GET") {
    sendOk({
      name: "Universal Education AI Unified Platform API",
      apiVersion: M69_API_VERSION,
      schemaVersion: M69_SCHEMA_VERSION,
      routeCount: M69_V1_ROUTE_CATALOG.length,
      errorCodes: [...M69_ERROR_CODES],
      eventTypes: [...M69_EVENT_TYPES],
      openapiUrl: "/api/v1/openapi.json",
      deprecatedLegacyPrefixes: [
        {
          legacyPrefix: "/api/create/*",
          replacement: "/api/v1/create/* and /api/v1/jobs/*",
          status: "SUPPORTED_COMPATIBLE",
        },
        {
          legacyPrefix: "/api/m6/workflows/*",
          replacement: "/api/v1/workflows/*",
          status: "SUPPORTED_COMPATIBLE",
        },
        {
          legacyPrefix: "/api/m6/registry/*",
          replacement: "/api/v1/artifacts/*",
          status: "SUPPORTED_COMPATIBLE",
        },
        {
          legacyPrefix: "/api/m6/traceability/*",
          replacement: "/api/v1/knowledge/*",
          status: "SUPPORTED_COMPATIBLE",
        },
        {
          legacyPrefix: "/api/m6/multijob/*",
          replacement: "/api/v1/batches/*",
          status: "SUPPORTED_COMPATIBLE",
        },
        {
          legacyPrefix: "/api/m6/templates/v2/*",
          replacement: "/api/v1/templates/*",
          status: "SUPPORTED_COMPATIBLE",
        },
        {
          legacyPrefix: "/api/m6/observability/*",
          replacement: "/api/v1/observability/*",
          status: "SUPPORTED_COMPATIBLE",
        },
      ],
    });
    return true;
  }

  if (path === "/api/v1/openapi.json" && method === "GET") {
    sendOk(buildM69OpenApiSpec());
    return true;
  }

  // ── 2. Unified Operations Overview ───────────────────────────────────
  if (path === "/api/v1/overview" && method === "GET") {
    const [
      { getSharedM671Service },
      { getSharedM64Registry },
      { getSharedM65Engine },
      { getSharedM66Engine },
      { getSharedM67Engine },
      { getSharedM68Service },
      { getSharedM62WorkflowRuntime },
    ] = await Promise.all([
      import("../../m671/index.js"),
      import("../../m64/index.js"),
      import("../../m65/index.js"),
      import("../../m66/index.js"),
      import("../../m67/index.js"),
      import("../../m68/index.js"),
      import("../../m62/index.js"),
    ]);

    const m671 = getSharedM671Service({ db });
    const m64 = getSharedM64Registry({ db });
    const m65 = getSharedM65Engine({ db });
    const m66 = getSharedM66Engine({ db });
    const m67 = getSharedM67Engine({ db });
    const m68 = getSharedM68Service();
    const m62 = getSharedM62WorkflowRuntime();

    const jobs = m671.listJobsAuthorized(user, 200);
    const activeJobs = jobs.filter(
      (j) => !["COMPLETED", "FAILED", "CANCELLED", "BLOCKED"].includes(String(j.status).toUpperCase())
    );
    const completedJobs = jobs.filter((j) => String(j.status).toUpperCase() === "COMPLETED");
    const failedJobs = jobs.filter((j) =>
      ["FAILED", "BLOCKED"].includes(String(j.status).toUpperCase())
    );
    const obsOverview = m68.getOperationsOverview({
      forceHealthRefresh: query.refresh === "1" || query.refresh === "true",
    });
    const scope = await loadOwnershipScope();
    const scopedIncidents = filterRecordsForUserScope(
      obsOverview.incidents,
      scope,
      (inc) => inc.affected_jobs ?? []
    );
    const scopedRecovery = filterRecordsForUserScope(
      obsOverview.recovery_history,
      scope,
      (run) => [run.job_id]
    );
    const openIncidents = scopedIncidents.filter(
      (inc) => inc.status !== "RESOLVED" && inc.status !== "CLOSED"
    );
    const ownerFilter = user.role === "admin" ? undefined : user.id;
    const batches = m66.listBatches(ownerFilter);
    const { authorizeM6JobAccess } = await import("../../m6/index.js");
    const executions = m62.engine.store
      .listExecutions()
      .filter((ex) => authorizeM6JobAccess(user, ex.owner_id).allowed);
    const artifacts = m64
      .listArtifacts({ limit: 100, offset: 0 })
      .artifacts.filter((a) => m64.authorizeAccess(user, a).allowed);
    const tplOverview = m67.getOverview();
    const claims = m65.listClaims();

    sendOk({
      health: obsOverview.health,
      pressure: obsOverview.pressure,
      resources: obsOverview.resources,
      workers: obsOverview.workers,
      scheduler: obsOverview.scheduler,
      counters: {
        totalJobs: jobs.length,
        activeJobs: activeJobs.length,
        completedJobs: completedJobs.length,
        failedJobs: failedJobs.length,
        batches: batches.length,
        workflowExecutions: executions.length,
        artifacts: artifacts.length,
        claims: claims.length,
        templates: tplOverview.templates.length,
        openIncidents: openIncidents.length,
        recoveryRuns: scopedRecovery.length,
        activeWorkers: obsOverview.workers.filter((w) => w.status === "ALIVE").length,
      },
      realtime: bus.getStats(),
      recentJobs: jobs.slice(0, 10),
      activeIncidents: openIncidents.slice(0, 10),
      recentRecovery: scopedRecovery.slice(0, 10),
    });
    return true;
  }

  // ── 3. Create Capabilities & Plan Preview (Phase D) ──────────────────
  if (path === "/api/v1/create/capabilities" && method === "GET") {
    const { getSharedM671Service } = await import("../../m671/index.js");
    const svc = getSharedM671Service({ db });
    sendOk(svc.getCapabilities());
    return true;
  }

  if (path === "/api/v1/create/plan" && method === "POST") {
    const [{ getSharedM671Service }, { getSharedM71Engine }] = await Promise.all([
      import("../../m671/index.js"),
      import("../../m71/index.js"),
    ]);
    const svc = getSharedM671Service({ db });
    const preview = svc.previewPlan(req.body || {});
    if (!preview.valid) {
      sendErr("VALIDATION_ERROR", preview.errors[0]?.message ?? "Invalid create video request", {
        errors: preview.errors,
      });
      return true;
    }
    // Enrich plan preview with M7.1 Topic Understanding + M7.4 Explanation + M7.5 Visual Director (non-blocking)
    let topic_understanding: unknown = null;
    let explanation_plan: unknown = null;
    let visual_direction_plan: unknown = null;
    const bodyObj = (req.body || {}) as Record<string, unknown>;
    if (typeof bodyObj.topic === "string" && bodyObj.topic.trim().length > 0) {
      try {
        const m71 = getSharedM71Engine({ db });
        topic_understanding = await m71.generateUnderstandingPlan({
          topic: bodyObj.topic,
          language: typeof bodyObj.language === "string" ? bodyObj.language : undefined,
          domain_hint: typeof bodyObj.domain === "string" && bodyObj.domain !== "auto" ? bodyObj.domain : undefined,
          persist: false,
          owner_id: user.id,
        });
      } catch {
        topic_understanding = null;
      }
      try {
        const { getSharedM74Engine } = await import("../../m74/index.js");
        const m74 = getSharedM74Engine({ db });
        explanation_plan = await m74.generateExplanationPlan({
          topic: bodyObj.topic,
          domain: typeof bodyObj.domain === "string" && bodyObj.domain !== "auto" ? bodyObj.domain : undefined,
          language: typeof bodyObj.language === "string" ? bodyObj.language : undefined,
          duration_sec: typeof bodyObj.duration_target_sec === "number" ? bodyObj.duration_target_sec : undefined,
          config: typeof bodyObj.explanation_config === "object" && bodyObj.explanation_config
            ? (bodyObj.explanation_config as any)
            : undefined,
          persist: false,
          owner_id: user.id,
        });
      } catch {
        explanation_plan = null;
      }
      try {
        const { getSharedM75Engine } = await import("../../m75/index.js");
        const m75 = getSharedM75Engine({ db });
        const vRes = await m75.generateVisualDirectionPlan({
          topic: bodyObj.topic,
          config: typeof bodyObj.visual_config === "object" && bodyObj.visual_config
            ? (bodyObj.visual_config as any)
            : undefined,
          persist: false,
          owner_id: user.id,
        });
        visual_direction_plan = vRes.plan;
      } catch {
        visual_direction_plan = null;
      }
    }
    let narrative_plan: unknown = null;
    if (typeof bodyObj.topic === "string" && bodyObj.topic.trim()) {
      try {
        const { getSharedM77Engine } = await import("../../m77/index.js");
        const m77 = getSharedM77Engine({ db });
        const nc = typeof bodyObj.narrative_config === "object" && bodyObj.narrative_config
          ? (bodyObj.narrative_config as Record<string, unknown>)
          : {};
        narrative_plan = await m77.generateNarrativePlan({
          topic: bodyObj.topic,
          language: typeof bodyObj.language === "string" ? bodyObj.language : "en",
          durationPreset: typeof nc.durationPreset === "string" ? (nc.durationPreset as any) : "60s",
          narrativeStyle: typeof nc.narrativeStyle === "string" ? (nc.narrativeStyle as any) : undefined,
          narrativeStructure: typeof nc.narrativeStructure === "string" ? (nc.narrativeStructure as any) : undefined,
          hookType: typeof nc.hookType === "string" ? (nc.hookType as any) : undefined,
          personaId: typeof nc.personaId === "string" ? (nc.personaId as any) : undefined,
          ownerId: user.id,
          persist: false,
        });
      } catch {
        narrative_plan = null;
      }
    }
    sendOk({ ...preview, topic_understanding, explanation_plan, visual_direction_plan, narrative_plan });
    return true;
  }


  return false;
}

export const platformMetaSubRouter: M69SubRouterModule = {
  id: "m69.routes.platform-meta",
  domain: "platform_meta",
  handler: handlePlatformMetaRoutes,
};
