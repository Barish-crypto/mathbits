/**
 * Legacy API Router (/api/*) Modular Sub-Router Contracts & Shared Context.
 *
 * Allows `server/src/api/routes.ts` to act as a thin Facade dispatching across
 * domain-aligned sub-routers while preserving 100% backward compatibility.
 */
import type { DatabaseSync } from "node:sqlite";
import type { AuthUser } from "../../security/authMiddleware.js";
import type { Publisher } from "../../publishing/publisher.js";
import type { AnalyticsService } from "../../analytics/analyticsService.js";
import type { RenderJobManager } from "../../rendering/renderJobManager.js";

export type OpsAuthorizationRole = "owner" | "admin" | "viewer";
export interface OpsActor {
  id: string;
  role: OpsAuthorizationRole;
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

export const VALID_PLATFORMS = new Set(["tiktok", "instagram", "youtube"]);

export function opsActorFromRequest(user?: AuthUser): OpsActor {
  const role: OpsAuthorizationRole =
    user?.role === "owner" || user?.role === "admin" || user?.role === "viewer"
      ? user.role
      : "viewer";
  return { id: user?.id || "unknown", role };
}

export function httpStatusFromError(e: unknown, fallback = 500): number {
  if (e && typeof e === "object" && "statusCode" in e) {
    const code = Number((e as { statusCode?: unknown }).statusCode);
    if (code === 403 || code === 409) return code;
  }
  return fallback;
}

export interface LegacyApiRouteContext {
  db: DatabaseSync;
  req: ApiRequest;
  res: ApiResponse;
  path: string;
  method: string;
  user?: AuthUser;
  renderManager: RenderJobManager;
  publisher: Publisher;
  analytics: AnalyticsService;
  getVideoJobOwner: (videoJobId: string) => string | null;
  assertVideoJobAccess: (user: AuthUser | undefined, videoJobId: string) => boolean;
}

export type LegacyApiSubRouterHandler = (ctx: LegacyApiRouteContext) => Promise<boolean>;

export interface LegacyApiSubRouterModule {
  readonly id: string;
  readonly domain: string;
  readonly handler: LegacyApiSubRouterHandler;
}
