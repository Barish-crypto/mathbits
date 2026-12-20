/**
 * M8.9 — Export Security, Path Safety, Multi-Tenancy & Secret Scrubbing
 */
import path from "node:path";

export const DEFAULT_MAX_ARTIFACT_BYTES = 250 * 1024 * 1024; // 250 MB safety cap
// Sàn timeout mỗi lệnh render/ffmpeg: family chi tiết 60fps (Birthday
// 42s = 2520 frame) vẽ ~0,11s/frame nên 420s (42 x 10s) giết render tốt
// khi máy bận song song (job 48f7a0). Sàn 900s, scale theo duration ở
// resolveExportTimeoutMs, trần chống treo 30 phút khớp stage RENDERING.
export const DEFAULT_EXPORT_TIMEOUT_MS = 900_000;

const SECRET_KEY_PATTERN =
  /^(api[_-]?key|secret|token|password|passwd|private[_-]?key|access[_-]?token|refresh[_-]?token|auth[_-]?header|db[_-]?password|jwt[_-]?secret|openai[_-]?api[_-]?key|anthropic[_-]?api[_-]?key|credentials?)$/i;

const SECRET_VALUE_PATTERNS: RegExp[] = [
  /sk-[a-zA-Z0-9]{20,}/g,
  /ghp_[a-zA-Z0-9]{20,}/g,
  /Bearer\s+[a-zA-Z0-9._-]{20,}/g,
  /-----BEGIN [A-Z ]*PRIVATE KEY-----/g,
  /AIza[0-9A-Za-z_-]{20,}/g,
];

const INTERNAL_ABS_PATH_PATTERN = /(?:[A-Za-z]:\\(?:Users|Project|Windows|Program Files)[^\s"'`<>]*|\/(?:Users|home|root|etc|var)\/[^\s"'`<>]*)/g;

/**
 * Prevents Zip-Slip and path traversal for archive/package relative entries.
 */
export function assertSafeRelativeArchivePath(relPath: string): string {
  if (typeof relPath !== "string" || relPath.trim().length === 0) {
    throw new Error("SECURITY_PATH_INVALID: Archive entry path must be a non-empty string.");
  }
  if (relPath.includes("\0")) {
    throw new Error("SECURITY_PATH_TRAVERSAL: Null byte forbidden in archive path.");
  }
  const normalized = relPath.replace(/\\/g, "/");
  if (normalized.startsWith("/") || /^[A-Za-z]:/.test(normalized)) {
    throw new Error(`SECURITY_PATH_TRAVERSAL: Absolute path forbidden in archive: "${relPath}"`);
  }
  const segments = normalized.split("/");
  if (segments.some((s) => s === ".." || s === "." || s.length === 0)) {
    throw new Error(`SECURITY_PATH_TRAVERSAL: Unsafe path segment in "${relPath}"`);
  }
  if (segments.some((s) => /^\.env(\.|$)/i.test(s) || /\.(pem|key|p12|pfx|sqlite|db)$/i.test(s))) {
    throw new Error(`SECURITY_SECRET_FILE_BLOCKED: Sensitive file "${relPath}" cannot be packaged.`);
  }
  return normalized;
}

/**
 * Ensures resolved target path remains strictly inside rootDir.
 */
export function assertContainedPath(rootDir: string, targetPath: string): string {
  const resolvedRoot = path.resolve(rootDir);
  const resolvedTarget = path.resolve(targetPath);
  const rel = path.relative(resolvedRoot, resolvedTarget);
  if (rel.startsWith("..") || path.isAbsolute(rel)) {
    throw new Error("SECURITY_PATH_TRAVERSAL: Target path escapes export storage root.");
  }
  return resolvedTarget;
}

/**
 * Multi-tenant access check: only owner or admin may access/download/cancel an export job.
 */
export function assertTenantOwnership(
  actor: { id: string; role: string },
  resourceOwnerId: string,
  resourceLabel = "export job"
): void {
  if (actor.role === "admin") return;
  if (!actor.id || actor.id !== resourceOwnerId) {
    const err = new Error(`PERMISSION_DENIED: Cross-tenant access to ${resourceLabel} is forbidden.`);
    (err as Error & { code?: string }).code = "PERMISSION_DENIED";
    throw err;
  }
}

/**
 * Recursively scrubs secret keys, bearer tokens, private keys, and internal absolute paths.
 */
export function scrubSecretsFromObject<T>(value: T): T {
  if (value === null || value === undefined) return value;
  if (typeof value === "string") {
    let cleaned: string = value;
    for (const pat of SECRET_VALUE_PATTERNS) {
      cleaned = cleaned.replace(pat, "[REDACTED]");
    }
    cleaned = cleaned.replace(INTERNAL_ABS_PATH_PATTERN, "[REDACTED_PATH]");
    return cleaned as unknown as T;
  }
  if (Array.isArray(value)) {
    return value.map((item) => scrubSecretsFromObject(item)) as unknown as T;
  }
  if (typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (SECRET_KEY_PATTERN.test(k)) {
        continue; // strip sensitive fields completely
      }
      out[k] = scrubSecretsFromObject(v);
    }
    return out as T;
  }
  return value;
}

/**
 * Scans serialized payload text for accidental secret/credential or internal path leakage.
 */
export function detectSecretLeakage(text: string): string[] {
  const findings: string[] = [];
  for (const pat of SECRET_VALUE_PATTERNS) {
    pat.lastIndex = 0;
    if (pat.test(text)) {
      findings.push(`Matched sensitive token pattern ${pat.source}`);
    }
  }
  INTERNAL_ABS_PATH_PATTERN.lastIndex = 0;
  if (INTERNAL_ABS_PATH_PATTERN.test(text)) {
    findings.push("Matched leaked internal filesystem path");
  }
  if (/"(?:api[_-]?key|jwt[_-]?secret|private[_-]?key|db[_-]?password)"\s*:/i.test(text)) {
    findings.push("Matched sensitive JSON credential property");
  }
  return findings;
}

export function assertSizeWithinLimit(sizeBytes: number, maxBytes = DEFAULT_MAX_ARTIFACT_BYTES): void {
  if (!Number.isFinite(sizeBytes) || sizeBytes < 0) {
    throw new Error("VALIDATION_ERROR: Invalid artifact size.");
  }
  if (sizeBytes > maxBytes) {
    const err = new Error(`ARTIFACT_SIZE_EXCEEDED: Artifact size ${sizeBytes} bytes exceeds limit ${maxBytes} bytes.`);
    (err as Error & { code?: string }).code = "ARTIFACT_SIZE_EXCEEDED";
    throw err;
  }
}

export function sanitizePublicJob<T extends { artifacts?: Array<{ internalPath?: string }> }>(job: T): T {
  const clone = structuredClone(job);
  if (Array.isArray(clone.artifacts)) {
    for (const art of clone.artifacts) {
      delete art.internalPath;
    }
  }
  return clone;
}
