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
import { getSharedRenderJobManager } from "../perf/sharedRenderManager.js";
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
