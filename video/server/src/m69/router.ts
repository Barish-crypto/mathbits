/**
 * M6.9 — Universal Platform API v1 Router (/api/v1/*).
 *
 * Thin, zero-duplication unified API facade delegating directly to:
 * - M6.7.1: getSharedM671Service() (Unified M4 × M6 Create + Job Lifecycle)
 * - M6.1–M6.3: getSharedM62WorkflowRuntime() (Control Plane, DAG Workflows, Scheduler)
 * - M6.4: getSharedM64Registry() (Universal Artifact Registry & CAS Integrity)
 * - M6.5: getSharedM65Engine() (Knowledge Traceability & Claim Provenance)
 * - M6.6: getSharedM66Engine() (Multi-Job & Batch Execution)
 * - M6.7: getSharedM67Engine() (Production Templates & Adaptive Planning)
 * - M6.8: getSharedM68Service() (Observability, Health, Traces, Logs, Incidents, Recovery)
 * - M6.9: getSharedM69RealtimeBus() (Authenticated SSE & Polling Real-Time Event Bus)
 */
import type { IncomingMessage, ServerResponse } from "node:http";
import type { DatabaseSync } from "node:sqlite";
import type { AuthUser } from "../security/authMiddleware.js";
import {
  M69_API_VERSION,
  M69_ERROR_CODES,
  M69_SCHEMA_VERSION,
  errEnvelope,
  extractHeader,
  httpStatusForErrorCode,
  mapCreateJobStatusToOutcome,
  okEnvelope,
  paginateSlice,
  parseBoundedPagination,
  type M69ErrorCode,
  type M69VerificationMatrix,
} from "./contracts.js";
import { buildM69OpenApiSpec, M69_V1_ROUTE_CATALOG } from "./openapi.js";
import {
  M69_EVENT_TYPES,
  getSharedM69RealtimeBus,
  type M69RealtimeEventType,
} from "./realtimeBus.js";
import {
  authorizeObservabilityJobFilter,
  buildJobOwnershipScope,
  filterRecordsForUserScope,
  getM610AbuseLimits,
  revokeJwtToken,
  sanitizeHeaderValue,
  sanitizeUntrustedResearchContent,
  validateBatchAbuseLimits,
  validateCreateRequestAbuseLimits,
  type JobOwnershipScope,
} from "../m610/securityGuards.js";

export interface M69ApiRequest {
  method: string;
  path: string;
  body?: unknown;
  query?: Record<string, string | undefined>;
  headers?: Record<string, string | string[] | undefined>;
  user?: AuthUser;
  rawReq?: IncomingMessage;
  rawRes?: ServerResponse;
}

export interface M69ApiResponse {
  status: (code: number) => M69ApiResponse;
  json: (data: unknown) => void;
  sendFile?: (filePath: string, contentType?: string) => void;
  setHeader?: (name: string, value: string) => void;
}

let indexesEnsured = false;
function ensureM69SqliteIndexes(db: DatabaseSync): void {
  if (indexesEnsured) return;
  indexesEnsured = true;
  try {
    const tables = db
      .prepare("SELECT name FROM sqlite_master WHERE type='table'")
      .all() as Array<{ name: string }>;
    const names = new Set(tables.map((t) => t.name));
    if (names.has("m671_create_jobs")) {
      db.exec(
        "CREATE INDEX IF NOT EXISTS idx_m671_jobs_owner_updated ON m671_create_jobs(owner_id, updated_at DESC);"
      );
      db.exec(
        "CREATE INDEX IF NOT EXISTS idx_m671_jobs_status_updated ON m671_create_jobs(status, updated_at DESC);"
      );
    }
    if (names.has("m64_artifacts")) {
      db.exec(
        "CREATE INDEX IF NOT EXISTS idx_m64_artifacts_job_key ON m64_artifacts(job_id, logical_key);"
      );
    }
  } catch {
    /* non-fatal if table does not exist yet */
  }
}

function deriveVerificationMatrix(artifact: {
  integrity_status?: string;
  validation_status?: string;
  approval_status?: string;
}): M69VerificationMatrix {
  const integrityVerified = artifact.integrity_status === "VERIFIED";
  const valRaw = String(artifact.validation_status ?? "NOT_VERIFIED").toUpperCase();
  const scientificallyValidated: M69VerificationMatrix["scientifically_validated"] =
    valRaw === "VERIFIED" || valRaw === "VALIDATED" || valRaw === "PASSED" || valRaw === "SCIENTIFICALLY_VERIFIED"
      ? "VERIFIED"
      : valRaw === "PARTIAL" || valRaw === "PARTIALLY_VERIFIED"
        ? "PARTIAL"
        : valRaw === "FAILED" || valRaw === "BLOCKED" || valRaw === "INVALID" || valRaw === "DISPUTED"
          ? "BLOCKED"
          : "NOT_VERIFIED";
  const appRaw = String(artifact.approval_status ?? "NOT_REVIEWED").toUpperCase();
  const humanApproved: M69VerificationMatrix["human_approved"] =
    appRaw === "APPROVED"
      ? "APPROVED"
      : appRaw === "REJECTED"
        ? "REJECTED"
        : "NOT_REVIEWED";
  return {
    registered: true,
    integrity_verified: integrityVerified,
    scientifically_validated: scientificallyValidated,
    human_approved: humanApproved,
  };
}

function requireAuthenticatedUser(
  req: M69ApiRequest,
  sendErr: (code: M69ErrorCode, message: string, details?: Record<string, unknown>) => void
): AuthUser | null {
  if (!req.user) {
    sendErr("AUTHENTICATION_REQUIRED", "Authentication required for /api/v1 endpoints");
    return null;
  }
  return req.user;
}

function requireMutatorRole(
  user: AuthUser,
  action: string,
  sendErr: (code: M69ErrorCode, message: string, details?: Record<string, unknown>) => void
): boolean {
  if (user.role === "viewer") {
    sendErr("PERMISSION_DENIED", `Viewer role cannot perform mutation: ${action}`, {
      role: user.role,
      action,
    });
    return false;
  }
  return true;
}

function mapHttpStatusToErrorCode(status: number, message = ""): M69ErrorCode {
  const m = message.toLowerCase();
  if (status === 401) return "AUTHENTICATION_REQUIRED";
  if (status === 403) return "PERMISSION_DENIED";
  if (status === 404) return "RESOURCE_NOT_FOUND";
  if (status === 429) return "RATE_LIMITED";
  if (status === 503) return "RESOURCE_UNAVAILABLE";
  if (status === 409) {
    if (m.includes("idempoten")) return "IDEMPOTENCY_CONFLICT";
    if (m.includes("cancel")) return "JOB_NOT_CANCELLABLE";
    return "RESOURCE_CONFLICT";
  }
  if (status === 422) {
    if (m.includes("integrity") || m.includes("sha256")) return "ARTIFACT_INTEGRITY_FAILURE";
    if (m.includes("scientific") || m.includes("claim")) return "SCIENTIFIC_VALIDATION_BLOCKED";
    return "VALIDATION_ERROR";
  }
  if (status === 400) {
    if (m.includes("workflow")) return "WORKFLOW_INVALID";
    return "VALIDATION_ERROR";
  }
  return "INTERNAL_ERROR";
}

/**
 * Handle any `/api/v1` or `/api/v1/*` request.
 * Returns `true` if handled, `false` if path is not under `/api/v1`.
 */
export async function handleM69V1Request(
  db: DatabaseSync,
  req: M69ApiRequest,
  res: M69ApiResponse
): Promise<boolean> {
  const { path, method } = req;
  if (path !== "/api/v1" && !path.startsWith("/api/v1/")) return false;

  ensureM69SqliteIndexes(db);

  const requestId =
    sanitizeHeaderValue(extractHeader(req.headers, "x-request-id")) ||
    `req-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
  const correlationId = sanitizeHeaderValue(extractHeader(req.headers, "x-correlation-id")) || requestId;

  res.setHeader?.("X-API-Version", M69_API_VERSION);
  res.setHeader?.("X-Schema-Version", M69_SCHEMA_VERSION);
  res.setHeader?.("X-Request-Id", requestId);
  res.setHeader?.("X-Correlation-Id", correlationId);

  const sendOk = <T>(
    data: T,
    opts?: { status?: number; pagination?: ReturnType<typeof paginateSlice>["pagination"] }
  ) => {
    const code = opts?.status ?? 200;
    res.status(code).json(
      okEnvelope(data, {
        requestId,
        correlationId,
        pagination: opts?.pagination,
      })
    );
  };

  const sendErr = (
    code: M69ErrorCode,
    message: string,
    details?: Record<string, unknown>,
    explicitStatus?: number
  ) => {
    const status = explicitStatus ?? httpStatusForErrorCode(code);
    res.status(status).json(
      errEnvelope(code, message, details, {
        requestId,
        correlationId,
      })
    );
  };

  try {
    const user = requireAuthenticatedUser(req, sendErr);
    if (!user) return true;

    const bus = getSharedM69RealtimeBus();
    const query = req.query ?? {};

    // Helper: Build cross-user ownership scope for non-admin telemetry/overview endpoints (M6.10 SEC-001)
    const loadOwnershipScope = async (): Promise<JobOwnershipScope> => {
      if (user.role === "admin") {
        return { isAdmin: true, userId: user.id, ownedJobIds: new Set(), foreignJobIds: new Set() };
      }
      const [{ getSharedM671Service }, { getSharedM66Engine }] = await Promise.all([
        import("../m671/index.js"),
        import("../m66/index.js"),
      ]);
      const m671Svc = getSharedM671Service({ db });
      const m66Eng = getSharedM66Engine({ db });
      const adminView: AuthUser = { id: "__scope_audit__", email: "scope@local", role: "admin" };
      const allCreateJobs = m671Svc.listJobsAuthorized(adminView, 1000).map((j) => ({
        job_id: j.create_job_id,
        owner_id: j.owner_id,
      }));
      const allM66Jobs = m66Eng.listJobContexts().map((j) => ({
        job_id: j.job_id,
        owner_id: j.owner_id,
      }));
      return buildJobOwnershipScope(user, [...allCreateJobs, ...allM66Jobs]);
    };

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
        import("../m671/index.js"),
        import("../m64/index.js"),
        import("../m65/index.js"),
        import("../m66/index.js"),
        import("../m67/index.js"),
        import("../m68/index.js"),
        import("../m62/index.js"),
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
      const { authorizeM6JobAccess } = await import("../m6/index.js");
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
      const { getSharedM671Service } = await import("../m671/index.js");
      const svc = getSharedM671Service({ db });
      sendOk(svc.getCapabilities());
      return true;
    }

    if (path === "/api/v1/create/plan" && method === "POST") {
      const [{ getSharedM671Service }, { getSharedM71Engine }] = await Promise.all([
        import("../m671/index.js"),
        import("../m71/index.js"),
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
          const { getSharedM74Engine } = await import("../m74/index.js");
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
          const { getSharedM75Engine } = await import("../m75/index.js");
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
          const { getSharedM77Engine } = await import("../m77/index.js");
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

    // ── 3b. M7.1 Universal Topic Understanding API (Phase L) ─────────────
    if (path === "/api/v1/understanding/domains" && method === "GET") {
      const { listUniversalDomains } = await import("../m71/index.js");
      const domains = listUniversalDomains();
      sendOk({ domains, count: domains.length });
      return true;
    }

    if (path === "/api/v1/understanding/normalize" && method === "POST") {
      const { normalizeTopicInput } = await import("../m71/index.js");
      const body = (req.body || {}) as Record<string, unknown>;
      if (typeof body.topic !== "string" || !body.topic.trim()) {
        sendErr("VALIDATION_ERROR", "topic string is required");
        return true;
      }
      const out = normalizeTopicInput(body.topic);
      if (out.security_flagged) {
        sendErr("VALIDATION_ERROR", "Input rejected by prompt-injection guard", { flags: out.security_flags });
        return true;
      }
      sendOk(out);
      return true;
    }

    if (path === "/api/v1/understanding/classify-domains" && method === "POST") {
      const { classifyUniversalDomains, normalizeTopicInput } = await import("../m71/index.js");
      const body = (req.body || {}) as Record<string, unknown>;
      if (typeof body.topic !== "string" || !body.topic.trim()) {
        sendErr("VALIDATION_ERROR", "topic string is required");
        return true;
      }
      const norm = normalizeTopicInput(body.topic);
      if (norm.security_flagged) {
        sendErr("VALIDATION_ERROR", "Input rejected by prompt-injection guard");
        return true;
      }
      const result = classifyUniversalDomains(
        norm.normalized_topic,
        typeof body.domain_hint === "string" ? body.domain_hint : undefined
      );
      sendOk(result);
      return true;
    }

    if (path === "/api/v1/understanding/decompose-concepts" && method === "POST") {
      const { classifyUniversalDomains, decomposeTopicConcepts, normalizeTopicInput } = await import("../m71/index.js");
      const body = (req.body || {}) as Record<string, unknown>;
      if (typeof body.topic !== "string" || !body.topic.trim()) {
        sendErr("VALIDATION_ERROR", "topic string is required");
        return true;
      }
      const norm = normalizeTopicInput(body.topic);
      if (norm.security_flagged) {
        sendErr("VALIDATION_ERROR", "Input rejected by prompt-injection guard");
        return true;
      }
      const dom = classifyUniversalDomains(norm.normalized_topic, typeof body.domain_hint === "string" ? body.domain_hint : undefined);
      const decomp = decomposeTopicConcepts(norm.normalized_topic, dom);
      sendOk({ domains: dom, decomposition: decomp });
      return true;
    }

    if (path === "/api/v1/understanding/prerequisite-graph" && method === "POST") {
      const { buildPrerequisiteGraph, classifyUniversalDomains, decomposeTopicConcepts, normalizeTopicInput } = await import("../m71/index.js");
      const body = (req.body || {}) as Record<string, unknown>;
      if (typeof body.topic !== "string" || !body.topic.trim()) {
        sendErr("VALIDATION_ERROR", "topic string is required");
        return true;
      }
      const norm = normalizeTopicInput(body.topic);
      if (norm.security_flagged) {
        sendErr("VALIDATION_ERROR", "Input rejected by prompt-injection guard");
        return true;
      }
      const dom = classifyUniversalDomains(norm.normalized_topic, typeof body.domain_hint === "string" ? body.domain_hint : undefined);
      const decomp = decomposeTopicConcepts(norm.normalized_topic, dom);
      const graph = buildPrerequisiteGraph(decomp.concepts);
      sendOk({ prerequisite_graph: graph });
      return true;
    }

    if (path === "/api/v1/understanding/complexity" && method === "POST") {
      const {
        analyzeTopicComplexity,
        buildPrerequisiteGraph,
        classifyUniversalDomains,
        decomposeTopicConcepts,
        normalizeTopicInput,
      } = await import("../m71/index.js");
      const body = (req.body || {}) as Record<string, unknown>;
      if (typeof body.topic !== "string" || !body.topic.trim()) {
        sendErr("VALIDATION_ERROR", "topic string is required");
        return true;
      }
      const norm = normalizeTopicInput(body.topic);
      if (norm.security_flagged) {
        sendErr("VALIDATION_ERROR", "Input rejected by prompt-injection guard");
        return true;
      }
      const dom = classifyUniversalDomains(norm.normalized_topic, typeof body.domain_hint === "string" ? body.domain_hint : undefined);
      const decomp = decomposeTopicConcepts(norm.normalized_topic, dom);
      const graph = buildPrerequisiteGraph(decomp.concepts);
      const complexity = analyzeTopicComplexity({ topic: norm.normalized_topic, domains: dom, decomposition: decomp, prereqGraph: graph });
      sendOk({ complexity });
      return true;
    }

    if (path === "/api/v1/understanding/misconceptions-gaps" && method === "POST") {
      const {
        analyzeMisconceptionsAndGaps,
        buildPrerequisiteGraph,
        classifyUniversalDomains,
        decomposeTopicConcepts,
        normalizeTopicInput,
      } = await import("../m71/index.js");
      const body = (req.body || {}) as Record<string, unknown>;
      if (typeof body.topic !== "string" || !body.topic.trim()) {
        sendErr("VALIDATION_ERROR", "topic string is required");
        return true;
      }
      const norm = normalizeTopicInput(body.topic);
      if (norm.security_flagged) {
        sendErr("VALIDATION_ERROR", "Input rejected by prompt-injection guard");
        return true;
      }
      const dom = classifyUniversalDomains(norm.normalized_topic, typeof body.domain_hint === "string" ? body.domain_hint : undefined);
      const decomp = decomposeTopicConcepts(norm.normalized_topic, dom);
      const graph = buildPrerequisiteGraph(decomp.concepts);
      const out = analyzeMisconceptionsAndGaps({ topic: norm.normalized_topic, domains: dom, decomposition: decomp, prereqGraph: graph });
      sendOk(out);
      return true;
    }

    if (path === "/api/v1/understanding/representations" && method === "POST") {
      const {
        classifyUniversalDomains,
        decomposeTopicConcepts,
        normalizeTopicInput,
        recommendVisualRepresentations,
      } = await import("../m71/index.js");
      const body = (req.body || {}) as Record<string, unknown>;
      if (typeof body.topic !== "string" || !body.topic.trim()) {
        sendErr("VALIDATION_ERROR", "topic string is required");
        return true;
      }
      const norm = normalizeTopicInput(body.topic);
      if (norm.security_flagged) {
        sendErr("VALIDATION_ERROR", "Input rejected by prompt-injection guard");
        return true;
      }
      const dom = classifyUniversalDomains(norm.normalized_topic, typeof body.domain_hint === "string" ? body.domain_hint : undefined);
      const decomp = decomposeTopicConcepts(norm.normalized_topic, dom);
      const representations = recommendVisualRepresentations({ domains: dom, decomposition: decomp });
      sendOk({ representations });
      return true;
    }

    if ((path === "/api/v1/understanding/interpret" || path === "/api/v1/understanding/plan") && method === "POST") {
      const body = (req.body || {}) as Record<string, unknown>;
      const wantsPersist = body.persist !== false;
      if (wantsPersist && !requireMutatorRole(user, "persist_topic_understanding", sendErr)) return true;
      if (typeof body.topic !== "string" || !body.topic.trim()) {
        sendErr("VALIDATION_ERROR", "topic string is required");
        return true;
      }
      const { getSharedM71Engine } = await import("../m71/index.js");
      const m71 = getSharedM71Engine({ db });
      try {
        const plan = await m71.generateUnderstandingPlan({
          topic: body.topic,
          language: typeof body.language === "string" ? body.language : undefined,
          target_audience: typeof body.target_audience === "string" ? body.target_audience : undefined,
          desired_scope: typeof body.desired_scope === "string" ? (body.desired_scope as any) : undefined,
          user_intent_hint: typeof body.user_intent_hint === "string" ? body.user_intent_hint : undefined,
          domain_hint: typeof body.domain_hint === "string" ? body.domain_hint : undefined,
          user_overrides: typeof body.user_overrides === "object" && body.user_overrides ? (body.user_overrides as any) : undefined,
          use_local_model: body.use_local_model === true,
          simulate_model_failure: body.simulate_model_failure === true,
          persist: wantsPersist,
          owner_id: user.id,
          job_id: typeof body.job_id === "string" ? body.job_id : undefined,
        });
        sendOk({ plan }, { status: wantsPersist ? 201 : 200 });
      } catch (e: any) {
        sendErr(e?.code || "VALIDATION_ERROR", e instanceof Error ? e.message : String(e));
      }
      return true;
    }

    if (path === "/api/v1/understanding" && method === "GET") {
      const { getSharedM71Engine } = await import("../m71/index.js");
      const m71 = getSharedM71Engine({ db });
      const { limit, offset } = parseBoundedPagination(query, { limit: 25, maxLimit: 100 });
      const all = m71.listUnderstandings(user, 100);
      const paged = paginateSlice(all, limit, offset);
      sendOk({ runs: paged.items }, { pagination: paged.pagination });
      return true;
    }

    const v1UnderMatch = path.match(/^\/api\/v1\/understanding\/([^/]+)$/);
    if (v1UnderMatch && method === "GET") {
      const topicId = decodeURIComponent(v1UnderMatch[1]!);
      const { isValidSafeId } = await import("../m6/index.js");
      if (!isValidSafeId(topicId)) {
        sendErr("VALIDATION_ERROR", "Invalid topic understanding ID");
        return true;
      }
      const { getSharedM71Engine } = await import("../m71/index.js");
      const m71 = getSharedM71Engine({ db });
      const lookup = m71.getUnderstandingByTopicId(topicId, user);
      if (!lookup.found) {
        sendErr("RESOURCE_NOT_FOUND", `Topic understanding not found: ${topicId}`);
        return true;
      }
      if (!lookup.allowed) {
        sendErr("PERMISSION_DENIED", `Access denied to topic understanding: ${topicId}`);
        return true;
      }
      sendOk({ plan: lookup.plan });
      return true;
    }

    // ── 3c. M7.2 Deep Research Intelligence Engine API (/api/v1/research/*) ─
    if (path === "/api/v1/research/providers" && method === "GET") {
      const { listBuiltinResearchProviders } = await import("../m72/index.js");
      sendOk({ providers: listBuiltinResearchProviders() });
      return true;
    }

    if (path === "/api/v1/research/plan" && method === "POST") {
      const body = (req.body || {}) as Record<string, unknown>;
      if (typeof body.topic !== "string" || !body.topic.trim()) {
        sendErr("VALIDATION_ERROR", "topic string is required");
        return true;
      }
      const [{ getSharedM71Engine }, { buildResearchPlanFromUnderstanding, decomposeResearchTasks, buildAndValidateM62ResearchDag }] =
        await Promise.all([import("../m71/index.js"), import("../m72/index.js")]);
      const m71 = getSharedM71Engine({ db });
      const understanding = await m71.generateUnderstandingPlan({
        topic: body.topic,
        language: typeof body.language === "string" ? body.language : undefined,
        owner_id: user.id,
        persist: false,
      });
      const plan = buildResearchPlanFromUnderstanding(understanding, {
        depth: typeof body.research_depth === "string" ? (body.research_depth as any) : undefined,
        maxSourcesPerTask: typeof body.max_sources_per_task === "number" ? body.max_sources_per_task : undefined,
        maxConcurrency: typeof body.max_concurrency === "number" ? body.max_concurrency : undefined,
        language: typeof body.language === "string" ? body.language : undefined,
      });
      const tasks = decomposeResearchTasks(plan, {
        providers: Array.isArray(body.providers) ? (body.providers as string[]) : undefined,
      });
      const { summary: task_dag } = buildAndValidateM62ResearchDag(plan, tasks);
      sendOk({ topic_understanding: understanding, plan, tasks, task_dag });
      return true;
    }

    if (path === "/api/v1/research/search" && method === "POST") {
      const body = (req.body || {}) as Record<string, unknown>;
      const qStr = typeof body.query === "string" ? body.query.trim() : "";
      if (!qStr) {
        sendErr("VALIDATION_ERROR", "query string is required");
        return true;
      }
      const { queryResearchProvider } = await import("../m72/index.js");
      const providers =
        Array.isArray(body.providers) && body.providers.length
          ? (body.providers as string[])
          : ["openalex", "crossref", "arxiv", "wikipedia"];
      const maxResults = Math.max(1, Math.min(Number(body.max_results ?? 3), 10));
      const offline = body.offline === true;
      const results = await Promise.all(
        providers.slice(0, 6).map((pid) => queryResearchProvider(pid, qStr, { maxResults, offline }))
      );
      sendOk({
        query: qStr,
        providers: results.map((r) => r.provider),
        sources: results.flatMap((r) => r.sources),
      });
      return true;
    }

    if (path === "/api/v1/research/retrieve" && method === "POST") {
      const body = (req.body || {}) as Record<string, unknown>;
      const { retrievePublicHtmlUrl, ingestLocalDocument } = await import("../m72/index.js");
      if (typeof body.url === "string" && body.url.trim()) {
        const source = await retrievePublicHtmlUrl(body.url.trim(), { offline: body.offline === true });
        sendOk({ source });
        return true;
      }
      if (typeof body.local_path === "string" && body.local_path.trim()) {
        if (!requireMutatorRole(user, "ingest_local_document", sendErr)) return true;
        const source = ingestLocalDocument(body.local_path.trim(), process.cwd());
        sendOk({ source });
        return true;
      }
      sendErr("VALIDATION_ERROR", "Either url or local_path is required");
      return true;
    }

    if (path === "/api/v1/research/runs" && method === "POST") {
      const body = (req.body || {}) as Record<string, unknown>;
      const wantsPersist = body.persist !== false;
      if (wantsPersist && !requireMutatorRole(user, "create_research_run", sendErr)) return true;
      if (typeof body.topic !== "string" && !body.topic_understanding_plan) {
        sendErr("VALIDATION_ERROR", "topic string or topic_understanding_plan is required");
        return true;
      }
      const idempKey =
        extractHeader(req.headers, "idempotency-key") ||
        (typeof body.idempotency_key === "string" ? body.idempotency_key : undefined);
      const { getSharedM72Engine } = await import("../m72/index.js");
      const m72 = getSharedM72Engine({ db });
      try {
        const run = await m72.executeResearchRun({
          topic: typeof body.topic === "string" ? body.topic : undefined,
          topic_understanding_plan: body.topic_understanding_plan as any,
          language: typeof body.language === "string" ? body.language : undefined,
          research_depth: typeof body.research_depth === "string" ? (body.research_depth as any) : undefined,
          providers: Array.isArray(body.providers) ? (body.providers as string[]) : undefined,
          max_sources_per_task: typeof body.max_sources_per_task === "number" ? body.max_sources_per_task : undefined,
          max_concurrency: typeof body.max_concurrency === "number" ? body.max_concurrency : undefined,
          offline: body.offline === true,
          persist: wantsPersist,
          owner_id: user.id,
          job_id: typeof body.job_id === "string" ? body.job_id : undefined,
          idempotency_key: idempKey,
          local_document_paths: Array.isArray(body.local_document_paths)
            ? (body.local_document_paths as string[])
            : undefined,
        });
        sendOk({ run }, { status: wantsPersist ? 201 : 200 });
      } catch (e: any) {
        sendErr(e?.code || "VALIDATION_ERROR", e instanceof Error ? e.message : String(e));
      }
      return true;
    }

    if (path === "/api/v1/research/runs" && method === "GET") {
      const { getSharedM72Engine } = await import("../m72/index.js");
      const m72 = getSharedM72Engine({ db });
      const { limit, offset } = parseBoundedPagination(query, { limit: 25, maxLimit: 100 });
      const all = m72.listResearchRuns(user, 100);
      const paged = paginateSlice(all, limit, offset);
      sendOk({ runs: paged.items }, { pagination: paged.pagination });
      return true;
    }

    const v1ResearchAnnotate = path.match(/^\/api\/v1\/research\/runs\/([^/]+)\/sources\/([^/]+)\/annotate$/);
    if (v1ResearchAnnotate && method === "POST") {
      if (!requireMutatorRole(user, "annotate_research_source", sendErr)) return true;
      const runId = decodeURIComponent(v1ResearchAnnotate[1]!);
      const sourceId = decodeURIComponent(v1ResearchAnnotate[2]!);
      const body = (req.body || {}) as Record<string, unknown>;
      const { getSharedM72Engine } = await import("../m72/index.js");
      const m72 = getSharedM72Engine({ db });
      const res = m72.annotateSourceMetadata({
        runId,
        sourceId,
        note: typeof body.note === "string" ? body.note : "",
        user,
      });
      if (!res.ok) {
        sendErr(mapHttpStatusToErrorCode(res.status, res.error), res.error || "Annotation failed", {}, res.status);
        return true;
      }
      sendOk({ run: res.run });
      return true;
    }

    const v1ResearchRunMatch = path.match(
      /^\/api\/v1\/research\/runs\/([^/]+)(?:\/(plan|sources|evidence|claims|contradictions|compare|gaps|synthesis))?$/
    );
    if (v1ResearchRunMatch && method === "GET") {
      const runId = decodeURIComponent(v1ResearchRunMatch[1]!);
      const sub = v1ResearchRunMatch[2];
      const { isValidSafeId } = await import("../m6/index.js");
      if (!isValidSafeId(runId)) {
        sendErr("VALIDATION_ERROR", "Invalid research run ID");
        return true;
      }
      const { getSharedM72Engine } = await import("../m72/index.js");
      const m72 = getSharedM72Engine({ db });
      const lookup = m72.getResearchRunById(runId, user);
      if (!lookup.found) {
        sendErr("RESOURCE_NOT_FOUND", `Research run not found: ${runId}`);
        return true;
      }
      if (!lookup.allowed || !lookup.run) {
        sendErr("PERMISSION_DENIED", `Access denied to research run: ${runId}`);
        return true;
      }
      const r = lookup.run;
      if (!sub) sendOk({ run: r });
      else if (sub === "plan") sendOk({ plan: r.plan, tasks: r.tasks, task_dag: r.task_dag });
      else if (sub === "sources") sendOk({ sources: r.sources, source_quality: r.source_quality });
      else if (sub === "evidence") sendOk({ evidence: r.evidence });
      else if (sub === "claims") sendOk({ claims: r.claims });
      else if (sub === "contradictions") sendOk({ contradictions: r.contradictions });
      else if (sub === "compare") sendOk({ syntheses: r.syntheses });
      else if (sub === "gaps") sendOk({ completeness: r.completeness });
      else if (sub === "synthesis") sendOk({ document: r.document });
      return true;
    }

    // ── 3d. M7.3 Universal Scientific Reasoning Engine API (/api/v1/reasoning/*) ─
    if (path === "/api/v1/reasoning/validate" && method === "POST") {
      const body = (req.body || {}) as Record<string, unknown>;
      const persist = body.persist !== false;
      if (persist && !requireMutatorRole(user, "persist_reasoning_case", sendErr)) return true;
      const claimText = typeof body.claim === "string" ? body.claim.trim() : "";
      if (!claimText) {
        sendErr("VALIDATION_ERROR", "claim (non-empty string) is required");
        return true;
      }
      const san = sanitizeUntrustedResearchContent(claimText);
      if (san.injectionDetected) {
        sendErr("VALIDATION_ERROR", "Rejected claim containing prompt-injection directives", {
          matchedRuleIds: san.matchedRuleIds,
        });
        return true;
      }
      const idempHeader = extractHeader(req.headers, "idempotency-key");
      const { getSharedM73Engine } = await import("../m73/index.js");
      const m73 = getSharedM73Engine({ db });
      try {
        const reasoningCase = m73.validateClaim({
          ...(body as any),
          claim: claimText,
          owner_id: user.id,
          persist,
          idempotency_key: idempHeader ?? (typeof body.idempotency_key === "string" ? body.idempotency_key : undefined),
        });
        sendOk({ reasoning_case: reasoningCase }, { status: persist ? 201 : 200 });
      } catch (e) {
        sendErr("VALIDATION_ERROR", e instanceof Error ? e.message : String(e));
      }
      return true;
    }

    if (path === "/api/v1/reasoning/equation" && method === "POST") {
      const body = (req.body || {}) as Record<string, unknown>;
      const persist = body.persist === true;
      if (persist && !requireMutatorRole(user, "persist_reasoning_case", sendErr)) return true;
      const { getSharedM73Engine } = await import("../m73/index.js");
      const m73 = getSharedM73Engine({ db });
      const mode = typeof body.math_mode === "string" ? body.math_mode : body.derivation_steps ? "DERIVATION" : "EQUIVALENCE";
      const claim =
        typeof body.claim === "string" && body.claim.trim()
          ? body.claim.trim()
          : `${mode}: ${String(body.expression ?? "")} => ${String(body.expected_expression ?? "")}`;
      const reasoningCase = m73.validateClaim({
        claim,
        domain: "mathematics",
        claim_type: "MATHEMATICAL",
        assumptions: Array.isArray(body.assumptions) ? (body.assumptions as string[]) : [],
        structured_input: {
          math_mode: mode as any,
          expression: typeof body.expression === "string" ? body.expression : undefined,
          expected_expression: typeof body.expected_expression === "string" ? body.expected_expression : undefined,
          variable: typeof body.variable === "string" ? body.variable : "x",
          derivation_steps: Array.isArray(body.derivation_steps) ? (body.derivation_steps as any) : undefined,
          fourier_signal: typeof body.fourier_signal === "string" ? (body.fourier_signal as any) : undefined,
          fourier_harmonics: typeof body.fourier_harmonics === "number" ? body.fourier_harmonics : undefined,
          series_type: typeof body.series_type === "string" ? (body.series_type as any) : undefined,
          series_param: typeof body.series_param === "number" ? body.series_param : undefined,
          claimed_converges: typeof body.claimed_converges === "boolean" ? body.claimed_converges : undefined,
          matrix_a: Array.isArray(body.matrix_a) ? (body.matrix_a as any) : undefined,
          matrix_b: Array.isArray(body.matrix_b) ? (body.matrix_b as any) : undefined,
          claimed_matrix: Array.isArray(body.claimed_matrix) ? (body.claimed_matrix as any) : undefined,
        },
        owner_id: user.id,
        persist,
      });
      sendOk({ reasoning_case: reasoningCase });
      return true;
    }

    if (path === "/api/v1/reasoning/units" && method === "POST") {
      const body = (req.body || {}) as Record<string, unknown>;
      const lhs = typeof body.lhs_unit === "string" ? body.lhs_unit.trim() : "";
      const rhs = typeof body.rhs_unit === "string" ? body.rhs_unit.trim() : "";
      if (!lhs || !rhs) {
        sendErr("VALIDATION_ERROR", "lhs_unit and rhs_unit are required");
        return true;
      }
      const { getSharedM73Engine } = await import("../m73/index.js");
      const m73 = getSharedM73Engine({ db });
      const reasoningCase = m73.validateClaim({
        claim: typeof body.claim === "string" ? body.claim : `Dimensional check: [${lhs}] == [${rhs}]`,
        domain: "physics",
        claim_type: "PHYSICAL",
        structured_input: { physics_mode: "DIMENSIONAL", lhs_unit: lhs, rhs_unit: rhs },
        owner_id: user.id,
        persist: false,
      });
      sendOk({ reasoning_case: reasoningCase });
      return true;
    }

    if (path === "/api/v1/reasoning/model" && method === "POST") {
      const body = (req.body || {}) as Record<string, unknown>;
      const domain = typeof body.domain === "string" ? body.domain.trim() : "";
      const concept = typeof body.concept === "string" ? body.concept.trim() : "";
      if (!domain || !concept) {
        sendErr("VALIDATION_ERROR", "domain and concept are required for simulation model validation");
        return true;
      }
      const { getSharedM73Engine } = await import("../m73/index.js");
      const m73 = getSharedM73Engine({ db });
      const reasoningCase = m73.validateClaim({
        claim: typeof body.claim === "string" ? body.claim : `Validate simulation model ${domain}/${concept}`,
        domain,
        claim_type: "MODEL_BASED",
        structured_input: {
          simulation_domain: domain,
          simulation_concept: concept,
          simulation_params: typeof body.params === "object" && body.params ? (body.params as Record<string, unknown>) : {},
        },
        owner_id: user.id,
        persist: false,
      });
      sendOk({ reasoning_case: reasoningCase, simulation_validation: reasoningCase.simulation_validation });
      return true;
    }

    if ((path === "/api/v1/reasoning/assumptions" || path === "/api/v1/reasoning/counterexamples" || path === "/api/v1/reasoning/compare") && method === "POST") {
      const body = (req.body || {}) as Record<string, unknown>;
      const claimText = typeof body.claim === "string" ? body.claim.trim() : "";
      if (!claimText) {
        sendErr("VALIDATION_ERROR", "claim (non-empty string) is required");
        return true;
      }
      const { getSharedM73Engine } = await import("../m73/index.js");
      const m73 = getSharedM73Engine({ db });
      const rc = m73.validateClaim({ ...(body as any), claim: claimText, owner_id: user.id, persist: false });
      if (path.endsWith("/assumptions")) {
        sendOk({
          reasoning_case_id: rc.reasoning_case_id,
          assumptions: rc.assumptions,
          missing_assumptions: rc.missing_assumptions,
          limitations: rc.limitations,
          downstream_impact: rc.downstream_impact,
        });
      } else if (path.endsWith("/counterexamples")) {
        sendOk({
          reasoning_case_id: rc.reasoning_case_id,
          verdict: rc.verdict,
          counterexamples: rc.counterexamples,
          recommended_correction: rc.recommended_correction,
        });
      } else {
        sendOk({
          reasoning_case_id: rc.reasoning_case_id,
          verdict: rc.verdict,
          independent_validation: rc.independent_validation,
          validation_methods: rc.validation_methods,
        });
      }
      return true;
    }

    if (path === "/api/v1/reasoning/cases" && method === "GET") {
      const { getSharedM73Engine } = await import("../m73/index.js");
      const m73 = getSharedM73Engine({ db });
      const { limit, offset } = parseBoundedPagination(query, { limit: 25, maxLimit: 100 });
      const all = m73.listReasoningCases(user, 200);
      const paged = paginateSlice(all, limit, offset);
      sendOk({ cases: paged.items }, { pagination: paged.pagination });
      return true;
    }

    const v1ReasoningCaseMatch = path.match(/^\/api\/v1\/reasoning\/cases\/([^/]+)(?:\/(verdict))?$/);
    if (v1ReasoningCaseMatch && method === "GET") {
      const caseId = decodeURIComponent(v1ReasoningCaseMatch[1]!);
      const sub = v1ReasoningCaseMatch[2];
      const { isValidSafeId } = await import("../m6/index.js");
      if (!isValidSafeId(caseId)) {
        sendErr("VALIDATION_ERROR", "Invalid reasoning case ID");
        return true;
      }
      const { getSharedM73Engine } = await import("../m73/index.js");
      const m73 = getSharedM73Engine({ db });
      const lookup = m73.getReasoningCaseById(caseId, user);
      if (!lookup.found) {
        sendErr("RESOURCE_NOT_FOUND", `Reasoning case not found: ${caseId}`);
        return true;
      }
      if (!lookup.allowed || !lookup.reasoningCase) {
        sendErr("PERMISSION_DENIED", `Access denied to reasoning case: ${caseId}`);
        return true;
      }
      const rc = lookup.reasoningCase;
      if (sub === "verdict") {
        sendOk({
          reasoning_case_id: rc.reasoning_case_id,
          claim: rc.original_claim,
          domain: rc.domain,
          claim_type: rc.claim_type,
          verdict: rc.verdict,
          verdict_rationale: rc.verdict_rationale,
          uncertainty: rc.uncertainty,
          missing_assumptions: rc.missing_assumptions,
          counterexamples: rc.counterexamples,
          independent_validation: rc.independent_validation,
          limitations: rc.limitations,
          recommended_correction: rc.recommended_correction,
          downstream_impact: rc.downstream_impact,
          evidence_references: rc.evidence_references,
        });
      } else {
        sendOk({ reasoning_case: rc });
      }
      return true;
    }

    // ── 3e. M7.4 Adaptive Explanation Intelligence Engine API (/api/v1/explanations/*) ─
    if (path === "/api/v1/explanations/generate" && method === "POST") {
      const body = (req.body || {}) as Record<string, unknown>;
      const persist = body.persist !== false;
      if (persist && !requireMutatorRole(user, "persist_explanation_plan", sendErr)) return true;
      const topicText = typeof body.topic === "string" ? body.topic.trim() : "";
      if (!topicText) {
        sendErr("VALIDATION_ERROR", "topic (non-empty string) is required");
        return true;
      }
      const san = sanitizeUntrustedResearchContent(topicText);
      if (san.injectionDetected) {
        sendErr("VALIDATION_ERROR", "Rejected topic containing prompt-injection directives", {
          matchedRuleIds: san.matchedRuleIds,
        });
        return true;
      }
      const idempHeader = extractHeader(req.headers, "idempotency-key");
      const { getSharedM74Engine } = await import("../m74/index.js");
      const m74 = getSharedM74Engine({ db });
      try {
        const plan = await m74.generateExplanationPlan({
          ...(body as any),
          topic: topicText,
          owner_id: user.id,
          persist,
          idempotency_key: idempHeader ?? (typeof body.idempotency_key === "string" ? body.idempotency_key : undefined),
        });
        sendOk({ explanation_plan: plan }, { status: persist ? 201 : 200 });
      } catch (e) {
        sendErr("VALIDATION_ERROR", e instanceof Error ? e.message : String(e));
      }
      return true;
    }

    if (path === "/api/v1/explanations/plans" && method === "GET") {
      const { getSharedM74Engine } = await import("../m74/index.js");
      const m74 = getSharedM74Engine({ db });
      const { limit, offset } = parseBoundedPagination(query, { limit: 25, maxLimit: 100 });
      const all = m74.listExplanationPlans(user, 200);
      const paged = paginateSlice(all, limit, offset);
      sendOk({ plans: paged.items }, { pagination: paged.pagination });
      return true;
    }

    const v1ExplanationMatch = path.match(/^\/api\/v1\/explanations\/plans\/([^/]+)(?:\/(quality|segments))?$/);
    if (v1ExplanationMatch && method === "GET") {
      const expId = decodeURIComponent(v1ExplanationMatch[1]!);
      const sub = v1ExplanationMatch[2];
      const { isValidSafeId } = await import("../m6/index.js");
      if (!isValidSafeId(expId)) {
        sendErr("VALIDATION_ERROR", "Invalid explanation plan ID");
        return true;
      }
      const { getSharedM74Engine } = await import("../m74/index.js");
      const m74 = getSharedM74Engine({ db });
      const lookup = m74.getExplanationPlanById(expId, user);
      if (!lookup.found) {
        sendErr("RESOURCE_NOT_FOUND", `Explanation plan not found: ${expId}`);
        return true;
      }
      if (!lookup.allowed || !lookup.plan) {
        sendErr("PERMISSION_DENIED", `Access denied to explanation plan: ${expId}`);
        return true;
      }
      if (sub === "quality") {
        sendOk({
          explanation_id: lookup.plan.explanation_id,
          status: lookup.plan.status,
          version: lookup.plan.version,
          quality_report: lookup.plan.quality_report,
          refinement_history: lookup.plan.refinement_history,
          pacing_report: lookup.plan.pacing_report,
        });
      } else if (sub === "segments") {
        sendOk({
          explanation_id: lookup.plan.explanation_id,
          audience_profile: lookup.plan.audience_profile,
          explanation_segments: lookup.plan.explanation_segments,
        });
      } else {
        sendOk({ explanation_plan: lookup.plan });
      }
      return true;
    }

    // ── 3f. M7.5 Autonomous Visual Director API (/api/v1/visual-director/*) ──
    if (path === "/api/v1/visual-director/capabilities" && method === "GET") {
      const { probeM75RuntimeCapabilities } = await import("../m75/index.js");
      const capabilities = await probeM75RuntimeCapabilities();
      sendOk({ capabilities });
      return true;
    }

    if (path === "/api/v1/visual-director/plan" && method === "POST") {
      const body = (req.body || {}) as Record<string, unknown>;
      const persist = body.persist !== false;
      if (persist && !requireMutatorRole(user, "persist_visual_direction_plan", sendErr)) return true;
      const topicText = typeof body.topic === "string" ? body.topic.trim() : "";
      if (!topicText) {
        sendErr("VALIDATION_ERROR", "topic (non-empty string) is required");
        return true;
      }
      const san = sanitizeUntrustedResearchContent(topicText);
      if (san.injectionDetected) {
        sendErr("VALIDATION_ERROR", "Rejected topic containing prompt-injection directives", {
          matchedRuleIds: san.matchedRuleIds,
        });
        return true;
      }
      const idempHeader = extractHeader(req.headers, "idempotency-key");
      const { getSharedM75Engine } = await import("../m75/index.js");
      const m75 = getSharedM75Engine({ db });
      try {
        const resPlan = await m75.generateVisualDirectionPlan({
          ...(body as any),
          topic: topicText,
          owner_id: user.id,
          persist,
          idempotency_key:
            idempHeader ?? (typeof body.idempotency_key === "string" ? body.idempotency_key : undefined),
        });
        sendOk(
          { visual_direction_plan: resPlan.plan, deduplicated: resPlan.deduplicated },
          { status: persist && !resPlan.deduplicated ? 201 : 200 }
        );
      } catch (e) {
        sendErr("VALIDATION_ERROR", e instanceof Error ? e.message : String(e));
      }
      return true;
    }

    if (path === "/api/v1/visual-director/plans" && method === "GET") {
      const { getSharedM75Engine } = await import("../m75/index.js");
      const m75 = getSharedM75Engine({ db });
      const { limit, offset } = parseBoundedPagination(query, { limit: 25, maxLimit: 100 });
      const all = m75.listVisualPlans(user, 100);
      const paged = paginateSlice(all, limit, offset);
      sendOk({ plans: paged.items }, { pagination: paged.pagination });
      return true;
    }

    const v1VisualPlanMatch = path.match(/^\/api\/v1\/visual-director\/plans\/([^/]+)(?:\/(quality))?$/);
    if (v1VisualPlanMatch && method === "GET") {
      const vpId = decodeURIComponent(v1VisualPlanMatch[1]!);
      const sub = v1VisualPlanMatch[2];
      const { isValidSafeId } = await import("../m6/index.js");
      if (!isValidSafeId(vpId)) {
        sendErr("VALIDATION_ERROR", "Invalid visual plan ID");
        return true;
      }
      const { getSharedM75Engine } = await import("../m75/index.js");
      const m75 = getSharedM75Engine({ db });
      const lookup = m75.getVisualPlanById(vpId, user);
      if (!lookup.found) {
        sendErr("RESOURCE_NOT_FOUND", `Visual direction plan not found: ${vpId}`);
        return true;
      }
      if (!lookup.allowed || !lookup.plan) {
        sendErr("PERMISSION_DENIED", `Access denied to visual direction plan: ${vpId}`);
        return true;
      }
      if (sub === "quality") {
        sendOk({
          visual_plan_id: lookup.plan.visual_plan_id,
          status: lookup.plan.status,
          version: lookup.plan.version,
          quality_report: lookup.plan.quality_report,
          refinement_history: lookup.plan.refinement_history,
          resource_estimates: lookup.plan.resource_estimates,
        });
      } else {
        sendOk({ visual_direction_plan: lookup.plan });
      }
      return true;
    }

    // ── 3g. M7.7 Universal Narrative & Storytelling API (/api/v1/narrative/*) ──
    if (path === "/api/v1/narrative/structures" && method === "GET") {
      const { M77_STORY_STRUCTURES, M77_STORYTELLING_STYLES, M77_PERSONAS } = await import("../m77/index.js");
      sendOk({
        structures: Object.values(M77_STORY_STRUCTURES),
        styles: Object.values(M77_STORYTELLING_STYLES),
        personas: Object.values(M77_PERSONAS),
      });
      return true;
    }

    if (path === "/api/v1/narrative/plan" && method === "POST") {
      const body = (req.body || {}) as Record<string, unknown>;
      const persist = body.persist !== false;
      if (persist && !requireMutatorRole(user, "persist_narrative_plan", sendErr)) return true;
      if (typeof body.topic !== "string" || !body.topic.trim()) {
        sendErr("VALIDATION_ERROR", "Missing required non-empty 'topic' string");
        return true;
      }
      const { getSharedM77Engine } = await import("../m77/index.js");
      const m77 = getSharedM77Engine({ db });
      const idempKey = extractHeader(req.headers, "idempotency-key") || (typeof body.idempotency_key === "string" ? body.idempotency_key : undefined);
      const plan = await m77.generateNarrativePlan({
        topic: body.topic.trim(),
        language: typeof body.language === "string" ? body.language : "en",
        audience: typeof body.audience === "string" ? body.audience : undefined,
        durationPreset: typeof body.durationPreset === "string" ? (body.durationPreset as any) : undefined,
        targetDurationSec: typeof body.targetDurationSec === "number" ? body.targetDurationSec : undefined,
        narrativeStyle: typeof body.narrativeStyle === "string" ? (body.narrativeStyle as any) : undefined,
        narrativeStructure: typeof body.narrativeStructure === "string" ? (body.narrativeStructure as any) : undefined,
        hookType: typeof body.hookType === "string" ? (body.hookType as any) : undefined,
        personaId: typeof body.personaId === "string" ? (body.personaId as any) : undefined,
        parentPlanId: typeof body.parentPlanId === "string" ? body.parentPlanId : undefined,
        ownerId: user.id,
        idempotencyKey: idempKey,
        persist,
      });
      sendOk({ narrative_plan: plan }, { status: persist ? 201 : 200 });
      return true;
    }

    if (path === "/api/v1/narrative/variants" && method === "POST") {
      const body = (req.body || {}) as Record<string, unknown>;
      if (typeof body.topic !== "string" || !body.topic.trim()) {
        sendErr("VALIDATION_ERROR", "Missing required non-empty 'topic' string");
        return true;
      }
      const persist = body.persist === true;
      if (persist && !requireMutatorRole(user, "persist_narrative_variants", sendErr)) return true;
      const { getSharedM77Engine } = await import("../m77/index.js");
      const m77 = getSharedM77Engine({ db });
      const cmp = await m77.compareNarrativeVariants({
        topic: body.topic.trim(),
        language: typeof body.language === "string" ? body.language : "en",
        audience: typeof body.audience === "string" ? body.audience : undefined,
        durationPreset: typeof body.durationPreset === "string" ? (body.durationPreset as any) : "60s",
        ownerId: user.id,
        persist,
      });
      sendOk({ comparison: cmp.report, plans: cmp.plans });
      return true;
    }

    if (path === "/api/v1/narrative/plans" && method === "GET") {
      const { getSharedM77Engine } = await import("../m77/index.js");
      const m77 = getSharedM77Engine({ db });
      const { limit, offset } = parseBoundedPagination(query, { limit: 25, maxLimit: 100 });
      const scope = await loadOwnershipScope();
      const all = m77.listNarrativePlans({
        ownerScope: { isAdmin: scope.isAdmin, userId: user.id },
        limit: 100,
      });
      const paged = paginateSlice(all, limit, offset);
      sendOk({ plans: paged.items }, { pagination: paged.pagination });
      return true;
    }

    const v1NarrativeMatch = path.match(/^\/api\/v1\/narrative\/plans\/([^/]+)$/);
    if (v1NarrativeMatch && method === "GET") {
      const { getSharedM77Engine } = await import("../m77/index.js");
      const m77 = getSharedM77Engine({ db });
      const scope = await loadOwnershipScope();
      const planId = decodeURIComponent(v1NarrativeMatch[1]!);
      const found = m77.getNarrativePlan(planId, { isAdmin: scope.isAdmin, userId: user.id });
      if (!found) {
        sendErr("RESOURCE_NOT_FOUND", `Narrative plan "${planId}" not found or access denied`);
        return true;
      }
      sendOk({ narrative_plan: found });
      return true;
    }

    // ── 3h. M7.8 Universal Adaptive Audio Intelligence Engine API (/api/v1/audio-intelligence/*) ─
    if (path === "/api/v1/audio-intelligence/capabilities" && method === "GET") {
      const { getSharedM78Engine } = await import("../m78/index.js");
      const m78 = getSharedM78Engine({ db });
      const refresh = query.refresh === "true";
      const capabilities = await m78.getCapabilities(refresh);
      sendOk({ capabilities });
      return true;
    }

    if (path === "/api/v1/audio-intelligence/plan" && method === "POST") {
      const body = (req.body || {}) as Record<string, unknown>;
      if (typeof body.topic !== "string" || !body.topic.trim()) {
        sendErr("VALIDATION_ERROR", "Missing required non-empty 'topic' string");
        return true;
      }
      const { getSharedM78Engine } = await import("../m78/index.js");
      const m78 = getSharedM78Engine({ db });
      const plan = await m78.createPlan(body as any);
      sendOk({ audio_plan: plan }, { status: 201 });
      return true;
    }

    if (path === "/api/v1/audio-intelligence/execute" && method === "POST") {
      if (!requireMutatorRole(user, "execute_audio_plan", sendErr)) return true;
      const body = (req.body || {}) as Record<string, unknown>;
      const { getSharedM78Engine } = await import("../m78/index.js");
      const m78 = getSharedM78Engine({ db });
      let plan =
        typeof body.planId === "string" && body.planId.trim()
          ? m78.getPlanById(body.planId.trim())?.plan ?? null
          : null;
      if (!plan) {
        if (typeof body.topic !== "string" || !body.topic.trim()) {
          sendErr("VALIDATION_ERROR", "Provide either an existing 'planId' or a non-empty 'topic'");
          return true;
        }
        plan = await m78.createPlan(body as any);
      }
      const result = await m78.executePlan(plan, {
        maxRefinementRetries:
          typeof body.maxRefinementRetries === "number" ? body.maxRefinementRetries : 2,
      });
      sendOk({ audio_result: result }, { status: result.status === "COMPLETED" ? 200 : 202 });
      return true;
    }

    if (path === "/api/v1/audio-intelligence/plans" && method === "GET") {
      const { getSharedM78Engine } = await import("../m78/index.js");
      const m78 = getSharedM78Engine({ db });
      const { limit, offset } = parseBoundedPagination(query, { limit: 25, maxLimit: 100 });
      const all = m78.listPlans(100);
      const paged = paginateSlice(all, limit, offset);
      sendOk({ plans: paged.items }, { pagination: paged.pagination });
      return true;
    }

    const v1AudioPlanMatch = path.match(/^\/api\/v1\/audio-intelligence\/plans\/([^/]+)$/);
    if (v1AudioPlanMatch && method === "GET") {
      const { getSharedM78Engine } = await import("../m78/index.js");
      const m78 = getSharedM78Engine({ db });
      const planId = decodeURIComponent(v1AudioPlanMatch[1]!);
      const found = m78.getPlanById(planId);
      if (!found) {
        sendErr("RESOURCE_NOT_FOUND", `Audio plan "${planId}" not found`);
        return true;
      }
      sendOk({ audio_plan: found.plan, audio_result: found.result });
      return true;
    }

    // ── 3i. M7.9 Universal Educational Quality Optimization Engine (/api/v1/educational-quality/*) ─
    if (path === "/api/v1/educational-quality/evaluate" && method === "POST") {
      const body = (req.body || {}) as Record<string, unknown>;
      if (typeof body.topic !== "string" || !body.topic.trim()) {
        sendErr("VALIDATION_ERROR", "Missing required non-empty 'topic' string");
        return true;
      }
      const { getSharedM79Engine } = await import("../m79/index.js");
      const m79 = getSharedM79Engine({ db });
      const idempKey = extractHeader(req.headers, "idempotency-key") || undefined;
      const report = await m79.evaluate(
        {
          ...(body as any),
          topic: body.topic.trim(),
          ownerId: user.id,
          learningObjectives: Array.isArray(body.learningObjectives) ? body.learningObjectives : [],
        },
        { idempotencyKey: idempKey }
      );
      sendOk({ quality_report: report }, { status: 201 });
      return true;
    }

    if (path === "/api/v1/educational-quality/optimize" && method === "POST") {
      if (!requireMutatorRole(user, "optimize_educational_quality", sendErr)) return true;
      const body = (req.body || {}) as Record<string, unknown>;
      if (typeof body.topic !== "string" || !body.topic.trim()) {
        sendErr("VALIDATION_ERROR", "Missing required non-empty 'topic' string");
        return true;
      }
      const { getSharedM79Engine } = await import("../m79/index.js");
      const m79 = getSharedM79Engine({ db });
      const optRes = await m79.optimize(
        {
          ...(body as any),
          topic: body.topic.trim(),
          ownerId: user.id,
          learningObjectives: Array.isArray(body.learningObjectives) ? body.learningObjectives : [],
        },
        { maxIterations: typeof body.maxIterations === "number" ? body.maxIterations : 2 }
      );
      sendOk({ optimization: optRes }, { status: 200 });
      return true;
    }

    if (path === "/api/v1/educational-quality/reports" && method === "GET") {
      const { getSharedM79Engine } = await import("../m79/index.js");
      const m79 = getSharedM79Engine({ db });
      const scope = await loadOwnershipScope();
      const { limit, offset } = parseBoundedPagination(query, { limit: 25, maxLimit: 100 });
      const all = m79.listReports({ ownerScope: { isAdmin: scope.isAdmin, userId: user.id }, limit: 100 });
      const paged = paginateSlice(all, limit, offset);
      sendOk({ reports: paged.items }, { pagination: paged.pagination });
      return true;
    }

    if (path === "/api/v1/educational-quality/optimizations" && method === "GET") {
      const { getSharedM79Engine } = await import("../m79/index.js");
      const m79 = getSharedM79Engine({ db });
      const scope = await loadOwnershipScope();
      const items = m79.listOptimizations({ isAdmin: scope.isAdmin, userId: user.id });
      sendOk({ optimizations: items });
      return true;
    }

    const v1EduQualMatch = path.match(/^\/api\/v1\/educational-quality\/reports\/([^/]+)(?:\/(findings|objectives|review))?$/);
    if (v1EduQualMatch) {
      const reportId = decodeURIComponent(v1EduQualMatch[1]!);
      const sub = v1EduQualMatch[2];
      const { getSharedM79Engine } = await import("../m79/index.js");
      const m79 = getSharedM79Engine({ db });
      const scope = await loadOwnershipScope();
      const lookup = m79.getReportById(reportId, { isAdmin: scope.isAdmin, userId: user.id });
      if (!lookup.found) {
        sendErr("RESOURCE_NOT_FOUND", `Educational quality report "${reportId}" not found`);
        return true;
      }
      if (!lookup.allowed || !lookup.report) {
        sendErr("PERMISSION_DENIED", `Access denied to educational quality report "${reportId}"`);
        return true;
      }
      if (sub === "review" && method === "POST") {
        if (!requireMutatorRole(user, "submit_human_review", sendErr)) return true;
        const body = (req.body || {}) as Record<string, unknown>;
        const decision = body.decision;
        if (decision !== "APPROVED" && decision !== "REJECTED" && decision !== "NEEDS_CHANGES") {
          sendErr("VALIDATION_ERROR", "decision must be APPROVED, REJECTED, or NEEDS_CHANGES");
          return true;
        }
        const updated = m79.submitHumanReview({
          reportId,
          reviewerId: user.id,
          decision,
          notes: typeof body.notes === "string" ? body.notes : undefined,
        });
        sendOk({ quality_report: updated });
        return true;
      }
      if (method === "GET") {
        if (sub === "findings") {
          sendOk({
            reportId,
            criticalFindings: lookup.report.criticalFindings,
            majorDefects: lookup.report.majorDefects,
            warnings: lookup.report.warnings,
            rootCauseDiagnoses: lookup.report.rootCauseDiagnoses,
          });
        } else if (sub === "objectives") {
          sendOk({
            reportId,
            objectiveCoverageMatrix: lookup.report.objectiveCoverageMatrix,
          });
        } else {
          sendOk({ quality_report: lookup.report });
        }
        return true;
      }
    }

    // ── 3j. M7.10 Universal Autonomous Production Intelligence Engine (/api/v1/production-intelligence/*) ─
    if (path === "/api/v1/production-intelligence/capabilities" && method === "GET") {
      const { probeProductionCapabilities } = await import("../m710/index.js");
      const caps = await probeProductionCapabilities();
      sendOk({ capabilities: caps });
      return true;
    }

    if (path === "/api/v1/production-intelligence/plan" && method === "POST") {
      const body = (req.body || {}) as Record<string, unknown>;
      if (typeof body.topic !== "string" || !body.topic.trim()) {
        sendErr("VALIDATION_ERROR", "Missing required non-empty 'topic' string");
        return true;
      }
      const { getSharedM710Engine } = await import("../m710/index.js");
      const m710 = getSharedM710Engine({ db });
      const idempKey = extractHeader(req.headers, "idempotency-key") || undefined;
      try {
        const plan = await m710.createProductionPlan(
          {
            ...(body as any),
            topic: body.topic.trim(),
            ownerId: user.id,
          },
          { idempotencyKey: idempKey }
        );
        sendOk({ production_plan: plan }, { status: 201 });
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        if (msg.startsWith("SECURITY_REJECTED")) {
          sendErr("VALIDATION_ERROR", msg);
        } else {
          sendErr("INTERNAL_ERROR", msg);
        }
      }
      return true;
    }

    if (path === "/api/v1/production-intelligence/execute" && method === "POST") {
      if (!requireMutatorRole(user, "execute_production_intelligence", sendErr)) return true;
      const body = (req.body || {}) as Record<string, unknown>;
      const { getSharedM710Engine } = await import("../m710/index.js");
      const m710 = getSharedM710Engine({ db });
      let plan = null;
      if (typeof body.planId === "string" && body.planId.trim()) {
        const scope = await loadOwnershipScope();
        const found = m710.getPlanById(body.planId.trim(), { isAdmin: scope.isAdmin, userId: user.id });
        if (!found.found) {
          sendErr("RESOURCE_NOT_FOUND", `Production intelligence plan "${body.planId}" not found`);
          return true;
        }
        if (!found.allowed || !found.plan) {
          sendErr("PERMISSION_DENIED", `Access denied to production intelligence plan "${body.planId}"`);
          return true;
        }
        plan = found.plan;
      } else if (typeof body.topic === "string" && body.topic.trim()) {
        plan = await m710.createProductionPlan({
          ...(body as any),
          topic: body.topic.trim(),
          ownerId: user.id,
        });
      } else {
        sendErr("VALIDATION_ERROR", "Provide either 'planId' or non-empty 'topic'");
        return true;
      }
      const run = await m710.executeProductionRun(plan, {
        renderRealMp4: body.renderRealMp4 === true,
      });
      sendOk({ production_run: run }, { status: 200 });
      return true;
    }

    if (path === "/api/v1/production-intelligence/runs" && method === "GET") {
      const { getSharedM710Engine } = await import("../m710/index.js");
      const m710 = getSharedM710Engine({ db });
      const scope = await loadOwnershipScope();
      const { limit, offset } = parseBoundedPagination(query, { limit: 25, maxLimit: 100 });
      const all = m710.listRuns({ isAdmin: scope.isAdmin, userId: user.id }, 100);
      const paged = paginateSlice(all, limit, offset);
      sendOk({ runs: paged.items }, { pagination: paged.pagination });
      return true;
    }

    if (path === "/api/v1/production-intelligence/memory" && method === "GET") {
      const { getSharedM710Engine } = await import("../m710/index.js");
      const m710 = getSharedM710Engine({ db });
      const items = m710.listMemoryObservations(50);
      sendOk({ memory_observations: items });
      return true;
    }

    const v1ProdPlanMatch = path.match(/^\/api\/v1\/production-intelligence\/plans\/([^/]+)$/);
    if (v1ProdPlanMatch && method === "GET") {
      const planId = decodeURIComponent(v1ProdPlanMatch[1]!);
      const { getSharedM710Engine } = await import("../m710/index.js");
      const m710 = getSharedM710Engine({ db });
      const scope = await loadOwnershipScope();
      const lookup = m710.getPlanById(planId, { isAdmin: scope.isAdmin, userId: user.id });
      if (!lookup.found) {
        sendErr("RESOURCE_NOT_FOUND", `Production intelligence plan "${planId}" not found`);
        return true;
      }
      if (!lookup.allowed || !lookup.plan) {
        sendErr("PERMISSION_DENIED", `Access denied to production intelligence plan "${planId}"`);
        return true;
      }
      sendOk({ production_plan: lookup.plan });
      return true;
    }

    const v1ProdRunMatch = path.match(/^\/api\/v1\/production-intelligence\/runs\/([^/]+)(?:\/(recover))?$/);
    if (v1ProdRunMatch) {
      const runId = decodeURIComponent(v1ProdRunMatch[1]!);
      const sub = v1ProdRunMatch[2];
      const { getSharedM710Engine } = await import("../m710/index.js");
      const m710 = getSharedM710Engine({ db });
      const scope = await loadOwnershipScope();
      const lookup = m710.getRunById(runId, { isAdmin: scope.isAdmin, userId: user.id });
      if (!lookup.found) {
        sendErr("RESOURCE_NOT_FOUND", `Production intelligence run "${runId}" not found`);
        return true;
      }
      if (!lookup.allowed || !lookup.run) {
        sendErr("PERMISSION_DENIED", `Access denied to production intelligence run "${runId}"`);
        return true;
      }
      if (sub === "recover" && method === "POST") {
        if (!requireMutatorRole(user, "recover_production_run", sendErr)) return true;
        const recovered = await m710.recoverRun(runId);
        sendOk({ production_run: recovered });
        return true;
      }
      if (!sub && method === "GET") {
        sendOk({ production_run: lookup.run });
        return true;
      }
    }

    // ── 4. Unified Jobs API (Phase D) ────────────────────────────────────
    if (path === "/api/v1/jobs" && method === "POST") {
      if (!requireMutatorRole(user, "create_job", sendErr)) return true;
      const { getSharedM671Service } = await import("../m671/index.js");
      const svc = getSharedM671Service({ db });
      const rawBody = { ...((req.body || {}) as Record<string, unknown>) };
      const idempHeader = extractHeader(req.headers, "idempotency-key");
      if (idempHeader && !rawBody.request_id) {
        rawBody.request_id = idempHeader;
      }

      // M6.10 Phase H: Enforce resource/abuse limits on Create submissions
      const existingJobs = svc.listJobsAuthorized(user, 500);
      const activeCount = existingJobs.filter((j) =>
        ["RUNNING", "RESEARCHING", "SCRIPTING", "VISUALIZING", "RENDERING", "VERIFYING"].includes(
          String(j.status).toUpperCase()
        )
      ).length;
      const queuedCount = existingJobs.filter((j) =>
        ["QUEUED", "PENDING", "CREATED"].includes(String(j.status).toUpperCase())
      ).length;
      const abuseCheck = validateCreateRequestAbuseLimits(rawBody, activeCount, queuedCount);
      if (!abuseCheck.allowed) {
        sendErr(abuseCheck.code ?? "VALIDATION_ERROR", abuseCheck.reason ?? "Request exceeds M6.10 limits");
        return true;
      }

      // M6.10 Phase G: Neutralize prompt-injection directives in untrusted topic/reference fields
      if (typeof rawBody.topic === "string") {
        const sanitizedTopic = sanitizeUntrustedResearchContent(rawBody.topic);
        if (sanitizedTopic.injectionDetected) {
          sendErr(
            "VALIDATION_ERROR",
            "Rejected input containing prompt-injection or privileged override directives",
            { matchedRuleIds: sanitizedTopic.matchedRuleIds }
          );
          return true;
        }
      }

      const out = await svc.submitCreateJob({
        rawInput: rawBody,
        user,
        awaitCompletion: rawBody.awaitCompletion === true,
      });

      if (!out.ok && !out.job) {
        const errCode = mapHttpStatusToErrorCode(
          out.httpStatus,
          out.errors?.[0]?.message ?? ""
        );
        sendErr(
          errCode,
          out.errors?.[0]?.message ?? "Create job request failed",
          { errors: out.errors ?? [] },
          out.httpStatus
        );
        return true;
      }

      const job = out.job!;
      const outcome = mapCreateJobStatusToOutcome(job.status);

      bus.publish({
        type: "JOB_CREATED",
        owner_id: job.owner_id,
        job_id: job.create_job_id,
        workflow_id: job.workflow_execution_id ?? null,
        correlation_id: correlationId,
        payload: {
          topic: job.request.topic,
          domain: job.detected_domain ?? job.request.domain,
          status: job.status,
          outcome,
          deduplicated: out.deduplicated,
        },
      });

      if (job.status === "COMPLETED") {
        bus.publish({
          type: "QC_COMPLETED",
          owner_id: job.owner_id,
          job_id: job.create_job_id,
          workflow_id: job.workflow_execution_id ?? null,
          correlation_id: correlationId,
          payload: {
            technical_qc: job.technical_qc.status,
            scientific_qc: job.scientific_qc.status,
            integrity_verified: job.video.integrity_verified,
          },
        });
        bus.publish({
          type: "JOB_COMPLETED",
          owner_id: job.owner_id,
          job_id: job.create_job_id,
          workflow_id: job.workflow_execution_id ?? null,
          correlation_id: correlationId,
          payload: {
            progress_pct: job.progress_pct,
            final_mp4_verified: job.video.integrity_verified,
            technical_qc: job.technical_qc.status,
            scientific_qc: job.scientific_qc.status,
          },
        });
      } else if (job.status === "FAILED" || job.status === "BLOCKED") {
        bus.publish({
          type: "JOB_FAILED",
          owner_id: job.owner_id,
          job_id: job.create_job_id,
          workflow_id: job.workflow_execution_id ?? null,
          correlation_id: correlationId,
          payload: {
            status: job.status,
            error_category: job.error?.category ?? null,
            error_message: job.error?.message ?? null,
          },
        });
      }

      sendOk(
        {
          jobId: job.create_job_id,
          deduplicated: out.deduplicated,
          outcome,
          job,
          errors: out.errors ?? [],
        },
        { status: out.deduplicated ? 200 : out.httpStatus || 201 }
      );
      return true;
    }

    if (path === "/api/v1/jobs" && method === "GET") {
      const { getSharedM671Service } = await import("../m671/index.js");
      const svc = getSharedM671Service({ db });
      const { limit, offset } = parseBoundedPagination(query, { limit: 25, maxLimit: 100 });
      const statusFilter = String(query.status ?? "").trim().toUpperCase();
      const domainFilter = String(query.domain ?? "").trim().toLowerCase();
      const search = String(query.q ?? query.search ?? "").trim().toLowerCase();
      const activeOnly = query.active === "1" || query.active === "true";

      let jobs = svc.listJobsAuthorized(user, 500);
      if (statusFilter) {
        jobs = jobs.filter((j) => String(j.status).toUpperCase() === statusFilter);
      }
      if (activeOnly) {
        jobs = jobs.filter(
          (j) => !["COMPLETED", "FAILED", "CANCELLED", "BLOCKED"].includes(String(j.status).toUpperCase())
        );
      }
      if (domainFilter) {
        jobs = jobs.filter(
          (j) =>
            String(j.detected_domain || "").toLowerCase() === domainFilter ||
            String(j.request.domain || "").toLowerCase() === domainFilter
        );
      }
      if (search) {
        jobs = jobs.filter(
          (j) =>
            j.create_job_id.toLowerCase().includes(search) ||
            j.request.topic.toLowerCase().includes(search) ||
            (j.detected_domain || "").toLowerCase().includes(search) ||
            (j.template_id || "").toLowerCase().includes(search)
        );
      }

      const paged = paginateSlice(
        jobs.map((j) => ({
          ...j,
          outcome: mapCreateJobStatusToOutcome(j.status),
        })),
        limit,
        offset
      );
      sendOk({ jobs: paged.items }, { pagination: paged.pagination });
      return true;
    }

    // Unified Job sub-routes: /api/v1/jobs/:id[/events|production|pause|resume|cancel|retry|video|download]
    const v1JobMatch = path.match(
      /^\/api\/v1\/jobs\/([^/]+)(?:\/(events|production|pause|resume|cancel|retry|video|download))?$/
    );
    if (v1JobMatch) {
      let jobId = "";
      try {
        jobId = decodeURIComponent(v1JobMatch[1]!);
      } catch {
        sendErr("VALIDATION_ERROR", "Invalid URL-encoded job ID");
        return true;
      }
      const { isValidSafeId } = await import("../m6/index.js");
      if (!isValidSafeId(jobId)) {
        sendErr("VALIDATION_ERROR", "Invalid job ID format");
        return true;
      }
      const sub = v1JobMatch[2];
      const { getSharedM671Service } = await import("../m671/index.js");
      const svc = getSharedM671Service({ db });

      if (!sub && method === "GET") {
        const found = svc.getJobAuthorized(jobId, user);
        if (!found.ok) {
          sendErr(mapHttpStatusToErrorCode(found.status, found.error), found.error, { jobId }, found.status);
          return true;
        }
        const job = found.job;
        const [
          { getSharedM62WorkflowRuntime, sanitizeExecutionForApi },
          { getSharedM64Registry },
          { getSharedM65Engine },
          { getSharedM68Service },
        ] = await Promise.all([
          import("../m62/index.js"),
          import("../m64/index.js"),
          import("../m65/index.js"),
          import("../m68/index.js"),
        ]);

        const rt = getSharedM62WorkflowRuntime();
        const m64 = getSharedM64Registry({ db });
        const m65 = getSharedM65Engine({ db });
        const m68 = getSharedM68Service();

        const wfExec = job.workflow_execution_id
          ? rt.engine.store.getExecution(job.workflow_execution_id)
          : null;
        const wfDef = wfExec
          ? rt.engine.getDefinition(wfExec.workflow_id, wfExec.workflow_version) ?? null
          : null;
        const wfCheckpoints = job.workflow_execution_id
          ? rt.engine.store.listCheckpoints(job.workflow_execution_id)
          : [];
        const wfEvents = job.workflow_execution_id
          ? rt.engine.store.listEvents(job.workflow_execution_id)
          : [];

        const rawArtifacts = [
          ...m64.listArtifacts({ job_id: job.create_job_id, limit: 100 }).artifacts,
          ...(job.m6_job_id && job.m6_job_id !== job.create_job_id
            ? m64.listArtifacts({ job_id: job.m6_job_id, limit: 100 }).artifacts
            : []),
        ];
        const dedupArtifacts = Array.from(new Map(rawArtifacts.map((a) => [a.id, a])).values())
          .filter((a) => m64.authorizeAccess(user, a).allowed)
          .map((a) => ({
            ...m64.sanitizeArtifactForApi(a),
            verification: deriveVerificationMatrix(a),
          }));

        let traceability: { report: unknown; snapshot: unknown } | null = null;
        const traceJobKey = job.m6_job_id || job.create_job_id;
        try {
          traceability = {
            report: m65.evaluateJobTraceability(traceJobKey),
            snapshot: m65.reconstructVideoKnowledgeState(traceJobKey),
          };
        } catch {
          traceability = null;
        }

        const obs = m68.getJobObservability(job.create_job_id, job.m6_job_id);
        const fileCheck = svc.getAuthorizedVideoFile(job.create_job_id, user);
        const finalArtifact = dedupArtifacts.find((a) => a.type === "FINAL_VIDEO");
        const sciStatus = job.scientific_qc.status;
        const sciMatrix: M69VerificationMatrix["scientifically_validated"] =
          sciStatus === "SCIENTIFICALLY_VERIFIED"
            ? "VERIFIED"
            : sciStatus === "PARTIALLY_VERIFIED"
              ? "PARTIAL"
              : sciStatus === "DISPUTED"
                ? "BLOCKED"
                : "NOT_VERIFIED";

        const videoResult = {
          available: fileCheck.ok && job.video.exists && job.video.integrity_verified,
          streamUrl: fileCheck.ok ? `/api/v1/jobs/${encodeURIComponent(job.create_job_id)}/video` : null,
          downloadUrl: fileCheck.ok ? `/api/v1/jobs/${encodeURIComponent(job.create_job_id)}/download` : null,
          filename: fileCheck.ok ? fileCheck.filename : null,
          sha256: job.video.sha256 ?? (fileCheck.ok ? fileCheck.sha256 : null),
          sizeBytes: job.video.size_bytes ?? (fileCheck.ok ? fileCheck.sizeBytes : null),
          metadata: {
            width: job.video.width,
            height: job.video.height,
            resolution:
              job.video.width && job.video.height
                ? `${job.video.width}x${job.video.height}`
                : null,
            fps: job.video.fps,
            durationSec: job.video.duration_sec,
            videoCodec: job.video.video_codec,
            audioCodec: job.video.audio_codec,
            audioSampleRate: job.video.audio_sample_rate,
            probedBy: job.video.probed_by,
            videoBitrateBps: obs.production_metrics?.rendering.video_bitrate_bps ?? null,
            audioBitrateBps: obs.production_metrics?.rendering.audio_bitrate_bps ?? null,
            subtitlesEnabled: job.request.subtitle_preferences.enabled,
            subtitleFormat: job.request.subtitle_preferences.format,
            subtitleCueCount: job.subtitles.length,
          },
          verification: {
            registered: Boolean(finalArtifact || job.artifacts.some((a) => a.type === "FINAL_VIDEO")),
            integrity_verified: Boolean(job.video.integrity_verified),
            scientifically_validated: sciMatrix,
            human_approved: finalArtifact?.verification.human_approved ?? "NOT_REVIEWED",
          } satisfies M69VerificationMatrix,
          technicalQc: job.technical_qc,
          scientificQc: job.scientific_qc,
        };

        sendOk({
          job,
          outcome: mapCreateJobStatusToOutcome(job.status),
          workflow: wfExec
            ? {
                execution: sanitizeExecutionForApi(wfExec),
                definition: wfDef,
                checkpoints: wfCheckpoints,
                events: wfEvents,
              }
            : null,
          artifacts: dedupArtifacts,
          traceability,
          observability: obs,
          videoResult,
        });
        return true;
      }

      if (sub === "events" && method === "GET") {
        const found = svc.getJobAuthorized(jobId, user);
        if (!found.ok) {
          sendErr(mapHttpStatusToErrorCode(found.status, found.error), found.error, { jobId }, found.status);
          return true;
        }
        const { limit, offset } = parseBoundedPagination(query, { limit: 50, maxLimit: 100 });
        const { getSharedM62WorkflowRuntime } = await import("../m62/index.js");
        const rt = getSharedM62WorkflowRuntime();
        const wfEvents = found.job.workflow_execution_id
          ? rt.engine.store.listEvents(found.job.workflow_execution_id)
          : [];
        const auditEvents = found.job.audit_events.map((ev) => ({
          source: "job_audit",
          ...ev,
        }));
        const allEvents = [
          ...auditEvents,
          ...wfEvents.map((e) => ({ source: "workflow_engine", ...e })),
        ];
        const paged = paginateSlice(allEvents, limit, offset);
        sendOk({ jobId, events: paged.items }, { pagination: paged.pagination });
        return true;
      }

      if (sub === "production" && method === "GET") {
        const found = svc.getJobAuthorized(jobId, user);
        if (!found.ok) {
          sendErr(mapHttpStatusToErrorCode(found.status, found.error), found.error, { jobId }, found.status);
          return true;
        }
        const job = found.job;
        sendOk({
          jobId: job.create_job_id,
          status: job.status,
          outcome: mapCreateJobStatusToOutcome(job.status),
          current_stage: job.current_stage,
          progress_pct: job.progress_pct,
          template: {
            template_id: job.template_id,
            template_version: job.template_version,
            template_name: job.template_name,
          },
          stages: job.stages,
          script_segments: job.script_segments,
          storyboard_scenes: job.storyboard_scenes,
          subtitles: job.subtitles,
          technical_qc: job.technical_qc,
          scientific_qc: job.scientific_qc,
          video: job.video,
          error: job.error,
          warnings: job.warnings,
        });
        return true;
      }

      if (
        (sub === "pause" || sub === "resume" || sub === "cancel" || sub === "retry") &&
        method === "POST"
      ) {
        if (!requireMutatorRole(user, `job_${sub}`, sendErr)) return true;
        const currentCheck = svc.getJobAuthorized(jobId, user);
        if (!currentCheck.ok) {
          sendErr(
            mapHttpStatusToErrorCode(currentCheck.status, currentCheck.error),
            currentCheck.error,
            { jobId, action: sub },
            currentCheck.status
          );
          return true;
        }
        const curStatus = String(currentCheck.job.status || "").toUpperCase();
        if (sub === "cancel" && ["COMPLETED", "FAILED", "CANCELLED", "PARTIAL", "BLOCKED"].includes(curStatus)) {
          sendErr(
            "JOB_NOT_CANCELLABLE",
            `Job ${jobId} is already in terminal state ${curStatus} and cannot be cancelled`,
            { jobId, currentStatus: curStatus },
            409
          );
          return true;
        }
        if (sub === "pause" && ["COMPLETED", "FAILED", "CANCELLED", "PARTIAL", "BLOCKED", "PAUSED"].includes(curStatus)) {
          sendErr(
            "RESOURCE_CONFLICT",
            `Job ${jobId} in state ${curStatus} cannot be paused`,
            { jobId, currentStatus: curStatus },
            409
          );
          return true;
        }
        if (sub === "resume" && curStatus !== "PAUSED") {
          sendErr(
            "RESOURCE_CONFLICT",
            `Job ${jobId} in state ${curStatus} is not paused and cannot be resumed`,
            { jobId, currentStatus: curStatus },
            409
          );
          return true;
        }
        const body = (req.body || {}) as Record<string, unknown>;
        const action =
          sub === "retry" && typeof body.stageId === "string" && body.stageId
            ? "retry_stage"
            : sub;
        const result = await svc.performAction({
          createJobId: jobId,
          action,
          stageId: typeof body.stageId === "string" ? body.stageId : undefined,
          user,
          awaitCompletion: body.awaitCompletion === true,
        });
        if (!result.ok) {
          const code: M69ErrorCode =
            sub === "cancel" && (result.status === 409 || result.status === 400)
              ? "JOB_NOT_CANCELLABLE"
              : mapHttpStatusToErrorCode(result.status, result.error);
          sendErr(code, result.error, { jobId, action: sub }, result.status);
          return true;
        }
        const evType: M69RealtimeEventType =
          sub === "pause"
            ? "JOB_PAUSED"
            : sub === "resume"
              ? "JOB_RESUMED"
              : sub === "cancel"
                ? "JOB_CANCELLED"
                : "JOB_STAGE_CHANGED";
        bus.publish({
          type: evType,
          owner_id: result.job.owner_id,
          job_id: result.job.create_job_id,
          workflow_id: result.job.workflow_execution_id ?? null,
          correlation_id: correlationId,
          payload: {
            action: sub,
            status: result.job.status,
            actor: user.id,
          },
        });
        sendOk({
          jobId: result.job.create_job_id,
          action: sub,
          outcome: mapCreateJobStatusToOutcome(result.job.status),
          job: result.job,
        });
        return true;
      }

      if ((sub === "video" || sub === "download") && method === "GET") {
        const fileInfo = svc.getAuthorizedVideoFile(jobId, user);
        if (!fileInfo.ok) {
          sendErr(
            mapHttpStatusToErrorCode(fileInfo.status, fileInfo.error),
            fileInfo.error,
            { jobId },
            fileInfo.status
          );
          return true;
        }
        if (sub === "download") {
          res.setHeader?.(
            "Content-Disposition",
            `attachment; filename="${fileInfo.filename.replace(/[^a-zA-Z0-9._-]/g, "_")}"`
          );
        }
        if (typeof res.sendFile === "function") {
          res.sendFile(fileInfo.filePath, "video/mp4");
        } else {
          sendOk({
            filename: fileInfo.filename,
            sha256: fileInfo.sha256,
            sizeBytes: fileInfo.sizeBytes,
            streamReady: true,
          });
        }
        return true;
      }
    }

    // ── 5. Multi-Job Batch API (Phase D / M6.6) ──────────────────────────
    if (path === "/api/v1/batches" && method === "GET") {
      const { getSharedM66Engine } = await import("../m66/index.js");
      const engine = getSharedM66Engine({ db });
      const ownerFilter = user.role === "admin" ? undefined : user.id;
      const { limit, offset } = parseBoundedPagination(query);
      const all = engine.listBatches(ownerFilter);
      const paged = paginateSlice(all, limit, offset);
      sendOk({ batches: paged.items }, { pagination: paged.pagination });
      return true;
    }

    if (path === "/api/v1/batches" && method === "POST") {
      if (!requireMutatorRole(user, "create_batch", sendErr)) return true;
      const { getSharedM66Engine } = await import("../m66/index.js");
      const engine = getSharedM66Engine({ db });
      const body = (req.body || {}) as Record<string, unknown>;
      if (!Array.isArray(body.jobs) || body.jobs.length === 0) {
        sendErr("VALIDATION_ERROR", "jobs array with at least one job item is required");
        return true;
      }
      const batchAbuse = validateBatchAbuseLimits(body.jobs);
      if (!batchAbuse.allowed) {
        sendErr(batchAbuse.code ?? "VALIDATION_ERROR", batchAbuse.reason ?? "Batch exceeds limits");
        return true;
      }
      try {
        const batch = engine.submitBatch({
          name: typeof body.name === "string" ? body.name : undefined,
          owner_id: user.id,
          tenant_id: typeof body.tenant_id === "string" ? body.tenant_id : "default",
          jobs: body.jobs as any[],
          scheduling_policy: typeof body.scheduling_policy === "string" ? (body.scheduling_policy as any) : undefined,
          concurrency_limit: typeof body.concurrency_limit === "number" ? body.concurrency_limit : undefined,
          failure_policy: typeof body.failure_policy === "string" ? (body.failure_policy as any) : undefined,
          strict_all_or_nothing: Boolean(body.strict_all_or_nothing ?? false),
        });
        bus.publish({
          type: "JOB_CREATED",
          owner_id: user.id,
          correlation_id: correlationId,
          payload: {
            batch_id: batch.batch_id,
            accepted_count: batch.accepted_count,
            total_requested: batch.total_requested,
          },
        });
        sendOk({ batch }, { status: 201 });
      } catch (e) {
        sendErr("VALIDATION_ERROR", e instanceof Error ? e.message : String(e));
      }
      return true;
    }

    const v1BatchMatch = path.match(/^\/api\/v1\/batches\/([^/]+)(?:\/(cancel))?$/);
    if (v1BatchMatch) {
      const batchId = decodeURIComponent(v1BatchMatch[1]!);
      const sub = v1BatchMatch[2];
      const { isValidSafeId } = await import("../m6/index.js");
      if (!isValidSafeId(batchId)) {
        sendErr("VALIDATION_ERROR", "Invalid batch ID format");
        return true;
      }
      const { getSharedM66Engine } = await import("../m66/index.js");
      const engine = getSharedM66Engine({ db });
      const batch = engine.getBatch(batchId);
      if (!batch) {
        sendErr("RESOURCE_NOT_FOUND", `Batch not found: ${batchId}`);
        return true;
      }
      if (user.role !== "admin" && batch.owner_id !== user.id) {
        sendErr("PERMISSION_DENIED", "Cannot access another owner's batch");
        return true;
      }
      if (!sub && method === "GET") {
        sendOk({ batch, jobs: engine.listJobContexts({ batch_id: batchId }) });
        return true;
      }
      if (sub === "cancel" && method === "POST") {
        if (!requireMutatorRole(user, "cancel_batch", sendErr)) return true;
        const updated = engine.cancelBatch(batchId, user.id);
        bus.publish({
          type: "JOB_CANCELLED",
          owner_id: batch.owner_id,
          correlation_id: correlationId,
          payload: { batch_id: batchId, status: updated.batch_status },
        });
        sendOk({ batch: updated });
        return true;
      }
    }

    // ── 6. Workflow & Scheduler API (Phase E / M6.2 + M6.3 + M6.6 + M6.8) ──
    if (path === "/api/v1/workflows/definitions" && method === "GET") {
      const { listM62WorkflowTemplates, REUSABLE_SUBWORKFLOWS } = await import("../m62/index.js");
      const { limit, offset } = parseBoundedPagination(query);
      const all = listM62WorkflowTemplates();
      const paged = paginateSlice(all, limit, offset);
      sendOk(
        {
          definitions: paged.items,
          subworkflows: REUSABLE_SUBWORKFLOWS.map((s) => ({
            id: s.id,
            name: s.name,
            version: s.version,
            nodeCount: s.nodes.length,
          })),
        },
        { pagination: paged.pagination }
      );
      return true;
    }

    const v1WfDefMatch = path.match(/^\/api\/v1\/workflows\/definitions\/([^/]+)$/);
    if (v1WfDefMatch && method === "GET") {
      const defId = decodeURIComponent(v1WfDefMatch[1]!);
      const { isValidSafeId } = await import("../m6/index.js");
      if (!isValidSafeId(defId)) {
        sendErr("VALIDATION_ERROR", "Invalid workflow definition ID");
        return true;
      }
      const { getSharedM62WorkflowRuntime, getM62WorkflowTemplate } = await import("../m62/index.js");
      const rt = getSharedM62WorkflowRuntime();
      const version = String(query.version || "1.0.0");
      const def = rt.engine.getDefinition(defId, version) ?? getM62WorkflowTemplate(defId)?.definition;
      if (!def) {
        sendErr("RESOURCE_NOT_FOUND", `Workflow definition not found: ${defId}@${version}`);
        return true;
      }
      sendOk({ definition: def, validation: rt.engine.validate(def) });
      return true;
    }

    if (path === "/api/v1/workflows/executions" && method === "GET") {
      const { authorizeM6JobAccess } = await import("../m6/index.js");
      const { getSharedM62WorkflowRuntime, sanitizeExecutionForApi } = await import("../m62/index.js");
      const rt = getSharedM62WorkflowRuntime();
      const { limit, offset } = parseBoundedPagination(query);
      const all = rt.engine.store
        .listExecutions(query.jobId ? { jobId: String(query.jobId) } : undefined)
        .filter((ex) => authorizeM6JobAccess(user, ex.owner_id).allowed)
        .map((ex) => sanitizeExecutionForApi(ex));
      const paged = paginateSlice(all, limit, offset);
      sendOk({ executions: paged.items }, { pagination: paged.pagination });
      return true;
    }

    const v1WfExecMatch = path.match(/^\/api\/v1\/workflows\/executions\/([^/]+)$/);
    if (v1WfExecMatch && method === "GET") {
      const execId = decodeURIComponent(v1WfExecMatch[1]!);
      const { authorizeM6JobAccess, isValidSafeId } = await import("../m6/index.js");
      if (!isValidSafeId(execId)) {
        sendErr("VALIDATION_ERROR", "Invalid workflow execution ID");
        return true;
      }
      const { getSharedM62WorkflowRuntime, sanitizeExecutionForApi } = await import("../m62/index.js");
      const { getSharedM68Service } = await import("../m68/index.js");
      const rt = getSharedM62WorkflowRuntime();
      const exec = rt.engine.store.getExecution(execId);
      if (!exec) {
        sendErr("RESOURCE_NOT_FOUND", `Workflow execution not found: ${execId}`);
        return true;
      }
      const auth = authorizeM6JobAccess(user, exec.owner_id);
      if (!auth.allowed) {
        sendErr("PERMISSION_DENIED", auth.reason || "Access denied to workflow execution");
        return true;
      }
      const m68 = getSharedM68Service();
      const def = rt.engine.getDefinition(exec.workflow_id, exec.workflow_version) ?? null;
      sendOk({
        execution: sanitizeExecutionForApi(exec),
        definition: def,
        checkpoints: rt.engine.store.listCheckpoints(execId),
        events: rt.engine.store.listEvents(execId),
        trace: m68.telemetry.getTraceForJob(exec.job_id),
      });
      return true;
    }

    if (path === "/api/v1/scheduler" && method === "GET") {
      const [{ getSharedM66Engine }, { getSharedM68Service }] = await Promise.all([
        import("../m66/index.js"),
        import("../m68/index.js"),
      ]);
      const m66 = getSharedM66Engine({ db });
      const m68 = getSharedM68Service();
      const { resources, pressure } = m68.evaluatePressureNow();
      const obsSnap = m66.getObservabilitySnapshot();
      const ownerFilter = user.role === "admin" ? undefined : user.id;
      const jobs = m66.listJobContexts(ownerFilter ? { owner_id: ownerFilter } : undefined);
      const allocations =
        user.role === "admin"
          ? m66.listAllocations()
          : m66.listAllocations().filter((a) => jobs.some((j) => j.job_id === a.job_id));
      const decisions = m66.listSchedulerDecisions(undefined, 50);

      sendOk({
        queue: obsSnap,
        resources,
        pressure,
        admissionControl: {
          admitNewJobs: pressure.admit_new_jobs,
          effectiveMaxConcurrentRenders: pressure.effective_max_concurrent_renders,
          delayGpuOperations: pressure.delay_gpu_operations,
          useCpuFallback: pressure.use_cpu_fallback,
          pauseLowPriorityJobs: pressure.pause_low_priority_jobs,
          pressureLevel: pressure.level,
          activeActions: pressure.active_actions,
          reasons: pressure.reasons,
          cooldownActiveUntil: pressure.cooldown_active_until,
        },
        workers: m68.telemetry.listWorkers(),
        activeAllocations: allocations,
        recentDecisions: decisions,
      });
      return true;
    }

    // ── 7. Artifact API (Phase F / M6.4) ─────────────────────────────────
    if (path === "/api/v1/artifacts" && method === "GET") {
      const { getSharedM64Registry, UNIVERSAL_ARTIFACT_TYPES } = await import("../m64/index.js");
      const reg = getSharedM64Registry({ db });
      const { limit, offset } = parseBoundedPagination(query);
      const typeParam =
        typeof query.type === "string" && UNIVERSAL_ARTIFACT_TYPES.includes(query.type as any)
          ? (query.type as any)
          : undefined;
      const result = reg.listArtifacts({
        job_id: query.jobId || query.job_id || undefined,
        type: typeParam,
        lifecycle_status: (query.lifecycle_status as any) || undefined,
        integrity_status: (query.integrity_status as any) || undefined,
        search: query.q || query.search || undefined,
        limit: 500,
        offset: 0,
      });
      const visible = result.artifacts
        .filter((a) => reg.authorizeAccess(user, a).allowed)
        .map((a) => ({
          ...reg.sanitizeArtifactForApi(a),
          verification: deriveVerificationMatrix(a),
        }));
      const paged = paginateSlice(visible, limit, offset);
      sendOk(
        {
          artifacts: paged.items,
          artifactTypes: UNIVERSAL_ARTIFACT_TYPES,
          storageUsage: reg.getStorageUsage(
            user.role !== "owner" && user.role !== "admin" ? user.id : undefined
          ),
          cacheStats: reg.getCacheStats(),
        },
        { pagination: paged.pagination }
      );
      return true;
    }

    const v1ArtMatch = path.match(
      /^\/api\/v1\/artifacts\/([^/]+)(?:\/(versions|verify|lineage|download))?$/
    );
    if (v1ArtMatch) {
      const artId = decodeURIComponent(v1ArtMatch[1]!);
      const sub = v1ArtMatch[2];
      const { isValidSafeId } = await import("../m6/index.js");
      if (!isValidSafeId(artId)) {
        sendErr("VALIDATION_ERROR", "Invalid artifact ID format");
        return true;
      }
      const { getSharedM64Registry } = await import("../m64/index.js");
      const reg = getSharedM64Registry({ db });
      const art = reg.getArtifact(artId);
      if (!art) {
        sendErr("RESOURCE_NOT_FOUND", `Artifact not found: ${artId}`);
        return true;
      }
      const auth = reg.authorizeAccess(user, art);
      if (!auth.allowed) {
        sendErr("PERMISSION_DENIED", auth.reason || "Access denied to artifact");
        return true;
      }

      if (!sub && method === "GET") {
        const deps = reg.getArtifactDependencies(artId);
        const dependents = reg.getArtifactDependents(artId);
        sendOk({
          artifact: reg.sanitizeArtifactForApi(art),
          verification: deriveVerificationMatrix(art),
          versions: reg.getArtifactVersions({ artifactId: artId }),
          dependencies: deps.direct.map((d) => reg.sanitizeArtifactForApi(d)),
          dependents: dependents.map((d) => reg.sanitizeArtifactForApi(d)),
          staleImpact: reg.analyzeStaleDownstream(artId),
          auditEvents: reg.getAuditEvents(artId, 40),
        });
        return true;
      }

      if (sub === "versions" && method === "GET") {
        sendOk({ artifactId: artId, versions: reg.getArtifactVersions({ artifactId: artId }) });
        return true;
      }

      if (sub === "verify" && method === "POST") {
        if (!requireMutatorRole(user, "verify_artifact", sendErr)) return true;
        const report = reg.verifyArtifact(artId, user.id);
        const updated = reg.getArtifact(artId)!;
        const checksumOk = report.integrity_status === "VERIFIED";
        bus.publish({
          type: "ARTIFACT_VERIFIED",
          owner_id: updated.owner_id,
          job_id: updated.job_id,
          artifact_id: artId,
          correlation_id: correlationId,
          payload: {
            integrity_status: updated.integrity_status,
            sha256_match: checksumOk,
          },
        });
        if (!checksumOk) {
          sendErr("ARTIFACT_INTEGRITY_FAILURE", report.reason || "Artifact SHA256 integrity verification failed", {
            artifactId: artId,
            report,
          });
          return true;
        }
        sendOk({
          report,
          artifact: reg.sanitizeArtifactForApi(updated),
          verification: deriveVerificationMatrix(updated),
        });
        return true;
      }

      if (sub === "lineage" && method === "GET") {
        const deps = reg.getArtifactDependencies(artId);
        const dependents = reg.getArtifactDependents(artId);
        sendOk({
          artifactId: artId,
          dependencies: deps.direct.map((d) => reg.sanitizeArtifactForApi(d)),
          edges: deps.edges,
          dependents: dependents.map((d) => reg.sanitizeArtifactForApi(d)),
          staleImpact: reg.analyzeStaleDownstream(artId),
          graphValidation: reg.validateDependencyGraph(art.job_id),
        });
        return true;
      }

      if (sub === "download" && method === "GET") {
        const dl = reg.getAuthorizedDownloadInfo(artId, user);
        if (!dl.allowed || !dl.filePath) {
          sendErr(mapHttpStatusToErrorCode(dl.statusCode, dl.reason), dl.reason, { artifactId: artId }, dl.statusCode);
          return true;
        }
        res.setHeader?.(
          "Content-Disposition",
          `attachment; filename="${(dl.filename || artId).replace(/[^a-zA-Z0-9._-]/g, "_")}"`
        );
        if (typeof res.sendFile === "function") {
          res.sendFile(dl.filePath, dl.mimeType || "application/octet-stream");
        } else {
          sendOk({
            artifactId: artId,
            filename: dl.filename,
            mimeType: dl.mimeType,
            sizeBytes: art.size_bytes,
            streamReady: true,
          });
        }
        return true;
      }
    }

    // ── 8. Knowledge API (Phase F / M6.5) ────────────────────────────────
    if (path === "/api/v1/knowledge/overview" && method === "GET") {
      const { getSharedM65Engine, detectKnowledgeContradictions, M65_ENTITY_TYPES, M65_RELATION_TYPES } =
        await import("../m65/index.js");
      const engine = getSharedM65Engine({ db });
      const q = String(query.q ?? "").trim();
      const domain = String(query.domain ?? "").trim();
      const entities = engine.listEntities({ domain: domain || undefined, search: q || undefined });
      const relations = engine.listRelations();
      const sources = engine.listSources();
      const evidence = engine.listEvidence();
      const claims = engine.listClaims({ domain: domain || undefined, search: q || undefined });
      const mappings = q ? engine.searchTraceability(q).mappings : engine.listTraceMappings().slice(0, 200);
      const contradictions = detectKnowledgeContradictions({ entities, relations, claims, evidence });
      sendOk({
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
      return true;
    }

    if (path === "/api/v1/knowledge/sources" && method === "GET") {
      const { getSharedM65Engine } = await import("../m65/index.js");
      const engine = getSharedM65Engine({ db });
      const { limit, offset } = parseBoundedPagination(query);
      const paged = paginateSlice(engine.listSources(), limit, offset);
      sendOk({ sources: paged.items }, { pagination: paged.pagination });
      return true;
    }

    if (path === "/api/v1/knowledge/evidence" && method === "GET") {
      const { getSharedM65Engine } = await import("../m65/index.js");
      const engine = getSharedM65Engine({ db });
      const { limit, offset } = parseBoundedPagination(query);
      const paged = paginateSlice(engine.listEvidence(), limit, offset);
      sendOk({ evidence: paged.items }, { pagination: paged.pagination });
      return true;
    }

    if (path === "/api/v1/knowledge/claims" && method === "GET") {
      const { getSharedM65Engine } = await import("../m65/index.js");
      const engine = getSharedM65Engine({ db });
      const { limit, offset } = parseBoundedPagination(query);
      const claims = engine.listClaims({
        domain: query.domain || undefined,
        search: query.q || query.search || undefined,
      });
      const statusFilter = String(query.status ?? "").trim().toUpperCase();
      const filtered = statusFilter
        ? claims.filter((c) => String(c.verification_status).toUpperCase() === statusFilter)
        : claims;
      const paged = paginateSlice(filtered, limit, offset);
      sendOk({ claims: paged.items }, { pagination: paged.pagination });
      return true;
    }

    if (path === "/api/v1/knowledge/contradictions" && method === "GET") {
      const { getSharedM65Engine, detectKnowledgeContradictions } = await import("../m65/index.js");
      const engine = getSharedM65Engine({ db });
      const entities = engine.listEntities();
      const relations = engine.listRelations();
      const claims = engine.listClaims();
      const evidence = engine.listEvidence();
      const contradictions = detectKnowledgeContradictions({ entities, relations, claims, evidence });
      sendOk({ contradictions, count: contradictions.length });
      return true;
    }

    const v1KnowJobMatch = path.match(/^\/api\/v1\/knowledge\/jobs\/([^/]+)$/);
    if (v1KnowJobMatch && method === "GET") {
      const jobId = decodeURIComponent(v1KnowJobMatch[1]!);
      const { isValidSafeId } = await import("../m6/index.js");
      if (!isValidSafeId(jobId)) {
        sendErr("VALIDATION_ERROR", "Invalid job ID format");
        return true;
      }
      const { getSharedM65Engine } = await import("../m65/index.js");
      const engine = getSharedM65Engine({ db });
      const auth = engine.authorizeJobRead(user, jobId);
      if (!auth.allowed) {
        sendErr("PERMISSION_DENIED", auth.reason || "Access denied to job knowledge traceability");
        return true;
      }
      sendOk({
        jobId,
        report: engine.evaluateJobTraceability(jobId),
        snapshot: engine.reconstructVideoKnowledgeState(jobId),
      });
      return true;
    }

    // ── 9. Templates & Production Analytics ──────────────────────────────
    if (path === "/api/v1/templates" && method === "GET") {
      const { getSharedM67Engine } = await import("../m67/index.js");
      const engine = getSharedM67Engine({ db });
      const { limit, offset } = parseBoundedPagination(query);
      const overview = engine.getOverview();
      const search = String(query.q ?? "").trim().toLowerCase();
      const category = String(query.category ?? "").trim().toLowerCase();
      let list = overview.templates;
      if (category) {
        list = list.filter((t) => String(t.category).toLowerCase() === category);
      }
      if (search) {
        list = list.filter(
          (t) =>
            t.template_id.toLowerCase().includes(search) ||
            t.name.toLowerCase().includes(search) ||
            t.supported_domains.some((d) => d.toLowerCase().includes(search))
        );
      }
      const paged = paginateSlice(list, limit, offset);
      sendOk(
        {
          templates: paged.items,
          summary: {
            total: overview.templates.length,
            recentExecutions: overview.recentExecutions?.length ?? 0,
            recommendations: overview.recommendations?.length ?? 0,
          },
        },
        { pagination: paged.pagination }
      );
      return true;
    }

    if (path === "/api/v1/templates/plan" && method === "POST") {
      const { getSharedM67Engine } = await import("../m67/index.js");
      const engine = getSharedM67Engine({ db });
      const body = (req.body || {}) as Record<string, unknown>;
      const topic = String(body.topic ?? "").trim();
      if (!topic) {
        sendErr("VALIDATION_ERROR", "topic is required");
        return true;
      }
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
      sendOk({ selection, plan });
      return true;
    }

    if (path === "/api/v1/analytics" && method === "GET") {
      const [{ getSharedM671Service }, { getSharedM67Engine }, { getSharedM68Service }] =
        await Promise.all([
          import("../m671/index.js"),
          import("../m67/index.js"),
          import("../m68/index.js"),
        ]);
      const m671 = getSharedM671Service({ db });
      const m67 = getSharedM67Engine({ db });
      const m68 = getSharedM68Service();
      const jobs = m671.listJobsAuthorized(user, 500);
      const byDomain: Record<string, { total: number; completed: number; failed: number }> = {};
      const byStatus: Record<string, number> = {};
      for (const j of jobs) {
        const d = j.detected_domain || j.request.domain || "unknown";
        if (!byDomain[d]) byDomain[d] = { total: 0, completed: 0, failed: 0 };
        byDomain[d]!.total += 1;
        const st = String(j.status).toUpperCase();
        byStatus[st] = (byStatus[st] ?? 0) + 1;
        if (st === "COMPLETED") byDomain[d]!.completed += 1;
        if (st === "FAILED" || st === "BLOCKED") byDomain[d]!.failed += 1;
      }
      const m4ProductionMetrics = m68.metrics.listRecentM4ProductionMetrics(50);
      const tplOverview = m67.getOverview();
      sendOk({
        totalJobs: jobs.length,
        byStatus,
        byDomain,
        m4ProductionMetrics,
        templateCount: tplOverview.templates.length,
        recentTemplateExecutions: tplOverview.recentExecutions?.slice(0, 20) ?? [],
      });
      return true;
    }

    // ── 10. Observability API (Phase G / M6.8 + M6.10 Cross-User Isolation) ──
    if (path === "/api/v1/observability/overview" && method === "GET") {
      const { getSharedM68Service } = await import("../m68/index.js");
      const m68 = getSharedM68Service();
      const forceHealthRefresh = query.refresh === "1" || query.refresh === "true";
      const raw = m68.getOperationsOverview({ forceHealthRefresh });
      const scope = await loadOwnershipScope();
      if (scope.isAdmin) {
        sendOk(raw);
      } else {
        sendOk({
          ...raw,
          recent_traces: filterRecordsForUserScope(raw.recent_traces, scope, (t) => [t.job_id]),
          recent_logs: filterRecordsForUserScope(raw.recent_logs, scope, (l) => [l.job_id]),
          incidents: filterRecordsForUserScope(raw.incidents, scope, (inc) => inc.affected_jobs ?? []),
          recovery_history: filterRecordsForUserScope(raw.recovery_history, scope, (r) => [r.job_id]),
        });
      }
      return true;
    }

    if (path === "/api/v1/observability/health" && method === "GET") {
      const { getSharedM68Service } = await import("../m68/index.js");
      const m68 = getSharedM68Service();
      const forceRefresh = query.refresh === "1" || query.refresh === "true";
      sendOk(m68.health.checkAll({ forceRefresh }));
      return true;
    }

    if (path === "/api/v1/observability/metrics" && method === "GET") {
      const { getSharedM68Service } = await import("../m68/index.js");
      const m68 = getSharedM68Service();
      const scope = await loadOwnershipScope();
      const requestedJobId = query.jobId ? String(query.jobId) : undefined;
      const authFilter = authorizeObservabilityJobFilter(scope, requestedJobId);
      if (!authFilter.allowed) {
        sendErr("PERMISSION_DENIED", authFilter.reason);
        return true;
      }
      const { limit, offset } = parseBoundedPagination(query, { limit: 50, maxLimit: 100 });
      const { resources, pressure } = m68.evaluatePressureNow();
      const allHistorical = filterRecordsForUserScope(
        m68.metrics.queryMetrics({
          category: query.category ? (String(query.category) as any) : undefined,
          job_id: requestedJobId,
          since: query.since ? String(query.since) : undefined,
          limit: 250,
        }),
        scope,
        (m) => [m.job_id]
      );
      const paged = paginateSlice(allHistorical, limit, offset);
      const m4Scoped = filterRecordsForUserScope(
        m68.metrics.listRecentM4ProductionMetrics(30),
        scope,
        (m) => [m.job_id]
      );
      sendOk(
        {
          resources,
          pressure,
          historical: paged.items,
          m4_production: m4Scoped,
        },
        { pagination: paged.pagination }
      );
      return true;
    }

    if (path === "/api/v1/observability/traces" && method === "GET") {
      const { getSharedM68Service } = await import("../m68/index.js");
      const m68 = getSharedM68Service();
      const scope = await loadOwnershipScope();
      if (query.traceId) {
        const trace = m68.telemetry.getTrace(String(query.traceId));
        if (!trace) {
          sendErr("RESOURCE_NOT_FOUND", `Trace not found: ${query.traceId}`);
          return true;
        }
        const authTrace = authorizeObservabilityJobFilter(scope, trace.job_id ?? undefined);
        if (!authTrace.allowed || (!scope.isAdmin && trace.job_id && !scope.ownedJobIds.has(trace.job_id))) {
          sendErr("PERMISSION_DENIED", "Access denied to trace owned by another user");
          return true;
        }
        sendOk({ trace });
        return true;
      }
      if (query.jobId) {
        const requestedJobId = String(query.jobId);
        const authFilter = authorizeObservabilityJobFilter(scope, requestedJobId);
        if (!authFilter.allowed) {
          sendErr("PERMISSION_DENIED", authFilter.reason);
          return true;
        }
        const trace = m68.telemetry.getTraceForJob(requestedJobId);
        if (trace && !scope.isAdmin && trace.job_id && !scope.ownedJobIds.has(trace.job_id)) {
          sendErr("PERMISSION_DENIED", "Access denied to trace owned by another user");
          return true;
        }
        sendOk({ trace });
        return true;
      }
      const { limit, offset } = parseBoundedPagination(query, { limit: 25, maxLimit: 100 });
      const all = filterRecordsForUserScope(
        m68.telemetry.listRecentTraces(200),
        scope,
        (t) => [t.job_id]
      );
      const paged = paginateSlice(all, limit, offset);
      sendOk({ traces: paged.items }, { pagination: paged.pagination });
      return true;
    }

    if (path === "/api/v1/observability/logs" && method === "GET") {
      const { getSharedM68Service } = await import("../m68/index.js");
      const m68 = getSharedM68Service();
      const scope = await loadOwnershipScope();
      const requestedJobId = query.jobId ? String(query.jobId) : undefined;
      const authFilter = authorizeObservabilityJobFilter(scope, requestedJobId);
      if (!authFilter.allowed) {
        sendErr("PERMISSION_DENIED", authFilter.reason);
        return true;
      }
      const { limit, offset } = parseBoundedPagination(query, { limit: 50, maxLimit: 100 });
      const rawLogs = m68.telemetry.searchLogs({
        level: query.level ? (String(query.level) as any) : undefined,
        job_id: requestedJobId,
        workflow_id: query.workflowId ? String(query.workflowId) : undefined,
        node_id: query.nodeId ? String(query.nodeId) : undefined,
        worker_id: query.workerId ? String(query.workerId) : undefined,
        artifact_id: query.artifactId ? String(query.artifactId) : undefined,
        trace_id: query.traceId ? String(query.traceId) : undefined,
        component: query.component ? String(query.component) : undefined,
        error_category: query.errorCategory ? String(query.errorCategory) : undefined,
        since: query.since ? String(query.since) : undefined,
        until: query.until ? String(query.until) : undefined,
        query: query.q ? String(query.q) : undefined,
        limit: 300,
      });
      const all = filterRecordsForUserScope(rawLogs, scope, (l) => [l.job_id]);
      const paged = paginateSlice(all, limit, offset);
      sendOk({ logs: paged.items }, { pagination: paged.pagination });
      return true;
    }

    if (path === "/api/v1/observability/workers" && method === "GET") {
      const [{ getSharedM68Service }, { getSharedM66Engine }] = await Promise.all([
        import("../m68/index.js"),
        import("../m66/index.js"),
      ]);
      const m68 = getSharedM68Service();
      const m66 = getSharedM66Engine({ db });
      const scope = await loadOwnershipScope();
      const healthSnap = m68.health.checkAll();
      const allHealth = [...healthSnap.m6, ...healthSnap.m4, ...healthSnap.infrastructure];
      const scopedAllocs = filterRecordsForUserScope(
        m66.listAllocations(),
        scope,
        (a) => [a.job_id]
      );
      sendOk({
        workers: m68.telemetry.listWorkers(),
        workerHealthComponents: allHealth.filter((c) => c.component_id.includes("worker")),
        activeAllocations: scopedAllocs,
        queueMetrics: m66.getObservabilitySnapshot(),
        measuredAt: healthSnap.checked_at,
      });
      return true;
    }

    if (path === "/api/v1/observability/incidents" && method === "GET") {
      const { getSharedM68Service } = await import("../m68/index.js");
      const m68 = getSharedM68Service();
      const scope = await loadOwnershipScope();
      const requestedJobId = query.jobId ? String(query.jobId) : undefined;
      const authFilter = authorizeObservabilityJobFilter(scope, requestedJobId);
      if (!authFilter.allowed) {
        sendErr("PERMISSION_DENIED", authFilter.reason);
        return true;
      }
      const { limit, offset } = parseBoundedPagination(query, { limit: 25, maxLimit: 100 });
      const all = filterRecordsForUserScope(
        m68.incidentRca.listIncidents({
          severity: query.severity ? (String(query.severity) as any) : undefined,
          status: query.status ? (String(query.status) as any) : undefined,
          category: query.category ? (String(query.category) as any) : undefined,
          job_id: requestedJobId,
          limit: 200,
        }),
        scope,
        (inc) => inc.affected_jobs ?? []
      );
      const paged = paginateSlice(all, limit, offset);
      sendOk(
        {
          incidents: paged.items,
          diagnoses: filterRecordsForUserScope(
            m68.incidentRca.listDiagnoses(50),
            scope,
            (d) => d.affected_jobs ?? []
          ),
        },
        { pagination: paged.pagination }
      );
      return true;
    }

    const v1IncTransMatch = path.match(/^\/api\/v1\/observability\/incidents\/([^/]+)\/transition$/);
    if (v1IncTransMatch && method === "POST") {
      if (user.role !== "admin") {
        sendErr("PERMISSION_DENIED", "Admin role required to transition system incidents", {
          role: user.role,
          action: "transition_incident",
        });
        return true;
      }
      const { getSharedM68Service } = await import("../m68/index.js");
      const m68 = getSharedM68Service();
      const incId = decodeURIComponent(v1IncTransMatch[1]!);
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
        bus.publish({
          type: "INCIDENT_UPDATED",
          incident_id: incId,
          job_id: updated.affected_jobs[0] ?? null,
          correlation_id: correlationId,
          payload: {
            status: updated.status,
            severity: updated.severity,
            actor: user.id,
          },
        });
        sendOk({ incident: updated });
      } catch (e) {
        sendErr("VALIDATION_ERROR", e instanceof Error ? e.message : String(e), { incidentId: incId });
      }
      return true;
    }

    if (path === "/api/v1/observability/recovery" && method === "GET") {
      const { getSharedM68Service } = await import("../m68/index.js");
      const m68 = getSharedM68Service();
      const scope = await loadOwnershipScope();
      const requestedJobId = query.jobId ? String(query.jobId) : undefined;
      const authFilter = authorizeObservabilityJobFilter(scope, requestedJobId);
      if (!authFilter.allowed) {
        sendErr("PERMISSION_DENIED", authFilter.reason);
        return true;
      }
      const { limit, offset } = parseBoundedPagination(query, { limit: 25, maxLimit: 100 });
      const all = filterRecordsForUserScope(
        m68.recovery.listRecoveryRuns({
          job_id: requestedJobId,
          limit: 200,
        }),
        scope,
        (r) => [r.job_id]
      );
      const paged = paginateSlice(all, limit, offset);
      sendOk(
        {
          recovery_history: paged.items,
          policy: m68.recovery.policy,
        },
        { pagination: paged.pagination }
      );
      return true;
    }

    // ── 11. Real-Time Events API (Phase H: Polling + SSE) ────────────────
    if (path === "/api/v1/events" && method === "GET") {
      const afterSeq = query.afterSequence ? Number(query.afterSequence) : undefined;
      const afterEventId = query.after || extractHeader(req.headers, "last-event-id") || null;
      const types = query.types
        ? String(query.types)
            .split(",")
            .map((s) => s.trim())
            .filter((s): s is M69RealtimeEventType =>
              (M69_EVENT_TYPES as readonly string[]).includes(s)
            )
        : undefined;
      const limit = query.limit ? Number(query.limit) : 50;
      const out = bus.listEventsSince({
        user,
        afterSequence: afterSeq,
        afterEventId,
        jobId: query.jobId || null,
        types,
        limit,
      });
      sendOk({
        ...out,
        transport: "polling",
        sseEndpoint: "/api/v1/events/stream",
        busStats: bus.getStats(),
      });
      return true;
    }

    if (path === "/api/v1/events/stream" && method === "GET") {
      if (!req.rawReq || !req.rawRes) {
        sendOk({
          transport: "sse_unavailable_in_mock",
          pollingFallback: "/api/v1/events",
          busStats: bus.getStats(),
        });
        return true;
      }
      const lastEventId = extractHeader(req.headers, "last-event-id") || query.after || null;
      const types = query.types
        ? String(query.types)
            .split(",")
            .map((s) => s.trim())
            .filter((s): s is M69RealtimeEventType =>
              (M69_EVENT_TYPES as readonly string[]).includes(s)
            )
        : undefined;
      const opened = bus.openSseStream({
        req: req.rawReq,
        res: req.rawRes,
        user,
        lastEventId,
        jobId: query.jobId || null,
        types,
      });
      if (!opened.ok) {
        sendErr("RESOURCE_UNAVAILABLE", opened.reason, {}, opened.status);
      }
      return true;
    }

    // ── M8.1 Interactive Visualization Engine ──────────────────────────────
    if (path === "/api/v1/visualizations/types" && method === "GET") {
      const { listM81VisualizationTypes } = await import("../m81/index.js");
      sendOk({ types: listM81VisualizationTypes(), total: 15 });
      return true;
    }

    if (path === "/api/v1/visualizations/create" && method === "POST") {
      const { getSharedM81Engine } = await import("../m81/index.js");
      const b = (req.body ?? {}) as Record<string, unknown>;
      const topic = typeof b.topic === "string" ? b.topic : "";
      const exp = getSharedM81Engine().createExperience({
        topic,
        params: (b.params && typeof b.params === "object" ? b.params : undefined) as Record<string, unknown> | undefined,
        semanticContext: (b.semanticContext && typeof b.semanticContext === "object" ? b.semanticContext : undefined) as any,
        bypassCache: Boolean(b.bypassCache),
      });
      if (!exp.validation.passed) {
        sendErr("SCIENTIFIC_VALIDATION_BLOCKED", exp.validation.summary, { experience: exp }, 422);
        return true;
      }
      sendOk(exp);
      return true;
    }

    if (path === "/api/v1/visualizations/interact" && method === "POST") {
      const { getSharedM81Engine } = await import("../m81/index.js");
      const b = (req.body ?? {}) as Record<string, unknown>;
      if (!b.experience || !b.command) {
        sendErr("VALIDATION_ERROR", "Missing required fields: experience and command", {});
        return true;
      }
      const updated = getSharedM81Engine().applyInteraction(b.experience as any, b.command as any);
      sendOk(updated);
      return true;
    }

    if (path === "/api/v1/visualizations/validate" && method === "POST") {
      const { validateM81Visualization } = await import("../m81/index.js");
      const b = (req.body ?? {}) as Record<string, unknown>;
      if (!b.semanticContext || !b.scene) {
        sendErr("VALIDATION_ERROR", "Missing required fields: semanticContext and scene", {});
        return true;
      }
      sendOk(validateM81Visualization(b.semanticContext as any, b.scene as any));
      return true;
    }

    // ── M8.2 Interactive Simulation Engine ─────────────────────────────────
    if (path === "/api/v1/simulations/registry" && method === "GET") {
      const { listM82SimulationDefinitions } = await import("../m82/index.js");
      const definitions = listM82SimulationDefinitions();
      sendOk({ simulations: definitions, total: definitions.length });
      return true;
    }

    if (path === "/api/v1/simulations/sessions" && method === "POST") {
      const { getSharedM82Runtime } = await import("../m82/index.js");
      const b = (req.body ?? {}) as Record<string, unknown>;
      const topic = typeof b.topic === "string" ? b.topic : "";
      const session = getSharedM82Runtime().createSession({
        topic,
        parameters: (b.parameters && typeof b.parameters === "object" ? b.parameters : undefined) as Record<string, number | string | boolean> | undefined,
        seed: typeof b.seed === "number" ? b.seed : undefined,
        maxSteps: typeof b.maxSteps === "number" ? b.maxSteps : undefined,
        speedMs: typeof b.speedMs === "number" ? b.speedMs : undefined,
        semanticContext: (b.semanticContext && typeof b.semanticContext === "object" ? b.semanticContext : undefined) as any,
      });
      if (!session.validation.passed) {
        sendErr("SCIENTIFIC_VALIDATION_BLOCKED", session.validation.summary, { session }, 422);
        return true;
      }
      sendOk(session, { status: 201 });
      return true;
    }

    const simSessionMatch = /^\/api\/v1\/simulations\/sessions\/([a-zA-Z0-9_-]+)$/.exec(path);
    if (simSessionMatch && method === "GET") {
      const { getSharedM82Runtime } = await import("../m82/index.js");
      const found = getSharedM82Runtime().getSession(simSessionMatch[1]!);
      if (!found) {
        sendErr("RESOURCE_NOT_FOUND", `Simulation session ${simSessionMatch[1]} not found`, {});
        return true;
      }
      sendOk(found);
      return true;
    }

    const simControlMatch = /^\/api\/v1\/simulations\/sessions\/([a-zA-Z0-9_-]+)\/control$/.exec(path);
    if (simControlMatch && method === "POST") {
      const { getSharedM82Runtime } = await import("../m82/index.js");
      const b = (req.body ?? {}) as Record<string, unknown>;
      if (!b.action || typeof b.action !== "string") {
        sendErr("VALIDATION_ERROR", "Missing required field: action", {});
        return true;
      }
      try {
        const updated = getSharedM82Runtime().controlSession(simControlMatch[1]!, b as any);
        sendOk(updated);
      } catch (err) {
        sendErr("RESOURCE_NOT_FOUND", err instanceof Error ? err.message : "Session not found", {});
      }
      return true;
    }

    if (path === "/api/v1/simulations/experiments" && method === "GET") {
      const { getSharedM82ExperimentManager } = await import("../m82/index.js");
      const experiments = getSharedM82ExperimentManager().listExperiments(50);
      sendOk({ experiments, total: experiments.length });
      return true;
    }

    if (path === "/api/v1/simulations/experiments" && method === "POST") {
      const { getSharedM82ExperimentManager } = await import("../m82/index.js");
      const b = (req.body ?? {}) as Record<string, unknown>;
      const topic = typeof b.topic === "string" ? b.topic : "";
      if (!topic.trim()) {
        sendErr("VALIDATION_ERROR", "Missing required field: topic", {});
        return true;
      }
      const record = getSharedM82ExperimentManager().createAndRunExperiment({
        name: typeof b.name === "string" ? b.name : undefined,
        topic,
        parameters: (b.parameters && typeof b.parameters === "object" ? b.parameters : undefined) as Record<string, number | string | boolean> | undefined,
        seed: typeof b.seed === "number" ? b.seed : undefined,
        steps: typeof b.steps === "number" ? b.steps : undefined,
      });
      sendOk(record, { status: 201 });
      return true;
    }

    if (path === "/api/v1/simulations/experiments/compare" && method === "POST") {
      const { getSharedM82ExperimentManager } = await import("../m82/index.js");
      const b = (req.body ?? {}) as Record<string, unknown>;
      if (typeof b.leftId !== "string" || typeof b.rightId !== "string") {
        sendErr("VALIDATION_ERROR", "Missing required fields: leftId and rightId", {});
        return true;
      }
      try {
        const comparison = getSharedM82ExperimentManager().compareExperiments(b.leftId, b.rightId);
        sendOk(comparison);
      } catch (err) {
        sendErr("RESOURCE_NOT_FOUND", err instanceof Error ? err.message : "Experiment not found", {});
      }
      return true;
    }

    const expExportMatch = /^\/api\/v1\/simulations\/experiments\/([a-zA-Z0-9_-]+)\/export$/.exec(path);
    if (expExportMatch && method === "GET") {
      const { getSharedM82ExperimentManager } = await import("../m82/index.js");
      const format = req.query?.format === "csv" ? "csv" : "json";
      try {
        const exported = getSharedM82ExperimentManager().exportExperiment(expExportMatch[1]!, format);
        sendOk(exported);
      } catch (err) {
        sendErr("RESOURCE_NOT_FOUND", err instanceof Error ? err.message : "Experiment not found", {});
      }
      return true;
    }

    // ── M8.3 Universal 2D/3D Experience Engine ─────────────────────────────
    if (path === "/api/v1/experiences/objects" && method === "GET") {
      const { listM83SpatialObjectTemplates } = await import("../m83/index.js");
      const objects = listM83SpatialObjectTemplates();
      sendOk({ objects, total: objects.length });
      return true;
    }

    if (path === "/api/v1/experiences/plan-mode" && method === "POST") {
      const { buildCanonicalSemanticContext } = await import("../m81/index.js");
      const { planM83RenderMode } = await import("../m83/index.js");
      const b = (req.body ?? {}) as Record<string, unknown>;
      const topic = typeof b.topic === "string" ? b.topic : "";
      const semantic = buildCanonicalSemanticContext(topic);
      const decision = planM83RenderMode(semantic, {
        prefer3D: Boolean(b.prefer3D),
        webglAvailable: b.webglAvailable !== false,
        hasAnatomicalModelData: Boolean(b.hasAnatomicalModelData),
      });
      sendOk({ topic, conceptId: semantic.normalizedConceptId, decision });
      return true;
    }

    if (path === "/api/v1/experiences/create" && method === "POST") {
      const { getSharedM83Engine } = await import("../m83/index.js");
      const b = (req.body ?? {}) as Record<string, unknown>;
      const topic = typeof b.topic === "string" ? b.topic : "";
      const scene = getSharedM83Engine().createExperience({
        topic,
        prefer3D: Boolean(b.prefer3D),
        webglAvailable: b.webglAvailable !== false,
        reducedMotion: Boolean(b.reducedMotion),
        width: typeof b.width === "number" ? b.width : undefined,
        height: typeof b.height === "number" ? b.height : undefined,
        simParameters: (b.simParameters && typeof b.simParameters === "object" ? b.simParameters : undefined) as Record<string, number | string | boolean> | undefined,
        semanticContext: (b.semanticContext && typeof b.semanticContext === "object" ? b.semanticContext : undefined) as any,
      });
      if (!scene.validation.passed) {
        sendErr("SCIENTIFIC_VALIDATION_BLOCKED", scene.validation.summary, { scene }, 422);
        return true;
      }
      sendOk(scene, { status: 201 });
      return true;
    }

    const m83GetMatch = /^\/api\/v1\/experiences\/([a-zA-Z0-9_-]+)$/.exec(path);
    if (m83GetMatch && method === "GET") {
      const { getSharedM83Engine } = await import("../m83/index.js");
      const found = getSharedM83Engine().getExperience(m83GetMatch[1]!);
      if (!found) {
        sendErr("RESOURCE_NOT_FOUND", `Experience ${m83GetMatch[1]} not found`, {});
        return true;
      }
      sendOk(found);
      return true;
    }

    if (m83GetMatch && method === "DELETE") {
      const { getSharedM83Engine } = await import("../m83/index.js");
      const disposed = getSharedM83Engine().disposeExperience(m83GetMatch[1]!);
      sendOk(disposed);
      return true;
    }

    const m83ControlMatch = /^\/api\/v1\/experiences\/([a-zA-Z0-9_-]+)\/control$/.exec(path);
    if (m83ControlMatch && method === "POST") {
      const { getSharedM83Engine } = await import("../m83/index.js");
      const b = (req.body ?? {}) as Record<string, unknown>;
      if (!b.action || typeof b.action !== "string") {
        sendErr("VALIDATION_ERROR", "Missing required field: action", {});
        return true;
      }
      try {
        const updated = getSharedM83Engine().controlExperience(m83ControlMatch[1]!, b as any);
        sendOk(updated);
      } catch (err) {
        sendErr("RESOURCE_NOT_FOUND", err instanceof Error ? err.message : "Experience not found", {});
      }
      return true;
    }

    const m83RenderMatch = /^\/api\/v1\/experiences\/([a-zA-Z0-9_-]+)\/render$/.exec(path);
    if (m83RenderMatch && method === "GET") {
      const { getSharedM83Engine } = await import("../m83/index.js");
      const rawFmt = req.query?.format;
      const fmt = rawFmt === "png" ? "png" : rawFmt === "video_adapter" ? "video_adapter" : "svg";
      try {
        const rendered = getSharedM83Engine().renderArtifact(m83RenderMatch[1]!, fmt);
        sendOk(rendered);
      } catch (err) {
        sendErr("RESOURCE_NOT_FOUND", err instanceof Error ? err.message : "Experience not found", {});
      }
      return true;
    }

    // ── M8.4 Interactive Algorithm & Mathematics Lab ─────────────────────────
    if (path === "/api/v1/lab/algorithms" && method === "GET") {
      const { listM84Algorithms } = await import("../m84/index.js");
      const algorithms = listM84Algorithms();
      sendOk({ algorithms, total: algorithms.length });
      return true;
    }

    if (path === "/api/v1/lab/algorithms/execute" && method === "POST") {
      const { executeM84Algorithm } = await import("../m84/index.js");
      const b = (req.body ?? {}) as Record<string, unknown>;
      if (typeof b.algorithmId !== "string" || !b.algorithmId.trim()) {
        sendErr("VALIDATION_ERROR", "Missing required field: algorithmId", {});
        return true;
      }
      try {
        const result = executeM84Algorithm(
          b.algorithmId.trim(),
          (b.input && typeof b.input === "object" ? b.input : {}) as Record<string, unknown>
        );
        sendOk(result);
      } catch (err) {
        sendErr("VALIDATION_ERROR", err instanceof Error ? err.message : "Algorithm execution error", {});
      }
      return true;
    }

    if (path === "/api/v1/lab/algorithms/compare" && method === "POST") {
      const { compareM84Algorithms } = await import("../m84/index.js");
      const b = (req.body ?? {}) as Record<string, unknown>;
      if (!Array.isArray(b.algorithmIds) || b.algorithmIds.length < 2) {
        sendErr("VALIDATION_ERROR", "Provide at least 2 algorithmIds to compare", {});
        return true;
      }
      try {
        const comparison = compareM84Algorithms({
          algorithmIds: b.algorithmIds.map(String),
          input: (b.input && typeof b.input === "object" ? b.input : {}) as Record<string, unknown>,
        });
        sendOk(comparison);
      } catch (err) {
        sendErr("VALIDATION_ERROR", err instanceof Error ? err.message : "Comparison error", {});
      }
      return true;
    }

    if (path === "/api/v1/lab/algorithms/benchmark" && method === "POST") {
      const { benchmarkM84Algorithms } = await import("../m84/index.js");
      const b = (req.body ?? {}) as Record<string, unknown>;
      try {
        const bench = benchmarkM84Algorithms({
          algorithmIds: Array.isArray(b.algorithmIds) ? b.algorithmIds.map(String) : undefined,
          sizes: Array.isArray(b.sizes) ? b.sizes.map(Number) : undefined,
          seed: typeof b.seed === "number" ? b.seed : undefined,
        });
        sendOk(bench);
      } catch (err) {
        sendErr("VALIDATION_ERROR", err instanceof Error ? err.message : "Benchmark error", {});
      }
      return true;
    }

    if (path === "/api/v1/lab/math/evaluate" && method === "POST") {
      const { evaluateM84MathModule } = await import("../m84/index.js");
      const b = (req.body ?? {}) as Record<string, unknown>;
      if (typeof b.moduleId !== "string" || !b.moduleId.trim()) {
        sendErr("VALIDATION_ERROR", "Missing required field: moduleId", {});
        return true;
      }
      try {
        const result = evaluateM84MathModule(
          b.moduleId.trim(),
          (b.inputs && typeof b.inputs === "object" ? b.inputs : {}) as Record<string, unknown>
        );
        sendOk(result);
      } catch (err) {
        sendErr("VALIDATION_ERROR", err instanceof Error ? err.message : "Math evaluation error", {});
      }
      return true;
    }

    if (path === "/api/v1/lab/expression/evaluate" && method === "POST") {
      const { evaluateSafeExpression, sampleSafeExpressionPlot } = await import("../m84/index.js");
      const b = (req.body ?? {}) as Record<string, unknown>;
      if (typeof b.expression !== "string" || !b.expression.trim()) {
        sendErr("VALIDATION_ERROR", "Missing required field: expression", {});
        return true;
      }
      try {
        const vars = (b.variables && typeof b.variables === "object" ? b.variables : { x: 2 }) as Record<string, number>;
        const evalRes = evaluateSafeExpression(b.expression, vars);
        const plot = b.includePlot === true ? sampleSafeExpressionPlot(b.expression, -6, 6, 49) : undefined;
        sendOk({ ...evalRes, plot });
      } catch (err) {
        sendErr("VALIDATION_ERROR", err instanceof Error ? err.message : "Unsafe or malformed expression", {});
      }
      return true;
    }

    if (path === "/api/v1/lab/crypto/inspect" && method === "POST") {
      const { inspectBitcoinCryptoLab } = await import("../m84/index.js");
      const b = (req.body ?? {}) as Record<string, unknown>;
      try {
        const lab = inspectBitcoinCryptoLab({
          inputText: typeof b.inputText === "string" ? b.inputText : undefined,
          nonce: typeof b.nonce === "number" ? b.nonce : undefined,
          difficultyZeros: typeof b.difficultyZeros === "number" ? b.difficultyZeros : undefined,
          transactions: Array.isArray(b.transactions) ? b.transactions.map(String) : undefined,
          rsaMessage: typeof b.rsaMessage === "number" ? b.rsaMessage : undefined,
        });
        sendOk(lab);
      } catch (err) {
        sendErr("VALIDATION_ERROR", err instanceof Error ? err.message : "Crypto inspection error", {});
      }
      return true;
    }

    if (path === "/api/v1/lab/experiments" && method === "GET") {
      const { defaultM84ExperimentStore } = await import("../m84/index.js");
      const experiments = defaultM84ExperimentStore.list();
      sendOk({ experiments, total: experiments.length });
      return true;
    }

    if (path === "/api/v1/lab/experiments" && method === "POST") {
      const { defaultM84ExperimentStore } = await import("../m84/index.js");
      const b = (req.body ?? {}) as Record<string, unknown>;
      const exp = defaultM84ExperimentStore.create({
        name: typeof b.name === "string" ? b.name : "M8.4 Lab Experiment",
        kind: (b.kind === "comparison" || b.kind === "math" || b.kind === "crypto" || b.kind === "benchmark" ? b.kind : "algorithm"),
        algorithmIds: Array.isArray(b.algorithmIds) ? b.algorithmIds.map(String) : [],
        input: (b.input && typeof b.input === "object" ? b.input : {}) as Record<string, unknown>,
        resultSummary: (b.resultSummary && typeof b.resultSummary === "object" ? b.resultSummary : {}) as Record<string, unknown>,
      });
      sendOk(exp, { status: 201 });
      return true;
    }

    const m84ExportMatch = /^\/api\/v1\/lab\/experiments\/([a-zA-Z0-9_-]+)\/export$/.exec(path);
    if (m84ExportMatch && method === "GET") {
      const { defaultM84ExperimentStore } = await import("../m84/index.js");
      const fmt = req.query?.format === "csv" ? "csv" : "json";
      try {
        const exported = defaultM84ExperimentStore.exportExperiment(m84ExportMatch[1]!, fmt);
        sendOk(exported);
      } catch (err) {
        sendErr("RESOURCE_NOT_FOUND", err instanceof Error ? err.message : "Experiment not found", {});
      }
      return true;
    }

    // ── M8.5 Interactive Science Lab ─────────────────────────────────────────
    if (path === "/api/v1/science/domains" && method === "GET") {
      const { M85_DOMAIN_REGISTRY } = await import("../m85/index.js");
      sendOk({ domains: M85_DOMAIN_REGISTRY, total: M85_DOMAIN_REGISTRY.length });
      return true;
    }

    if (path === "/api/v1/science/models" && method === "GET") {
      const { listM85Models } = await import("../m85/index.js");
      const models = listM85Models();
      sendOk({ models, total: models.length });
      return true;
    }

    if (path === "/api/v1/science/experiments/run" && method === "POST") {
      const { runM85ScienceExperiment } = await import("../m85/index.js");
      const b = (req.body ?? {}) as Record<string, unknown>;
      if (typeof b.modelId !== "string" || !b.modelId.trim()) {
        sendErr("VALIDATION_ERROR", "Missing required field: modelId", {});
        return true;
      }
      try {
        const result = runM85ScienceExperiment(
          b.modelId.trim(),
          (b.parameters && typeof b.parameters === "object" ? b.parameters : {}) as Record<string, unknown>
        );
        sendOk(result);
      } catch (err) {
        sendErr("VALIDATION_ERROR", err instanceof Error ? err.message : "Science experiment execution error", {});
      }
      return true;
    }

    if (path === "/api/v1/science/experiments/from-topic" && method === "POST") {
      const { createM85ScienceExperienceFromTopic } = await import("../m85/index.js");
      const b = (req.body ?? {}) as Record<string, unknown>;
      if (typeof b.topic !== "string" || !b.topic.trim()) {
        sendErr("VALIDATION_ERROR", "Missing required field: topic", {});
        return true;
      }
      try {
        const out = createM85ScienceExperienceFromTopic(
          b.topic.trim(),
          (b.parameters && typeof b.parameters === "object" ? b.parameters : {}) as Record<string, unknown>
        );
        sendOk(out);
      } catch (err) {
        sendErr("VALIDATION_ERROR", err instanceof Error ? err.message : "Topic science experiment failed", {});
      }
      return true;
    }

    if (path === "/api/v1/science/experiments/compare" && method === "POST") {
      const { compareM85Experiments } = await import("../m85/index.js");
      const b = (req.body ?? {}) as Record<string, unknown>;
      if (typeof b.modelId !== "string" || !b.modelId.trim()) {
        sendErr("VALIDATION_ERROR", "Missing required field: modelId", {});
        return true;
      }
      try {
        const cmp = compareM85Experiments({
          modelId: b.modelId.trim(),
          leftParameters: (b.leftParameters && typeof b.leftParameters === "object" ? b.leftParameters : {}) as Record<string, unknown>,
          rightParameters: (b.rightParameters && typeof b.rightParameters === "object" ? b.rightParameters : {}) as Record<string, unknown>,
        });
        sendOk(cmp);
      } catch (err) {
        sendErr("VALIDATION_ERROR", err instanceof Error ? err.message : "Science comparison failed", {});
      }
      return true;
    }

    if (path === "/api/v1/science/units/convert" && method === "POST") {
      const { convertUnit } = await import("../m85/index.js");
      const b = (req.body ?? {}) as Record<string, unknown>;
      try {
        const converted = convertUnit(Number(b.value), String(b.fromUnit ?? ""), String(b.toUnit ?? ""));
        sendOk({ value: Number(b.value), fromUnit: b.fromUnit, toUnit: b.toUnit, converted });
      } catch (err) {
        sendErr("VALIDATION_ERROR", err instanceof Error ? err.message : "Unit conversion failed", {});
      }
      return true;
    }

    if (path === "/api/v1/science/experiments" && method === "GET") {
      const { defaultM85ScienceStore } = await import("../m85/index.js");
      const experiments = defaultM85ScienceStore.list();
      sendOk({ experiments, total: experiments.length });
      return true;
    }

    if (path === "/api/v1/science/experiments" && method === "POST") {
      const { defaultM85ScienceStore, runM85ScienceExperiment } = await import("../m85/index.js");
      const b = (req.body ?? {}) as Record<string, unknown>;
      if (typeof b.modelId !== "string" || !b.modelId.trim()) {
        sendErr("VALIDATION_ERROR", "Missing required field: modelId", {});
        return true;
      }
      try {
        const run = runM85ScienceExperiment(
          b.modelId.trim(),
          (b.parameters && typeof b.parameters === "object" ? b.parameters : {}) as Record<string, unknown>
        );
        const saved = defaultM85ScienceStore.createFromRun(typeof b.name === "string" ? b.name : run.name, run);
        sendOk({ saved, run }, { status: 201 });
      } catch (err) {
        sendErr("VALIDATION_ERROR", err instanceof Error ? err.message : "Failed to save science experiment", {});
      }
      return true;
    }

    const m85ExportMatch = /^\/api\/v1\/science\/experiments\/([a-zA-Z0-9_-]+)\/export$/.exec(path);
    if (m85ExportMatch && method === "GET") {
      const { defaultM85ScienceStore } = await import("../m85/index.js");
      const fmt = req.query?.format === "csv" ? "csv" : "json";
      try {
        const exported = defaultM85ScienceStore.export(m85ExportMatch[1]!, fmt);
        sendOk(exported);
      } catch (err) {
        sendErr("RESOURCE_NOT_FOUND", err instanceof Error ? err.message : "Science experiment not found", {});
      }
      return true;
    }

    // ── M8.6 Real-Time Parameter & Experiment Controller ─────────────────────
    if (path === "/api/v1/controller/models" && method === "GET") {
      const { listM86ControllableModels } = await import("../m86/index.js");
      const models = listM86ControllableModels();
      sendOk({ models, total: models.length });
      return true;
    }

    if (path === "/api/v1/controller/parameters" && method === "GET") {
      const { getM86ModelParameters } = await import("../m86/index.js");
      const modelId = typeof req.query?.modelId === "string" ? req.query.modelId.trim() : "";
      if (!modelId) {
        sendErr("VALIDATION_ERROR", "Missing required query param: modelId", {});
        return true;
      }
      try {
        const parameters = getM86ModelParameters(modelId);
        sendOk({ modelId, parameters, total: parameters.length });
      } catch (err) {
        sendErr("RESOURCE_NOT_FOUND", err instanceof Error ? err.message : "Model not found", {});
      }
      return true;
    }

    if (path === "/api/v1/controller/sessions" && method === "POST") {
      const { getSharedM86Controller } = await import("../m86/index.js");
      const b = (req.body ?? {}) as Record<string, unknown>;
      if (typeof b.modelId !== "string" || !b.modelId.trim()) {
        sendErr("VALIDATION_ERROR", "Missing required field: modelId", {});
        return true;
      }
      try {
        const session = getSharedM86Controller().createSession({
          modelId: b.modelId.trim(),
          initialParameters: (b.initialParameters && typeof b.initialParameters === "object" ? b.initialParameters : undefined) as Record<string, unknown> | undefined,
          updateMode: b.updateMode === "apply_to_run" ? "apply_to_run" : "live",
          seed: typeof b.seed === "number" ? b.seed : undefined,
        });
        sendOk(session, { status: 201 });
      } catch (err) {
        sendErr("VALIDATION_ERROR", err instanceof Error ? err.message : "Failed to create controller session", {});
      }
      return true;
    }

    const m86SessMatch = /^\/api\/v1\/controller\/sessions\/([a-zA-Z0-9_-]+)$/.exec(path);
    if (m86SessMatch && method === "GET") {
      const { getSharedM86Controller } = await import("../m86/index.js");
      const found = getSharedM86Controller().getSession(m86SessMatch[1]!);
      if (!found) {
        sendErr("RESOURCE_NOT_FOUND", `Controller session ${m86SessMatch[1]} not found`, {});
        return true;
      }
      sendOk(found);
      return true;
    }

    if (m86SessMatch && method === "DELETE") {
      const { getSharedM86Controller } = await import("../m86/index.js");
      sendOk({ sessionId: m86SessMatch[1], disposed: getSharedM86Controller().disposeSession(m86SessMatch[1]!) });
      return true;
    }

    const m86ParamMatch = /^\/api\/v1\/controller\/sessions\/([a-zA-Z0-9_-]+)\/parameters$/.exec(path);
    if (m86ParamMatch && method === "POST") {
      const { getSharedM86Controller } = await import("../m86/index.js");
      const b = (req.body ?? {}) as Record<string, unknown>;
      if (!b.parameters || typeof b.parameters !== "object") {
        sendErr("VALIDATION_ERROR", "Missing required field: parameters object", {});
        return true;
      }
      try {
        const updated = getSharedM86Controller().updateParameters(
          m86ParamMatch[1]!,
          b.parameters as Record<string, unknown>,
          {
            forceApplyNow: Boolean(b.forceApplyNow),
            clientRevision: typeof b.clientRevision === "number" ? b.clientRevision : undefined,
          }
        );
        sendOk(updated);
      } catch (err) {
        sendErr("VALIDATION_ERROR", err instanceof Error ? err.message : "Parameter update rejected", {});
      }
      return true;
    }

    const m86CtrlMatch = /^\/api\/v1\/controller\/sessions\/([a-zA-Z0-9_-]+)\/control$/.exec(path);
    if (m86CtrlMatch && method === "POST") {
      const { getSharedM86Controller } = await import("../m86/index.js");
      const b = (req.body ?? {}) as Record<string, unknown>;
      if (typeof b.action !== "string" || !b.action.trim()) {
        sendErr("VALIDATION_ERROR", "Missing required field: action", {});
        return true;
      }
      try {
        const updated = getSharedM86Controller().control(m86CtrlMatch[1]!, b as any);
        sendOk(updated);
      } catch (err) {
        sendErr("VALIDATION_ERROR", err instanceof Error ? err.message : "Control command failed", {});
      }
      return true;
    }

    if (path === "/api/v1/controller/presets" && method === "GET") {
      const { defaultM86PresetStore } = await import("../m86/index.js");
      const modelId = typeof req.query?.modelId === "string" ? req.query.modelId : undefined;
      const presets = defaultM86PresetStore.list(modelId);
      sendOk({ presets, total: presets.length });
      return true;
    }

    if (path === "/api/v1/controller/presets" && method === "POST") {
      const { defaultM86PresetStore } = await import("../m86/index.js");
      const b = (req.body ?? {}) as Record<string, unknown>;
      try {
        const saved = defaultM86PresetStore.savePreset({
          name: String(b.name ?? ""),
          description: typeof b.description === "string" ? b.description : "",
          modelId: String(b.modelId ?? ""),
          modelVersion: typeof b.modelVersion === "string" ? b.modelVersion : undefined,
          parameters: (b.parameters && typeof b.parameters === "object" ? b.parameters : {}) as Record<string, unknown>,
          seed: typeof b.seed === "number" ? b.seed : undefined,
          confirmOverwrite: Boolean(b.confirmOverwrite),
        });
        sendOk(saved, { status: 201 });
      } catch (err) {
        sendErr("VALIDATION_ERROR", err instanceof Error ? err.message : "Preset save failed", {});
      }
      return true;
    }

    if (path === "/api/v1/controller/presets/import" && method === "POST") {
      const { defaultM86PresetStore } = await import("../m86/index.js");
      const b = (req.body ?? {}) as Record<string, unknown>;
      try {
        const imported = defaultM86PresetStore.importPreset(
          typeof b.presetJson === "string" ? b.presetJson : JSON.stringify(b.preset ?? {}),
          Boolean(b.confirmOverwrite)
        );
        sendOk(imported, { status: 201 });
      } catch (err) {
        sendErr("VALIDATION_ERROR", err instanceof Error ? err.message : "Preset import failed", {});
      }
      return true;
    }

    const m86DupMatch = /^\/api\/v1\/controller\/presets\/([a-zA-Z0-9_-]+)\/duplicate$/.exec(path);
    if (m86DupMatch && method === "POST") {
      const { defaultM86PresetStore } = await import("../m86/index.js");
      const b = (req.body ?? {}) as Record<string, unknown>;
      try {
        const dup = defaultM86PresetStore.duplicatePreset(
          m86DupMatch[1]!,
          typeof b.name === "string" ? b.name : undefined
        );
        sendOk(dup, { status: 201 });
      } catch (err) {
        sendErr("RESOURCE_NOT_FOUND", err instanceof Error ? err.message : "Preset not found", {});
      }
      return true;
    }

    if (path === "/api/v1/controller/compare" && method === "POST") {
      const { compareM86Configurations } = await import("../m86/index.js");
      const b = (req.body ?? {}) as Record<string, unknown>;
      try {
        const cmp = compareM86Configurations({
          modelId: String(b.modelId ?? ""),
          modelVersion: typeof b.modelVersion === "string" ? b.modelVersion : undefined,
          configurations: Array.isArray(b.configurations) ? (b.configurations as any[]) : [],
        });
        sendOk(cmp);
      } catch (err) {
        sendErr("VALIDATION_ERROR", err instanceof Error ? err.message : "Multi-run comparison failed", {});
      }
      return true;
    }

    // -------------------------------------------------------------------------
    // M8.7 — Multi-Modal Experience Composer (Unified Semantic + Timeline + Audio/Subtitles + M8.6 Controls)
    // -------------------------------------------------------------------------
    if (path === "/api/v1/composer/templates" && method === "GET") {
      const { getSharedM87Composer } = await import("../m87/index.js");
      const templates = getSharedM87Composer().listTemplates();
      sendOk({ templates, total: templates.length });
      return true;
    }

    if (path === "/api/v1/composer/experiences" && method === "GET") {
      const { getSharedM87Composer } = await import("../m87/index.js");
      const experiences = getSharedM87Composer().listExperiences();
      sendOk({ experiences, total: experiences.length });
      return true;
    }

    if (path === "/api/v1/composer/create" && method === "POST") {
      const { getSharedM87Composer } = await import("../m87/index.js");
      const b = (req.body ?? {}) as Record<string, unknown>;
      try {
        const exp = await getSharedM87Composer().composeFromTopic({
          topic: String(b.topic ?? ""),
          audienceLevel:
            b.audienceLevel === "beginner" || b.audienceLevel === "advanced"
              ? b.audienceLevel
              : "intermediate",
          simulateAudioFailure: Boolean(b.simulateAudioFailure),
          simulateModelFailure: Boolean(b.simulateModelFailure),
        });
        sendOk(exp, { status: 201 });
      } catch (err) {
        sendErr("VALIDATION_ERROR", err instanceof Error ? err.message : "Experience composition failed", {});
      }
      return true;
    }

    const m87ExpMatch = /^\/api\/v1\/composer\/experiences\/([a-zA-Z0-9_-]+)$/.exec(path);
    if (m87ExpMatch && method === "GET") {
      const { getSharedM87Composer } = await import("../m87/index.js");
      const exp = getSharedM87Composer().getExperience(m87ExpMatch[1]!);
      if (!exp) {
        sendErr("RESOURCE_NOT_FOUND", `Composed experience "${m87ExpMatch[1]}" not found`, {});
        return true;
      }
      sendOk(exp);
      return true;
    }

    if (m87ExpMatch && method === "DELETE") {
      const { getSharedM87Composer } = await import("../m87/index.js");
      const removed = getSharedM87Composer().deleteExperience(m87ExpMatch[1]!);
      sendOk({ experienceId: m87ExpMatch[1], disposed: removed });
      return true;
    }

    if (m87ExpMatch && method === "PATCH") {
      const { getSharedM87Composer } = await import("../m87/index.js");
      const b = (req.body ?? {}) as Record<string, unknown>;
      try {
        const updated = getSharedM87Composer().editExperience(m87ExpMatch[1]!, b as any);
        sendOk(updated);
      } catch (err) {
        sendErr("VALIDATION_ERROR", err instanceof Error ? err.message : "Experience edit failed", {});
      }
      return true;
    }

    const m87TimelineMatch = /^\/api\/v1\/composer\/experiences\/([a-zA-Z0-9_-]+)\/timeline$/.exec(path);
    if (m87TimelineMatch && method === "POST") {
      const { getSharedM87Composer } = await import("../m87/index.js");
      const b = (req.body ?? {}) as Record<string, unknown>;
      try {
        const updated = getSharedM87Composer().controlTimeline(m87TimelineMatch[1]!, b as any);
        sendOk(updated);
      } catch (err) {
        sendErr("VALIDATION_ERROR", err instanceof Error ? err.message : "Timeline command failed", {});
      }
      return true;
    }

    const m87InteractMatch = /^\/api\/v1\/composer\/experiences\/([a-zA-Z0-9_-]+)\/interact$/.exec(path);
    if (m87InteractMatch && method === "POST") {
      const { getSharedM87Composer } = await import("../m87/index.js");
      const b = (req.body ?? {}) as Record<string, unknown>;
      try {
        const updated = getSharedM87Composer().interactWithExperience(m87InteractMatch[1]!, b as any);
        sendOk(updated);
      } catch (err) {
        sendErr("VALIDATION_ERROR", err instanceof Error ? err.message : "Experience interaction failed", {});
      }
      return true;
    }

    // -------------------------------------------------------------------------
    // M8.8 — Interactive Experience Quality Engine (15 Validators, Scoring, Hard Gates & Bounded Repair)
    // -------------------------------------------------------------------------
    if (path === "/api/v1/quality/validators" && method === "GET") {
      const { getSharedM88QualityEngine } = await import("../m88/index.js");
      const validators = getSharedM88QualityEngine().listValidators();
      sendOk({ validators, total: validators.length });
      return true;
    }

    if (path === "/api/v1/quality/reports" && method === "GET") {
      const { getSharedM88QualityEngine } = await import("../m88/index.js");
      const expId = typeof req.query?.experienceId === "string" ? req.query.experienceId : undefined;
      const reports = getSharedM88QualityEngine().listReports(expId);
      sendOk({ reports, total: reports.length });
      return true;
    }

    const m88RepMatch = /^\/api\/v1\/quality\/reports\/([a-zA-Z0-9_-]+)$/.exec(path);
    if (m88RepMatch && method === "GET") {
      const { getSharedM88QualityEngine } = await import("../m88/index.js");
      const rep = getSharedM88QualityEngine().getReport(m88RepMatch[1]!);
      if (!rep) {
        sendErr("RESOURCE_NOT_FOUND", `Quality report "${m88RepMatch[1]}" not found`, {});
        return true;
      }
      sendOk(rep);
      return true;
    }

    if (path === "/api/v1/quality/evaluate" && method === "POST") {
      const { getSharedM88QualityEngine } = await import("../m88/index.js");
      const { getSharedM87Composer } = await import("../m87/index.js");
      const b = (req.body ?? {}) as Record<string, unknown>;
      try {
        const exp =
          b.experience && typeof b.experience === "object"
            ? (b.experience as any)
            : typeof b.experienceId === "string"
              ? getSharedM87Composer().getExperience(b.experienceId)
              : undefined;
        if (!exp) {
          sendErr("RESOURCE_NOT_FOUND", "Provide either a valid experienceId or experience object", {});
          return true;
        }
        const report = getSharedM88QualityEngine().evaluateExperience(exp, {
          validationContext: { customWeights: b.customWeights as any },
        });
        sendOk(report);
      } catch (err) {
        sendErr("VALIDATION_ERROR", err instanceof Error ? err.message : "Quality evaluation failed", {});
      }
      return true;
    }

    if (path === "/api/v1/quality/repair" && method === "POST") {
      const { getSharedM88QualityEngine } = await import("../m88/index.js");
      const { getSharedM87Composer } = await import("../m87/index.js");
      const b = (req.body ?? {}) as Record<string, unknown>;
      try {
        const exp =
          b.experience && typeof b.experience === "object"
            ? (b.experience as any)
            : typeof b.experienceId === "string"
              ? getSharedM87Composer().getExperience(b.experienceId)
              : undefined;
        if (!exp) {
          sendErr("RESOURCE_NOT_FOUND", "Provide either a valid experienceId or experience object", {});
          return true;
        }
        const repaired = getSharedM88QualityEngine().validateAndRepair(exp, {
          maxIterations: typeof b.maxIterations === "number" ? b.maxIterations : 3,
          validationContext: { customWeights: b.customWeights as any },
        });
        sendOk(repaired);
      } catch (err) {
        sendErr("VALIDATION_ERROR", err instanceof Error ? err.message : "Quality repair failed", {});
      }
      return true;
    }

    if (path === "/api/v1/quality/create-validated" && method === "POST") {
      const { getSharedM88QualityEngine } = await import("../m88/index.js");
      const b = (req.body ?? {}) as Record<string, unknown>;
      try {
        const result = await getSharedM88QualityEngine().createValidatedExperience({
          topic: String(b.topic ?? ""),
          audienceLevel:
            b.audienceLevel === "beginner" || b.audienceLevel === "advanced"
              ? b.audienceLevel
              : "intermediate",
          autoRepair: b.autoRepair !== false,
          customWeights: b.customWeights as any,
        });
        sendOk(result, { status: result.blockedByReleaseGate ? 422 : 201 });
      } catch (err) {
        sendErr("VALIDATION_ERROR", err instanceof Error ? err.message : "Validated experience creation failed", {});
      }
      return true;
    }

    // -------------------------------------------------------------------------
    // M8.9 — Universal Experience Exporter (Web, Offline, MP4, PPTX, HTML/PDF, Packages)
    // -------------------------------------------------------------------------
    if (path === "/api/v1/exports/formats" && method === "GET") {
      const { getSharedM89ExportManager } = await import("../m89/index.js");
      const formats = getSharedM89ExportManager().listFormats();
      sendOk({ formats, total: formats.length });
      return true;
    }

    if (path === "/api/v1/exports/profiles" && method === "GET") {
      const { getSharedM89ExportManager } = await import("../m89/index.js");
      const profiles = getSharedM89ExportManager().profiles.list(user.id);
      sendOk({ profiles, total: profiles.length });
      return true;
    }

    if (path === "/api/v1/exports/profiles" && method === "POST") {
      if (user.role === "viewer") {
        sendErr("PERMISSION_DENIED", "Viewers cannot create or modify export profiles", {});
        return true;
      }
      const { getSharedM89ExportManager } = await import("../m89/index.js");
      const b = (req.body ?? {}) as Record<string, unknown>;
      try {
        const prof = getSharedM89ExportManager().profiles.saveProfile({
          profileId: typeof b.profileId === "string" ? b.profileId : undefined,
          name: String(b.name ?? ""),
          description: typeof b.description === "string" ? b.description : undefined,
          formatId: String(b.formatId ?? "") as any,
          options: (b.options ?? {}) as any,
          ownerId: user.id,
          confirmOverwrite: Boolean(b.confirmOverwrite),
        });
        sendOk(prof, { status: 201 });
      } catch (err) {
        const msg = err instanceof Error ? err.message : "Failed to save export profile";
        sendErr(msg.startsWith("PERMISSION_DENIED") ? "PERMISSION_DENIED" : "VALIDATION_ERROR", msg, {});
      }
      return true;
    }

    if (path === "/api/v1/exports/profiles/restore-defaults" && method === "POST") {
      if (user.role === "viewer") {
        sendErr("PERMISSION_DENIED", "Viewers cannot restore default profiles", {});
        return true;
      }
      const { getSharedM89ExportManager } = await import("../m89/index.js");
      const profiles = getSharedM89ExportManager().profiles.restoreDefaults();
      sendOk({ profiles, total: profiles.length });
      return true;
    }

    const m89ProfDupMatch = /^\/api\/v1\/exports\/profiles\/([a-zA-Z0-9_-]+)\/duplicate$/.exec(path);
    if (m89ProfDupMatch && method === "POST") {
      if (user.role === "viewer") {
        sendErr("PERMISSION_DENIED", "Viewers cannot duplicate export profiles", {});
        return true;
      }
      const { getSharedM89ExportManager } = await import("../m89/index.js");
      const b = (req.body ?? {}) as Record<string, unknown>;
      try {
        const dup = getSharedM89ExportManager().profiles.duplicateProfile(
          m89ProfDupMatch[1]!,
          user.id,
          typeof b.name === "string" ? b.name : undefined
        );
        sendOk(dup, { status: 201 });
      } catch (err) {
        sendErr("RESOURCE_NOT_FOUND", err instanceof Error ? err.message : "Profile duplication failed", {});
      }
      return true;
    }

    const m89ProfDelMatch = /^\/api\/v1\/exports\/profiles\/([a-zA-Z0-9_-]+)$/.exec(path);
    if (m89ProfDelMatch && method === "DELETE") {
      if (user.role === "viewer") {
        sendErr("PERMISSION_DENIED", "Viewers cannot delete export profiles", {});
        return true;
      }
      const { getSharedM89ExportManager } = await import("../m89/index.js");
      try {
        const deleted = getSharedM89ExportManager().profiles.deleteProfile(
          m89ProfDelMatch[1]!,
          user.id,
          user.role === "admin"
        );
        sendOk({ profileId: m89ProfDelMatch[1], deleted });
      } catch (err) {
        const msg = err instanceof Error ? err.message : "Delete failed";
        sendErr(msg.startsWith("PERMISSION_DENIED") ? "PERMISSION_DENIED" : "VALIDATION_ERROR", msg, {});
      }
      return true;
    }

    if (path === "/api/v1/exports/jobs" && method === "GET") {
      const { getSharedM89ExportManager } = await import("../m89/index.js");
      const jobs = getSharedM89ExportManager().listJobs(user);
      sendOk({ jobs, total: jobs.length });
      return true;
    }

    if (path === "/api/v1/exports/jobs" && method === "POST") {
      if (user.role === "viewer") {
        sendErr("PERMISSION_DENIED", "Viewers cannot initiate export jobs", {});
        return true;
      }
      const { getSharedM89ExportManager } = await import("../m89/index.js");
      const b = (req.body ?? {}) as Record<string, unknown>;
      try {
        const job = await getSharedM89ExportManager().exportExperience({
          ownerId: user.id,
          experience: b.experience && typeof b.experience === "object" ? (b.experience as any) : undefined,
          experienceId: typeof b.experienceId === "string" ? b.experienceId : undefined,
          formatId: typeof b.formatId === "string" ? (b.formatId as any) : undefined,
          profileId: typeof b.profileId === "string" ? b.profileId : undefined,
          options: (b.options ?? {}) as any,
        });
        const httpStatus =
          job.status === "COMPLETED"
            ? 201
            : job.error?.code === "QUALITY_GATE_BLOCKED"
              ? 422
              : 400;
        sendOk(job, { status: httpStatus });
      } catch (err) {
        const msg = err instanceof Error ? err.message : "Export execution failed";
        sendErr(
          msg.startsWith("RESOURCE_NOT_FOUND") ? "RESOURCE_NOT_FOUND" : "VALIDATION_ERROR",
          msg,
          {}
        );
      }
      return true;
    }

    const m89JobMatch = /^\/api\/v1\/exports\/jobs\/([a-zA-Z0-9_-]+)(?:\/(cancel|download))?$/.exec(path);
    if (m89JobMatch) {
      const { getSharedM89ExportManager } = await import("../m89/index.js");
      const exporter = getSharedM89ExportManager();
      const jobId = m89JobMatch[1]!;
      const action = m89JobMatch[2];
      try {
        if (!action && method === "GET") {
          const job = exporter.getJob(jobId, user);
          if (!job) {
            sendErr("RESOURCE_NOT_FOUND", `Export job "${jobId}" not found`, {});
            return true;
          }
          sendOk(job);
          return true;
        }
        if (action === "cancel" && method === "POST") {
          if (user.role === "viewer") {
            sendErr("PERMISSION_DENIED", "Viewers cannot cancel export jobs", {});
            return true;
          }
          const cancelled = exporter.cancelJob(jobId, user);
          sendOk(cancelled);
          return true;
        }
        if (action === "download" && method === "GET") {
          const artifactId = typeof req.query?.artifactId === "string" ? req.query.artifactId : undefined;
          const dl = exporter.resolveAuthorizedDownload({ jobId, artifactId, actor: user });
          if (typeof res.sendFile === "function") {
            res.sendFile(dl.filePath, dl.mimeType);
            return true;
          }
          sendOk({
            jobId,
            fileName: dl.fileName,
            mimeType: dl.mimeType,
            sizeBytes: dl.sizeBytes,
            ready: true,
          });
          return true;
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : "Export job operation failed";
        const code = msg.startsWith("PERMISSION_DENIED")
          ? "PERMISSION_DENIED"
          : msg.startsWith("RESOURCE_NOT_FOUND")
            ? "RESOURCE_NOT_FOUND"
            : "VALIDATION_ERROR";
        sendErr(code, msg, {});
        return true;
      }
    }

    // -------------------------------------------------------------------------
    // M8.10 — One-Click Universal Experience Creator (M7.9/M7.10 -> 17 Skills -> M8.1-M8.9)
    // -------------------------------------------------------------------------
    if (path === "/api/v1/universal-creator/skills" && method === "GET") {
      const { getSharedM810Creator } = await import("../m810/index.js");
      const skills = getSharedM810Creator().listCanonicalSkills();
      sendOk({ skills, total: skills.length });
      return true;
    }

    if (path === "/api/v1/universal-creator/create" && method === "POST") {
      if (user.role === "viewer") {
        sendErr("PERMISSION_DENIED", "Viewers cannot initiate creation jobs", {});
        return true;
      }
      const { getSharedM810Creator } = await import("../m810/index.js");
      const b = (req.body ?? {}) as Record<string, unknown>;
      try {
        const job = await getSharedM810Creator().createOneClick({
          ownerId: user.id,
          request: {
            topic: String(b.topic ?? ""),
            language: typeof b.language === "string" ? b.language : undefined,
            audienceLevel: b.audienceLevel as any,
            experienceType: b.experienceType as any,
            outputFormat: b.outputFormat as any,
            depth: b.depth as any,
            seed: typeof b.seed === "number" ? b.seed : undefined,
            options: (b.options ?? undefined) as any,
          },
        });
        const status = job.status === "COMPLETED" ? 201 : job.status === "BLOCKED" ? 422 : 400;
        sendOk(job, { status });
      } catch (err) {
        sendErr("VALIDATION_ERROR", err instanceof Error ? err.message : "One-click creation failed", {});
      }
      return true;
    }

    if (path === "/api/v1/universal-creator/jobs" && method === "GET") {
      const { getSharedM810Creator } = await import("../m810/index.js");
      const jobs = getSharedM810Creator().listJobs(user);
      sendOk({ jobs, total: jobs.length });
      return true;
    }

    const m810JobMatch = /^\/api\/v1\/universal-creator\/jobs\/([a-zA-Z0-9_-]+)(?:\/(cancel|edit|export))?$/.exec(path);
    if (m810JobMatch) {
      const { getSharedM810Creator } = await import("../m810/index.js");
      const creator = getSharedM810Creator();
      const jobId = m810JobMatch[1]!;
      const action = m810JobMatch[2];
      try {
        if (!action && method === "GET") {
          const job = creator.getJob(jobId, user);
          if (!job) {
            sendErr("RESOURCE_NOT_FOUND", `Creation job "${jobId}" not found`, {});
            return true;
          }
          sendOk(job);
          return true;
        }
        if (action === "cancel" && method === "POST") {
          if (user.role === "viewer") {
            sendErr("PERMISSION_DENIED", "Viewers cannot cancel creation jobs", {});
            return true;
          }
          sendOk(creator.cancelJob(jobId, user));
          return true;
        }
        if (action === "edit" && method === "PATCH") {
          if (user.role === "viewer") {
            sendErr("PERMISSION_DENIED", "Viewers cannot edit experiences", {});
            return true;
          }
          const b = (req.body ?? {}) as Record<string, unknown>;
          const updated = creator.editExperienceInJob({
            jobId,
            actor: user,
            sceneId: String(b.sceneId ?? ""),
            title: typeof b.title === "string" ? b.title : undefined,
            narrationText: typeof b.narrationText === "string" ? b.narrationText : undefined,
          });
          sendOk(updated, { status: updated.status === "BLOCKED" ? 422 : 200 });
          return true;
        }
        if (action === "export" && method === "POST") {
          if (user.role === "viewer") {
            sendErr("PERMISSION_DENIED", "Viewers cannot export experiences", {});
            return true;
          }
          const b = (req.body ?? {}) as Record<string, unknown>;
          const expJob = await creator.exportFromJob({
            jobId,
            actor: user,
            formatId: typeof b.formatId === "string" ? (b.formatId as any) : undefined,
            profileId: typeof b.profileId === "string" ? b.profileId : undefined,
            options: (b.options ?? {}) as any,
          });
          sendOk(expJob, { status: expJob.status === "COMPLETED" ? 201 : 422 });
          return true;
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : "Operation failed";
        sendErr(
          msg.startsWith("PERMISSION_DENIED")
            ? "PERMISSION_DENIED"
            : msg.startsWith("RESOURCE_NOT_FOUND")
              ? "RESOURCE_NOT_FOUND"
              : "VALIDATION_ERROR",
          msg,
          {}
        );
        return true;
      }
    }

    if (path === "/api/v1/universal-creator/versions" && method === "GET") {
      const { getSharedM810Creator } = await import("../m810/index.js");
      const versions = getSharedM810Creator().listVersions(user);
      sendOk({ versions, total: versions.length });
      return true;
    }

    if (path === "/api/v1/universal-creator/versions/compare" && method === "POST") {
      const { getSharedM810Creator } = await import("../m810/index.js");
      const b = (req.body ?? {}) as Record<string, unknown>;
      try {
        const cmp = getSharedM810Creator().compareVersions(String(b.versionIdA ?? ""), String(b.versionIdB ?? ""), user);
        sendOk(cmp);
      } catch (err) {
        const msg = err instanceof Error ? err.message : "Compare failed";
        sendErr(msg.startsWith("PERMISSION_DENIED") ? "PERMISSION_DENIED" : "RESOURCE_NOT_FOUND", msg, {});
      }
      return true;
    }

    const m810VerMatch = /^\/api\/v1\/universal-creator\/versions\/([a-zA-Z0-9_-]+)(?:\/(duplicate|restore))?$/.exec(path);
    if (m810VerMatch) {
      const { getSharedM810Creator } = await import("../m810/index.js");
      const creator = getSharedM810Creator();
      const verId = m810VerMatch[1]!;
      const action = m810VerMatch[2];
      try {
        if (!action && method === "GET") {
          const v = creator.getVersion(verId, user);
          if (!v) {
            sendErr("RESOURCE_NOT_FOUND", `Experience version "${verId}" not found`, {});
            return true;
          }
          sendOk(v);
          return true;
        }
        if (action === "duplicate" && method === "POST") {
          if (user.role === "viewer") {
            sendErr("PERMISSION_DENIED", "Viewers cannot duplicate versions", {});
            return true;
          }
          sendOk(creator.duplicateVersion(verId, user), { status: 201 });
          return true;
        }
        if (action === "restore" && method === "POST") {
          if (user.role === "viewer") {
            sendErr("PERMISSION_DENIED", "Viewers cannot restore versions", {});
            return true;
          }
          sendOk(creator.restoreVersion(verId, user), { status: 201 });
          return true;
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : "Version operation failed";
        sendErr(msg.startsWith("PERMISSION_DENIED") ? "PERMISSION_DENIED" : "RESOURCE_NOT_FOUND", msg, {});
        return true;
      }
    }

    // ── M8.11: Zero-Configuration One-Click Autonomous Creator (/api/v1/autonomous-creator/*) ──
    if (path === "/api/v1/autonomous-creator/status" && method === "GET") {
      const { getSharedM811AutonomousCreator } = await import("../m811/index.js");
      sendOk(getSharedM811AutonomousCreator().getStatus(user.id));
      return true;
    }

    if (path === "/api/v1/autonomous-creator/create" && method === "POST") {
      if (user.role === "viewer") {
        sendErr("PERMISSION_DENIED", "Viewers cannot trigger autonomous creation", {});
        return true;
      }
      const { getSharedM811AutonomousCreator } = await import("../m811/index.js");
      const b = (req.body ?? {}) as Record<string, unknown>;
      const idempKey = extractHeader(req.headers, "idempotency-key") || undefined;
      try {
        const result = await getSharedM811AutonomousCreator().triggerAutonomousCreate({
          tenantId: user.id,
          ownerId: user.id,
          idempotencyKey: idempKey,
          async: b.sync === true ? false : true,
          produceVideo: b.produceVideo === false ? false : true,
        });
        sendOk(result, { status: result.deduplicated ? 200 : 202 });
      } catch (err) {
        sendErr("INTERNAL_ERROR", err instanceof Error ? err.message : "Autonomous creation failed", {});
      }
      return true;
    }

    if (path === "/api/v1/autonomous-creator/jobs" && method === "GET") {
      const { getSharedM811AutonomousCreator } = await import("../m811/index.js");
      const jobs = getSharedM811AutonomousCreator().listJobs(user.id);
      sendOk({ jobs, total: jobs.length });
      return true;
    }

    const m811JobMatch = /^\/api\/v1\/autonomous-creator\/jobs\/([a-zA-Z0-9_-]+)(?:\/(video|download|cancel|retry))?$/.exec(path);
    if (m811JobMatch) {
      const { getSharedM811AutonomousCreator } = await import("../m811/index.js");
      const svc = getSharedM811AutonomousCreator();
      const jobId = m811JobMatch[1]!;
      const action = m811JobMatch[2];
      try {
        if (!action && method === "GET") {
          sendOk(svc.getJob(jobId, user.id));
          return true;
        }
        if (action === "video" && method === "GET") {
          const mp4 = svc.getJobVideoArtifact(jobId, user.id);
          if (typeof res.sendFile === "function") {
            res.sendFile(mp4.filePath, "video/mp4");
            return true;
          }
          sendOk({ jobId, fileName: mp4.fileName, bytes: mp4.bytes, sha256: mp4.sha256, ready: true });
          return true;
        }
        if (action === "download" && method === "GET") {
          const artifactId = typeof req.query?.artifactId === "string" ? req.query.artifactId : "";
          const job = svc.getJob(jobId, user.id);
          const targetId = artifactId || job.artifacts[0]?.artifactId || "";
          const art = svc.getJobArtifactFile(jobId, targetId, user.id);
          if (typeof res.sendFile === "function") {
            res.sendFile(art.filePath, art.mimeType);
            return true;
          }
          sendOk({ jobId, artifactId: art.artifactId, fileName: art.fileName, bytes: art.bytes, sha256: art.sha256 });
          return true;
        }
        if (action === "cancel" && method === "POST") {
          if (user.role === "viewer") {
            sendErr("PERMISSION_DENIED", "Viewers cannot cancel autonomous jobs", {});
            return true;
          }
          sendOk(svc.cancelJob(jobId, user.id));
          return true;
        }
        if (action === "retry" && method === "POST") {
          if (user.role === "viewer") {
            sendErr("PERMISSION_DENIED", "Viewers cannot retry autonomous jobs", {});
            return true;
          }
          const b = (req.body ?? {}) as Record<string, unknown>;
          const retried = await svc.retryJob(jobId, user.id, { async: b.sync === true ? false : true });
          sendOk(retried, { status: 202 });
          return true;
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : "Autonomous job operation failed";
        const code = msg.startsWith("PERMISSION_DENIED")
          ? "PERMISSION_DENIED"
          : msg.includes("NOT_FOUND") || msg.includes("NOT_AVAILABLE")
            ? "RESOURCE_NOT_FOUND"
            : "VALIDATION_ERROR";
        sendErr(code, msg, {});
        return true;
      }
    }

    // Any unknown /api/v1/* route returns canonical 404 envelope
    sendErr("RESOURCE_NOT_FOUND", `Unknown API v1 endpoint: ${method} ${path}`, {
      method,
      path,
    });
    return true;
  } catch (err) {
    sendErr(
      "INTERNAL_ERROR",
      err instanceof Error ? err.message : "Internal API error"
    );
    return true;
  }
}
