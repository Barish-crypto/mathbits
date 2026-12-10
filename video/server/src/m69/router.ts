/**
 * M6.9 — Universal Platform API v1 Router (/api/v1/*).
 *
 * Thin modular facade orchestrating request envelope normalization,
 * authentication, security headers, ownership scope resolution, and
 * ordered dispatch across domain sub-routers under `./routes/`.
 */
import type { DatabaseSync } from "node:sqlite";
import type { AuthUser } from "../security/authMiddleware.js";
import {
  M69_API_VERSION,
  M69_SCHEMA_VERSION,
  errEnvelope,
  extractHeader,
  httpStatusForErrorCode,
  okEnvelope,
  paginateSlice,
  type M69ErrorCode,
} from "./contracts.js";
import { getSharedM69RealtimeBus } from "./realtimeBus.js";
import {
  buildJobOwnershipScope,
  sanitizeHeaderValue,
  type JobOwnershipScope,
} from "../m610/securityGuards.js";
import {
  M69_SUB_ROUTERS,
  dispatchM69SubRouters,
  type M69ApiRequest,
  type M69ApiResponse,
  type M69RouteContext,
} from "./routes/index.js";

export type { M69ApiRequest, M69ApiResponse };
export { M69_SUB_ROUTERS };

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

function requireAuthenticatedUser(
  req: M69ApiRequest,
  sendErr: M69RouteContext["sendErr"]
): AuthUser | null {
  if (!req.user) {
    sendErr("AUTHENTICATION_REQUIRED", "Authentication required for /api/v1 endpoints");
    return null;
  }
  return req.user;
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

  const sendOk: M69RouteContext["sendOk"] = <T>(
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

  const sendErr: M69RouteContext["sendErr"] = (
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

    const ctx: M69RouteContext = {
      db,
      req,
      res,
      path,
      method,
      user,
      query,
      bus,
      requestId,
      correlationId,
      sendOk,
      sendErr,
      loadOwnershipScope,
    };

    const handled = await dispatchM69SubRouters(ctx);
    if (handled) return true;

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
