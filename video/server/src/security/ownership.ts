import type { AuthUser } from "./authMiddleware.js";

/** True when the caller may see/mutate every tenant's data. */
export function isAdmin(user?: AuthUser | null): boolean {
  return user?.role === "admin";
}

/** Effective owner id for writes: JWT sub wins; body spoof ignored for non-admins. */
export function resolveOwnerId(
  user: AuthUser | undefined,
  bodyUserId?: string,
  fallback = "user-1"
): string {
  if (user) {
    if (isAdmin(user) && bodyUserId) return bodyUserId;
    return user.id;
  }
  return bodyUserId || fallback;
}

export type OwnershipDecision = "allow" | "deny";

/**
 * IDOR-safe ownership check.
 * - No auth context (open local debug): allow
 * - Admin: allow
 * - Owner matches: allow
 * - Otherwise: deny (callers should 404, not 403, to avoid existence leaks)
 */
export function canAccessResource(
  user: AuthUser | undefined,
  resourceOwnerId: string | null | undefined
): OwnershipDecision {
  if (!user) return "allow";
  if (isAdmin(user)) return "allow";
  if (resourceOwnerId && resourceOwnerId === user.id) return "allow";
  return "deny";
}

export function scopedUserFilter(user: AuthUser | undefined): { admin: boolean; userId?: string } {
  if (!user) return { admin: true }; // open mode → no filter
  if (isAdmin(user)) return { admin: true };
  return { admin: false, userId: user.id };
}
