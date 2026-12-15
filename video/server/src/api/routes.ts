/**
 * Root HTTP API Router Facade.
 *
 * Delegates `/api/v1/*` directly to M6.9 (`handleM69V1Request`), and dispatches
 * all legacy `/api/*` endpoints across 7 bounded-context sub-routers under `./routes/`.
 */
import { getDb } from "../db/index.js";
import { Publisher } from "../publishing/publisher.js";
import { AnalyticsService } from "../analytics/analyticsService.js";
import { logger } from "../utils/logger.js";
import type { AuthUser } from "../security/authMiddleware.js";
import { canAccessResource } from "../security/ownership.js";
import { checkHealth } from "../security/healthCheck.js";
import { isUsableJwtSecret, resolveJwtSecret, signJwt } from "../security/jwt.js";
import { isDemoAuthEnabled, isLoopbackAddress, isProductionEnv } from "../security/secrets.js";
import { finiteOr } from "../utils/finiteNumber.js";
import { RenderJobManager } from "../rendering/renderJobManager.js";
import {
  LEGACY_API_SUB_ROUTERS,
  dispatchLegacyApiSubRouters,
  httpStatusFromError,
  type ApiRequest,
  type ApiResponse,
  type LegacyApiRouteContext,
} from "./routes/index.js";

export type { ApiRequest, ApiResponse };
export { LEGACY_API_SUB_ROUTERS };

export class ApiRouter {
  private db;
  private renderManager = new RenderJobManager();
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
      // Core public health probe (used by MO-DASHBOARD.bat and dashboard backend.ts)
      if (path === "/health" && method === "GET") {
        const health = checkHealth();
        res.json(health);
        return;
      }

      // Local demo JWT mint (used by dashboard backend.ts auto-remint when token expires)
      if (path === "/api/auth/token" && method === "POST") {
        // Loopback-only, always: even with DEMO_AUTH_ENABLED=true a LAN peer
        // must never mint an owner JWT. In-process calls without rawReq
        // (unit tests) never traverse the network and stay allowed.
        const remoteAddress = req.rawReq?.socket?.remoteAddress;
        if (req.rawReq && !isLoopbackAddress(remoteAddress)) {
          res.status(403).json({ error: "Demo token minting is loopback-only" });
          return;
        }
        if (!isDemoAuthEnabled()) {
          const reason = isProductionEnv()
            ? "Demo token minting disabled in production (set DEMO_AUTH_ENABLED=true only for explicit break-glass)"
            : "Demo token minting disabled (DEMO_AUTH_ENABLED=false or non-loopback HOST)";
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
          const email =
            typeof body.email === "string" && body.email.trim()
              ? body.email.trim()
              : `${userId}@local.demo`;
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

      // Trạng thái giọng tầng voice báo ra (chỉ hiển thị ở tầng
      // integrator; logic giọng thuộc lane Vương).
      if (path === "/api/v1/voice/status" && method === "GET") {
        const health = checkHealth();
        res.json({
          success: true,
          data: { ...health.voice, codeVersion: health.codeVersion, codeBranch: health.codeBranch },
        });
        return;
      }

      // Voice smoke trong sản phẩm (issue #5): tổng hợp thật câu ngắn
      // bằng Piper speaker 55, báo voiceUsed chỉ khi audio thật >512B.
      if (path === "/api/v1/voice/smoke" && method === "GET") {
        const { runVoiceSmoke } = await import("../audio/voiceStatus.js");
        const smoke = await runVoiceSmoke();
        res.json({ success: smoke.voiceUsed, data: smoke });
        return;
      }

      // M6.9: Unified versioned platform API (/api/v1/*)
      if (path === "/api/v1" || path.startsWith("/api/v1/")) {
        const { handleM69V1Request } = await import("../m69/index.js");
        const handled = await handleM69V1Request(this.db, req, res);
        if (handled) return;
      }

      const ctx: LegacyApiRouteContext = {
        db: this.db,
        req,
        res,
        path,
        method,
        user,
        renderManager: this.renderManager,
        publisher: this.publisher,
        analytics: this.analytics,
        getVideoJobOwner: (videoJobId) => this.getVideoJobOwner(videoJobId),
        assertVideoJobAccess: (u, videoJobId) => this.assertVideoJobAccess(u, videoJobId),
      };

      const handled = await dispatchLegacyApiSubRouters(ctx);
      if (handled) return;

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
