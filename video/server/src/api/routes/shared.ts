/**
 * Shared helpers for legacy /api/* sub-routers.
 *
 * The legacy handlers were removed in the M8.11 prune (f134a69) while the
 * facade, dashboard contract and tests kept expecting them; every legacy
 * call fell through to 404 and downstream code then bound `undefined`
 * (e.g. a missing jobId) into SQLite parameters. These sub-routers restore
 * the tested surface on top of the surviving modules only.
 */
import type { LegacyApiRouteContext } from "./types.js";
import { scopedUserFilter } from "../../security/ownership.js";

export function send(ctx: LegacyApiRouteContext, status: number, data: unknown): boolean {
  ctx.res.status(status).json(data);
  return true;
}

export function bodyRecord(ctx: LegacyApiRouteContext): Record<string, unknown> {
  const b = ctx.req.body;
  return b && typeof b === "object" && !Array.isArray(b) ? (b as Record<string, unknown>) : {};
}

export function queryString(ctx: LegacyApiRouteContext, key: string): string | undefined {
  const v = ctx.req.query?.[key];
  return typeof v === "string" && v.length > 0 ? v : undefined;
}

/** Pagination with fail-closed coercion: NaN/garbage limit → default, clamped 1..100. */
export function pagination(ctx: LegacyApiRouteContext, defaultLimit = 50): { limit: number; offset: number } {
  const rawLimit = Number(ctx.req.query?.limit);
  const limit = Number.isFinite(rawLimit) && rawLimit > 0 ? Math.min(100, Math.floor(rawLimit)) : defaultLimit;
  const rawOffset = Number(ctx.req.query?.offset);
  const offset = Number.isFinite(rawOffset) && rawOffset > 0 ? Math.floor(rawOffset) : 0;
  return { limit, offset };
}

/**
 * Ensure a users row exists for `ownerId` before inserting FK children.
 * JWT emails can collide on users.email UNIQUE (shared demo email): the
 * first insert wins the email, later owners get a unique placeholder so
 * their jobs do not fail the video_jobs.user_id foreign key.
 */
export function ensureUserRow(ctx: LegacyApiRouteContext, ownerId: string, email?: string): void {
  const existing = ctx.db.prepare("SELECT id FROM users WHERE id = ?").get(ownerId) as
    | { id: string }
    | undefined;
  if (existing) return;
  const preferred = email && email.trim() ? email.trim() : `${ownerId}@local.demo`;
  ctx.db
    .prepare("INSERT OR IGNORE INTO users (id, email, name) VALUES (?, ?, ?)")
    .run(ownerId, preferred, ownerId);
  const after = ctx.db.prepare("SELECT id FROM users WHERE id = ?").get(ownerId) as
    | { id: string }
    | undefined;
  if (!after) {
    ctx.db
      .prepare("INSERT OR IGNORE INTO users (id, email, name) VALUES (?, ?, ?)")
      .run(ownerId, `${ownerId}@users.local`, ownerId);
  }
}

/** Tenant scope for list/stats queries: admin/open mode unscoped, else own rows only. */
export function tenantScope(ctx: LegacyApiRouteContext): { admin: boolean; userId: string } {
  const scope = scopedUserFilter(ctx.user);
  // userId is only bound when admin=false, where scopedUserFilter sets it;
  // the "" fallback keeps the bind type honest (never undefined into SQLite).
  return { admin: scope.admin, userId: scope.userId ?? "" };
}

/** Finite number or null — SQLite REAL columns can hold Infinity/NaN from legacy writes. */
export function finiteOrNull(raw: unknown): number | null {
  return typeof raw === "number" && Number.isFinite(raw) ? raw : null;
}
