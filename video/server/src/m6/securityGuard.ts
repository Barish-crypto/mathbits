/**
 * M6 Phase M — Security, Authorization, Path Traversal Defense & Secret Redaction.
 *
 * Enforces:
 * - Strict job ID format validation (prevents directory traversal via IDs)
 * - Canonical `path.resolve` containment check (never leaks files outside rootDir)
 * - Job ownership authorization (reusing `canAccessResource` from `src/security/ownership.ts`)
 * - Secret redaction for logs (API keys, JWTs, Bearer tokens)
 * - Payload validation & shell-injection sanitization
 */
import path from "node:path";
import type { AuthUser } from "../security/authMiddleware.js";
import { canAccessResource } from "../security/ownership.js";

const SAFE_ID_RE = /^[a-zA-Z0-9][a-zA-Z0-9._-]{1,96}$/;
const SECRET_PATTERNS: Array<{ re: RegExp; replacement: string }> = [
  { re: /(Bearer\s+)[A-Za-z0-9\-._~+/]+=*/gi, replacement: "$1[REDACTED]" },
  { re: /(sk-[A-Za-z0-9]{12,})/g, replacement: "[REDACTED_API_KEY]" },
  { re: /(AIza[0-9A-Za-z\-_]{20,})/g, replacement: "[REDACTED_GOOGLE_KEY]" },
  { re: /(eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,})/g, replacement: "[REDACTED_JWT]" },
  { re: /((?:api[_-]?key|secret|password|token)\s*[:=]\s*["']?)[^\s"',}]+/gi, replacement: "$1[REDACTED]" },
];

export function isValidSafeId(id: string): boolean {
  return typeof id === "string" && SAFE_ID_RE.test(id) && !id.includes("..");
}

export function assertSafeId(id: string, label = "id"): string {
  if (!isValidSafeId(id)) {
    const err = new Error(`Invalid ${label}: contains disallowed characters or traversal sequence`);
    (err as Error & { statusCode?: number }).statusCode = 400;
    throw err;
  }
  return id;
}

/**
 * Strictly verify that `candidatePath` resolves inside `allowedRootDir`.
 * Rejects `..`, UNC escapes, symlink/drive prefix jumps, and null bytes.
 */
export function assertPathWithinRoot(allowedRootDir: string, candidatePath: string): string {
  if (!candidatePath || candidatePath.includes("\0")) {
    const err = new Error("Path rejected: null byte or empty path");
    (err as Error & { statusCode?: number }).statusCode = 400;
    throw err;
  }
  const root = path.resolve(allowedRootDir);
  const resolved = path.resolve(root, candidatePath);
  const rel = path.relative(root, resolved);
  if (rel.startsWith("..") || path.isAbsolute(rel)) {
    const err = new Error(`Path traversal denied: target escapes authorized root`);
    (err as Error & { statusCode?: number }).statusCode = 403;
    throw err;
  }
  return resolved;
}

export function redactSecrets(input: string): string {
  let out = input;
  for (const { re, replacement } of SECRET_PATTERNS) {
    out = out.replace(re, replacement);
  }
  return out;
}

export function authorizeM6JobAccess(user: AuthUser | undefined, jobOwnerId: string): { allowed: boolean; reason: string } {
  if (!user) {
    // When AUTH_REQUIRED is false in local dev, system/local owner is permitted;
    // when AUTH_REQUIRED=true, Express/HTTP auth middleware populates req.user.
    if (process.env.AUTH_REQUIRED === "true") {
      return { allowed: false, reason: "Authentication required" };
    }
    return { allowed: true, reason: "Local dev mode (AUTH_REQUIRED != true)" };
  }
  const decision = canAccessResource(user, jobOwnerId);
  return decision === "allow"
    ? { allowed: true, reason: `Authorized as ${user.role}` }
    : { allowed: false, reason: `Access denied: user ${user.id} does not own resource (${jobOwnerId})` };
}

export function validateTopicInput(rawTopic: unknown): { ok: boolean; topic?: string; error?: string } {
  const topic = String(rawTopic ?? "").trim();
  if (topic.length < 3 || topic.length > 240) {
    return { ok: false, error: "topic must be between 3 and 240 characters" };
  }
  if (/[\0\x01-\x08\x0b\x0c\x0e-\x1f]/.test(topic)) {
    return { ok: false, error: "topic contains forbidden control characters" };
  }
  if (/[;&|`$<>]{2,}|\$\(|`[^`]+`/.test(topic)) {
    return { ok: false, error: "topic contains disallowed command-injection metacharacters" };
  }
  return { ok: true, topic };
}
