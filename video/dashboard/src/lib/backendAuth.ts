/**
 * Pure helpers for dashboard → backend Bearer JWT hygiene.
 * Local FE loads BACKEND_API_TOKEN from .nightly_api_token (often a 24h JWT).
 * When it expires, proxy must remint via POST /api/auth/token (demo mint) and retry.
 */

/** Decode JWT `exp` (seconds) without verifying signature. */
export function decodeJwtExpSec(token: string): number | null {
  const raw = token.trim();
  const parts = raw.split(".");
  if (parts.length < 2) return null;
  try {
    const json = JSON.parse(Buffer.from(parts[1], "base64url").toString("utf8")) as {
      exp?: unknown;
    };
    return typeof json.exp === "number" && Number.isFinite(json.exp) ? json.exp : null;
  } catch {
    return null;
  }
}

/** True when token looks like a JWT that is expired or within skewSec of expiry. */
export function isJwtExpiredOrStale(
  token: string,
  nowSec = Math.floor(Date.now() / 1000),
  skewSec = 60
): boolean {
  const exp = decodeJwtExpSec(token);
  if (exp == null) return false; // opaque / non-JWT — let backend decide
  return exp < nowSec + Math.max(0, skewSec);
}

/** Backend 401 bodies that mean we should remint a local demo JWT and retry. */
export function authFailureNeedsRemint(status: number, bodyText: string): boolean {
  if (status !== 401) return false;
  return /JWT expired|Invalid JWT|Invalid token|Missing or invalid token|Unauthorized/i.test(
    bodyText || ""
  );
}
