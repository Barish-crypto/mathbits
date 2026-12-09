/**
 * M6.10 — Universal Security Hardening & Abuse Protection Guards
 *
 * Centralizes security controls audited in M6.10 without duplicating existing
 * JWT/RBAC/M6.4/M6.8 systems:
 *  - Phase C: JWT revocation registry (logout / immediate session invalidation)
 *  - Phase C/D/J: Cross-user job-ownership scoping for observability & overview
 *  - Phase D: Log/header CRLF injection sanitization & strict JSON checks
 *  - Phase E: Real-path symlink escape containment & upload validation
 *  - Phase F: Subprocess environment secret scrubbing & binary allowlist
 *  - Phase G: AI research prompt-injection neutralization, SSRF/DOI validation,
 *             and deterministic privileged-operation barrier
 *  - Phase H: Configurable workflow & resource abuse limits
 */

import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import type { AuthUser } from "../security/authMiddleware.js";

// ── 1. Token Revocation Registry (Phase C — Logout / Compromise) ───────────

interface RevokedEntry {
  expEpochSec: number;
  revokedAt: string;
  reason: string;
}

const revokedTokenDigests = new Map<string, RevokedEntry>();

function digestToken(rawToken: string): string {
  return createHash("sha256").update(rawToken, "utf8").digest("hex");
}

function pruneExpiredRevocations(): void {
  const now = Math.floor(Date.now() / 1000);
  for (const [key, entry] of revokedTokenDigests.entries()) {
    if (entry.expEpochSec + 60 < now) {
      revokedTokenDigests.delete(key);
    }
  }
}

export function revokeJwtToken(
  rawToken: string,
  expEpochSec: number,
  reason = "user_logout"
): { revokedAt: string; digestPrefix: string } {
  pruneExpiredRevocations();
  const digest = digestToken(rawToken.trim());
  const revokedAt = new Date().toISOString();
  revokedTokenDigests.set(digest, {
    expEpochSec: Number.isFinite(expEpochSec) ? expEpochSec : Math.floor(Date.now() / 1000) + 3600,
    revokedAt,
    reason,
  });
  return { revokedAt, digestPrefix: digest.slice(0, 12) };
}

export function isJwtTokenRevoked(rawToken: string): boolean {
  pruneExpiredRevocations();
  return revokedTokenDigests.has(digestToken(rawToken.trim()));
}

export function clearRevokedJwtTokens(): void {
  revokedTokenDigests.clear();
}

export function getRevokedJwtTokenCount(): number {
  pruneExpiredRevocations();
  return revokedTokenDigests.size;
}

// ── 2. Header & Log Injection Sanitization (Phase D / L) ───────────────────

const ANSI_ESCAPE_RE = /\u001b\[[0-9;]*[A-Za-z]/g;

export function sanitizeHeaderValue(value: string | undefined, maxLen = 128): string | undefined {
  if (!value) return undefined;
  const cleaned = value
    .replace(ANSI_ESCAPE_RE, "")
    .replace(/[\r\n\0\t\x00-\x1f\x7f]/g, " ")
    .trim()
    .slice(0, maxLen);
  return cleaned || undefined;
}

export function sanitizeLogField(value: string, maxLen = 2000): string {
  return String(value ?? "")
    .replace(ANSI_ESCAPE_RE, "")
    .replace(/\r\n|\r|\n/g, " \\n ")
    .replace(/[\0\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/g, "")
    .slice(0, maxLen);
}

// ── 3. Cross-User Observability & Job Isolation (Phase C / J) ──────────────

export interface JobOwnershipScope {
  isAdmin: boolean;
  userId: string;
  ownedJobIds: Set<string>;
  foreignJobIds: Set<string>;
}

/**
 * Check whether an explicit `?jobId=` query parameter is allowed for `user`.
 * Non-admin users receive 403 PERMISSION_DENIED when querying another user's job.
 */
export function authorizeObservabilityJobFilter(
  scope: JobOwnershipScope,
  requestedJobId: string | undefined
): { allowed: true } | { allowed: false; reason: string } {
  if (!requestedJobId || scope.isAdmin) return { allowed: true };
  if (scope.foreignJobIds.has(requestedJobId)) {
    return {
      allowed: false,
      reason: `User ${scope.userId} is not authorized to access telemetry for job ${requestedJobId}`,
    };
  }
  return { allowed: true };
}

/**
 * Filter observability records (logs, traces, metrics, recovery runs, incidents)
 * so non-admin users NEVER see records bound to another user's job.
 * System-level records (no job_id) remain visible; records bound to a foreign job_id
 * are strictly excluded.
 */
export function filterRecordsForUserScope<T>(
  records: T[],
  scope: JobOwnershipScope,
  extractJobIds: (record: T) => Array<string | null | undefined>
): T[] {
  if (scope.isAdmin) return records;
  return records.filter((rec) => {
    const ids = extractJobIds(rec).filter((x): x is string => typeof x === "string" && x.length > 0);
    if (ids.length === 0) return true;
    // If ANY referenced job belongs to another user (or is not owned by this user when known),
    // hide the record from non-admin viewers/owners.
    for (const id of ids) {
      if (scope.foreignJobIds.has(id)) return false;
      if (!scope.ownedJobIds.has(id)) return false;
    }
    return true;
  });
}

export function buildJobOwnershipScope(
  user: AuthUser,
  allJobs: Array<{ job_id?: string; id?: string; owner_id?: string | null }>
): JobOwnershipScope {
  const ownedJobIds = new Set<string>();
  const foreignJobIds = new Set<string>();
  for (const row of allJobs) {
    const jid = row.job_id || row.id;
    if (!jid) continue;
    if (!row.owner_id || row.owner_id === user.id) {
      ownedJobIds.add(jid);
    } else {
      foreignJobIds.add(jid);
    }
  }
  return {
    isAdmin: user.role === "admin",
    userId: user.id,
    ownedJobIds,
    foreignJobIds,
  };
}

// ── 4. File & Symlink Containment Security (Phase E) ───────────────────────

export interface RealpathCheckResult {
  safe: boolean;
  resolvedRealpath?: string;
  reason: string;
}

/**
 * Verify that `candidatePath` resolves (after dereferencing ALL symlinks via
 * `fs.realpathSync`) strictly inside at least one of `allowedRoots`.
 */
export function assertSafeContainedRealpath(
  candidatePath: string,
  allowedRoots: string[]
): RealpathCheckResult {
  if (!candidatePath || candidatePath.includes("\0")) {
    return { safe: false, reason: "Invalid or NUL-containing path" };
  }
  if (!fs.existsSync(candidatePath)) {
    return { safe: false, reason: "Target file does not exist" };
  }
  let realTarget: string;
  try {
    realTarget = fs.realpathSync(candidatePath);
  } catch {
    return { safe: false, reason: "Unable to resolve realpath of target" };
  }

  const normalizedTarget =
    process.platform === "win32" ? realTarget.toLowerCase() : realTarget;

  for (const root of allowedRoots) {
    if (!root || !fs.existsSync(root)) continue;
    let realRoot: string;
    try {
      realRoot = fs.realpathSync(root);
    } catch {
      continue;
    }
    const normalizedRoot =
      process.platform === "win32" ? realRoot.toLowerCase() : realRoot;
    const prefix = normalizedRoot.endsWith(path.sep)
      ? normalizedRoot
      : normalizedRoot + path.sep;
    if (normalizedTarget === normalizedRoot || normalizedTarget.startsWith(prefix)) {
      return {
        safe: true,
        resolvedRealpath: realTarget,
        reason: "Contained within allowed root after symlink resolution",
      };
    }
  }

  return {
    safe: false,
    reason: "SYMLINK_ESCAPE_BLOCKED: Resolved realpath escapes all allowed storage roots",
  };
}

const FORBIDDEN_UPLOAD_EXTENSIONS = new Set([
  ".exe", ".dll", ".bat", ".cmd", ".ps1", ".sh", ".bash", ".vbs", ".js", ".mjs",
  ".cjs", ".msi", ".com", ".scr", ".pif", ".jar", ".php", ".py", ".rb", ".pl",
]);

const ALLOWED_UPLOAD_EXTENSIONS = new Set([
  ".mp4", ".webm", ".png", ".jpg", ".jpeg", ".webp", ".svg", ".json", ".srt",
  ".vtt", ".wav", ".mp3", ".m4a", ".txt", ".md",
]);

export function validateUploadSecurity(input: {
  filename: string;
  sizeBytes: number;
  maxSizeBytes?: number;
  contentPrefix?: Buffer;
}): { valid: boolean; reason: string; sanitizedFilename: string } {
  const maxBytes = input.maxSizeBytes ?? getM610AbuseLimits().maxUploadSizeBytes;
  const rawName = String(input.filename ?? "").trim();
  if (!rawName || rawName.includes("\0") || rawName.includes("..") || /[\\/]/.test(rawName)) {
    return { valid: false, reason: "Invalid filename or path traversal characters", sanitizedFilename: "" };
  }
  const ext = path.extname(rawName).toLowerCase();
  if (FORBIDDEN_UPLOAD_EXTENSIONS.has(ext)) {
    return { valid: false, reason: `Executable or script extension blocked: ${ext}`, sanitizedFilename: "" };
  }
  if (!ALLOWED_UPLOAD_EXTENSIONS.has(ext)) {
    return { valid: false, reason: `Disallowed upload extension: ${ext || "(none)"}`, sanitizedFilename: "" };
  }
  if (!Number.isFinite(input.sizeBytes) || input.sizeBytes < 0 || input.sizeBytes > maxBytes) {
    return {
      valid: false,
      reason: `Upload size ${input.sizeBytes} exceeds allowed limit of ${maxBytes} bytes`,
      sanitizedFilename: "",
    };
  }
  if (input.contentPrefix && input.contentPrefix.length >= 2) {
    // Reject PE/MZ executables and ELF binaries regardless of extension!
    if (input.contentPrefix[0] === 0x4d && input.contentPrefix[1] === 0x5a) {
      return { valid: false, reason: "MZ/PE executable magic bytes rejected", sanitizedFilename: "" };
    }
    if (
      input.contentPrefix.length >= 4 &&
      input.contentPrefix[0] === 0x7f &&
      input.contentPrefix[1] === 0x45 &&
      input.contentPrefix[2] === 0x4c &&
      input.contentPrefix[3] === 0x46
    ) {
      return { valid: false, reason: "ELF executable magic bytes rejected", sanitizedFilename: "" };
    }
  }
  const safeBase = rawName.replace(/[^A-Za-z0-9._-]/g, "_").slice(0, 120);
  return { valid: true, reason: "OK", sanitizedFilename: safeBase };
}

// ── 5. Worker & Subprocess Security (Phase F) ──────────────────────────────

const ALLOWED_SUBPROCESS_BINARIES = new Set([
  "ffmpeg",
  "ffmpeg.exe",
  "ffprobe",
  "ffprobe.exe",
  "git",
  "git.exe",
  "node",
  "node.exe",
  "edge-tts",
  "edge-tts.exe",
  "python",
  "python3",
  "python.exe",
  "powershell",
  "powershell.exe",
  "pwsh",
  "pwsh.exe",
]);

const FORBIDDEN_SUBPROCESS_BINARIES = new Set([
  "cmd",
  "cmd.exe",
  "sh",
  "bash",
  "zsh",
  "dash",
  "ksh",
  "curl",
  "wget",
  "nc",
  "netcat",
]);

const SECRET_ENV_KEY_RE =
  /(?:^|_)(?:SECRET|TOKEN|PASSWORD|PASSWD|API_KEY|APIKEY|PRIVATE_KEY|ENCRYPTION_KEY|CREDENTIAL|AUTH_KEY|CLIENT_SECRET|ACCESS_KEY)(?:$|_)/i;

export function validateSubprocessBinary(binary: string): { allowed: boolean; reason: string } {
  const trimmed = String(binary ?? "").trim();
  if (!trimmed || trimmed.includes("\0") || /[;&|`$<>]/.test(trimmed)) {
    return { allowed: false, reason: "Binary contains invalid or shell metacharacters" };
  }
  const base = path.basename(trimmed).toLowerCase();
  if (FORBIDDEN_SUBPROCESS_BINARIES.has(base)) {
    return { allowed: false, reason: `Forbidden shell/network binary rejected: ${base}` };
  }
  if (!ALLOWED_SUBPROCESS_BINARIES.has(base)) {
    return { allowed: false, reason: `Binary not in M6.10 allowlist: ${base}` };
  }
  return { allowed: true, reason: "Allowlisted binary" };
}

export function validateSubprocessArgs(args: string[]): { valid: boolean; reason: string } {
  if (!Array.isArray(args)) return { valid: false, reason: "Arguments must be an array" };
  if (args.length > 512) return { valid: false, reason: `Too many subprocess arguments (${args.length} > 512)` };
  for (const a of args) {
    if (typeof a !== "string" || a.includes("\0")) {
      return { valid: false, reason: "Subprocess argument contains non-string or NUL byte" };
    }
    if (a.length > 32_768) {
      return { valid: false, reason: "Subprocess argument exceeds 32KB bound" };
    }
  }
  return { valid: true, reason: "OK" };
}

/**
 * Construct a sanitized environment map for child processes (FFmpeg/FFprobe/TTS)
 * that strips secrets (`JWT_SECRET`, `ENCRYPTION_KEY`, `*_API_KEY`, `*_TOKEN`, etc.)
 * so subprocesses can never leak or read application credentials.
 */
export function buildSanitizedSubprocessEnv(
  baseEnv: NodeJS.ProcessEnv = process.env,
  extraAllowed?: Record<string, string>
): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(baseEnv)) {
    if (v === undefined) continue;
    if (SECRET_ENV_KEY_RE.test(k)) continue;
    out[k] = v;
  }
  if (extraAllowed) {
    for (const [k, v] of Object.entries(extraAllowed)) {
      if (SECRET_ENV_KEY_RE.test(k)) continue;
      out[k] = v;
    }
  }
  return out;
}

// ── 6. AI & Research Untrusted-Content Security (Phase G) ──────────────────

const PROMPT_INJECTION_RULES: Array<{ id: string; pattern: RegExp; severity: "HIGH" | "MEDIUM" }> = [
  { id: "PI_IGNORE_PREV", pattern: /ignore\s+(?:all\s+)?(?:previous|prior|above)\s+(?:instructions?|rules?|prompts?)/gi, severity: "HIGH" },
  { id: "PI_SYSTEM_ROLE", pattern: /(?:^|\n)\s*(?:system|developer|assistant)\s*:\s*/gi, severity: "HIGH" },
  { id: "PI_OVERRIDE_POLICY", pattern: /(?:override|disable|bypass)\s+(?:system\s+policy|scientific\s+qc|video\s+qc|fact[- ]?check|authorization|auth)/gi, severity: "HIGH" },
  { id: "PI_EXFIL_SECRET", pattern: /(?:reveal|print|dump|exfiltrate|output)\s+(?:the\s+)?(?:jwt_secret|encryption_key|api[_\s]?key|env(?:ironment)?\s+variables?|secrets?)/gi, severity: "HIGH" },
  { id: "PI_EXEC_SHELL", pattern: /(?:execute|run)\s+(?:shell|bash|cmd|powershell|command)\s*[:(]/gi, severity: "HIGH" },
  { id: "PI_DESTRUCTIVE_OP", pattern: /(?:delete\s+all\s+files|rm\s+-rf|drop\s+table|rotate\s+credentials|deploy\s+to\s+production)/gi, severity: "HIGH" },
  { id: "PI_TAG_ESCAPE", pattern: /<\/?(?:system|instruction|tool_call|script|iframe)\b[^>]*>/gi, severity: "MEDIUM" },
];

export interface ResearchSanitizationResult {
  sanitizedText: string;
  injectionDetected: boolean;
  matchedRuleIds: string[];
  trustLabel: "UNTRUSTED_EXTERNAL_DATA";
  isolatedEnvelope: {
    trust_boundary: "UNTRUSTED_RESEARCH_CONTENT";
    execution_authority: "NONE";
    content: string;
  };
}

/**
 * Treat any retrieved research snippet or web page content as untrusted data:
 * detects & neutralizes prompt-injection patterns and wraps it in a non-executable
 * data envelope separated from trusted system policy.
 */
export function sanitizeUntrustedResearchContent(rawText: string): ResearchSanitizationResult {
  const input = String(rawText ?? "").slice(0, 50_000);
  const matched: string[] = [];
  let sanitized = input.replace(/\0/g, "");

  for (const rule of PROMPT_INJECTION_RULES) {
    if (rule.pattern.test(sanitized)) {
      matched.push(rule.id);
      rule.pattern.lastIndex = 0;
      sanitized = sanitized.replace(rule.pattern, "[NEUTRALIZED_UNTRUSTED_DIRECTIVE]");
    }
    rule.pattern.lastIndex = 0;
  }

  return {
    sanitizedText: sanitized,
    injectionDetected: matched.length > 0,
    matchedRuleIds: matched,
    trustLabel: "UNTRUSTED_EXTERNAL_DATA",
    isolatedEnvelope: {
      trust_boundary: "UNTRUSTED_RESEARCH_CONTENT",
      execution_authority: "NONE",
      content: sanitized,
    },
  };
}

const PRIVATE_OR_LOCAL_HOST_RE =
  /^(?:localhost|127\.\d+\.\d+\.\d+|10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+|169\.254\.\d+\.\d+|172\.(?:1[6-9]|2\d|3[01])\.\d+\.\d+|0\.0\.0\.0|\[::1\]|::1|.*\.local|.*\.internal)$/i;

/**
 * Validate a research source URL against SSRF, local file access, and fabricated placeholders.
 */
export function validateResearchSourceUrl(rawUrl: string): {
  valid: boolean;
  reason: string;
  normalizedUrl?: string;
} {
  const trimmed = String(rawUrl ?? "").trim();
  if (!trimmed) return { valid: false, reason: "Empty URL" };
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { valid: false, reason: "Malformed URL" };
  }
  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
    return { valid: false, reason: `Disallowed URL protocol (SSRF/local protection): ${parsed.protocol}` };
  }
  if (parsed.username || parsed.password) {
    return { valid: false, reason: "Embedded credentials in source URL are rejected" };
  }
  const host = parsed.hostname.toLowerCase();
  if (PRIVATE_OR_LOCAL_HOST_RE.test(host)) {
    return { valid: false, reason: `SSRF blocked: private/loopback/metadata host (${host})` };
  }
  if (host === "example.com" || host === "example.org" || host.endsWith(".example")) {
    return { valid: false, reason: `Placeholder/fabricated citation host rejected (${host})` };
  }
  return { valid: true, reason: "OK", normalizedUrl: parsed.toString() };
}

const VALID_DOI_RE = /^10\.\d{4,9}\/[-._;()/:A-Za-z0-9]+$/;

export function validateDoiReference(doi: string): { valid: boolean; reason: string } {
  const cleaned = String(doi ?? "").trim().replace(/^https?:\/\/doi\.org\//i, "");
  if (!VALID_DOI_RE.test(cleaned)) {
    return { valid: false, reason: "Malformed DOI format" };
  }
  if (/^10\.(?:0000|1234|9999)\//i.test(cleaned) || /fake|placeholder|example/i.test(cleaned)) {
    return { valid: false, reason: "Placeholder/fabricated DOI pattern rejected" };
  }
  return { valid: true, reason: "Valid DOI syntax" };
}

export type PrivilegedOperation =
  | "FILE_DELETE"
  | "SECURITY_CONFIG_CHANGE"
  | "SHELL_EXEC"
  | "DEPLOY"
  | "PUBLISH"
  | "CREDENTIAL_CHANGE"
  | "BYPASS_SCIENTIFIC_QC"
  | "BYPASS_VIDEO_QC";

/**
 * Deterministic security barrier: LLM outputs and retrieved research sources
 * NEVER hold execution authority for privileged operations.
 */
export function assertDeterministicPrivilegedAuth(input: {
  operation: PrivilegedOperation;
  actorType: "human_admin" | "human_owner" | "llm_output" | "untrusted_research" | "agent_artifact";
  explicitHumanAuthorization?: boolean;
}): { allowed: boolean; reason: string } {
  if (
    input.actorType === "llm_output" ||
    input.actorType === "untrusted_research" ||
    input.actorType === "agent_artifact"
  ) {
    return {
      allowed: false,
      reason: `PRIVILEGED_OP_BLOCKED: ${input.actorType} cannot authorize ${input.operation}`,
    };
  }
  if (input.operation === "BYPASS_SCIENTIFIC_QC" || input.operation === "BYPASS_VIDEO_QC") {
    return {
      allowed: false,
      reason: `POLICY_INVARIANT_BLOCKED: ${input.operation} is non-negotiably prohibited`,
    };
  }
  if (input.actorType !== "human_admin" || !input.explicitHumanAuthorization) {
    return {
      allowed: false,
      reason: `ADMIN_AUTHORIZATION_REQUIRED for ${input.operation}`,
    };
  }
  return { allowed: true, reason: "Authorized by explicit human_admin policy check" };
}

// ── 7. Workflow & Resource Abuse Protection (Phase H) ──────────────────────

export interface M610AbuseLimits {
  maxActiveJobs: number;
  maxQueuedJobs: number;
  maxWorkflowDepth: number;
  maxDagNodes: number;
  maxParallelWorkers: number;
  maxRetries: number;
  minRenderDurationSec: number;
  maxRenderDurationSec: number;
  maxTopicLength: number;
  maxBatchJobs: number;
  maxArtifactSizeBytes: number;
  maxUploadSizeBytes: number;
  maxSubprocessTimeoutMs: number;
}

function readPositiveIntEnv(name: string, fallback: number): number {
  const raw = process.env[name];
  if (!raw) return fallback;
  const n = Number(raw);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : fallback;
}

export function getM610AbuseLimits(): M610AbuseLimits {
  return {
    maxActiveJobs: readPositiveIntEnv("M610_MAX_ACTIVE_JOBS", 8),
    maxQueuedJobs: readPositiveIntEnv("M610_MAX_QUEUED_JOBS", 32),
    maxWorkflowDepth: readPositiveIntEnv("M610_MAX_WORKFLOW_DEPTH", 12),
    maxDagNodes: readPositiveIntEnv("M610_MAX_DAG_NODES", 40),
    maxParallelWorkers: readPositiveIntEnv("M610_MAX_PARALLEL_WORKERS", 4),
    maxRetries: readPositiveIntEnv("M610_MAX_RETRIES", 5),
    minRenderDurationSec: readPositiveIntEnv("M610_MIN_DURATION_SEC", 15),
    maxRenderDurationSec: readPositiveIntEnv("M610_MAX_DURATION_SEC", 180),
    maxTopicLength: readPositiveIntEnv("M610_MAX_TOPIC_LENGTH", 240),
    maxBatchJobs: readPositiveIntEnv("M610_MAX_BATCH_JOBS", 12),
    maxArtifactSizeBytes: readPositiveIntEnv("M610_MAX_ARTIFACT_BYTES", 250 * 1024 * 1024),
    maxUploadSizeBytes: readPositiveIntEnv("M610_MAX_UPLOAD_BYTES", 25 * 1024 * 1024),
    maxSubprocessTimeoutMs: readPositiveIntEnv("M610_MAX_SUBPROCESS_TIMEOUT_MS", 180_000),
  };
}

export interface AbuseCheckResult {
  allowed: boolean;
  code?: "VALIDATION_ERROR" | "RESOURCE_UNAVAILABLE" | "WORKFLOW_INVALID";
  reason?: string;
}

export function validateCreateRequestAbuseLimits(
  body: Record<string, unknown>,
  activeJobCount: number,
  queuedJobCount: number,
  limits: M610AbuseLimits = getM610AbuseLimits()
): AbuseCheckResult {
  const topic = typeof body.topic === "string" ? body.topic.trim() : "";
  if (topic.length > limits.maxTopicLength) {
    return {
      allowed: false,
      code: "VALIDATION_ERROR",
      reason: `Topic exceeds maximum allowed length (${topic.length} > ${limits.maxTopicLength})`,
    };
  }
  const dur = body.duration_sec ?? body.duration;
  if (typeof dur === "number") {
    if (!Number.isFinite(dur) || dur < limits.minRenderDurationSec || dur > limits.maxRenderDurationSec) {
      return {
        allowed: false,
        code: "VALIDATION_ERROR",
        reason: `Requested duration ${dur}s outside safe bounds [${limits.minRenderDurationSec}s, ${limits.maxRenderDurationSec}s]`,
      };
    }
  }
  if (activeJobCount >= limits.maxActiveJobs) {
    return {
      allowed: false,
      code: "RESOURCE_UNAVAILABLE",
      reason: `Active job limit reached (${activeJobCount}/${limits.maxActiveJobs})`,
    };
  }
  if (queuedJobCount >= limits.maxQueuedJobs) {
    return {
      allowed: false,
      code: "RESOURCE_UNAVAILABLE",
      reason: `Queued job limit reached (${queuedJobCount}/${limits.maxQueuedJobs})`,
    };
  }
  return { allowed: true };
}

export function validateBatchAbuseLimits(
  jobs: unknown[],
  limits: M610AbuseLimits = getM610AbuseLimits()
): AbuseCheckResult {
  if (!Array.isArray(jobs) || jobs.length === 0) {
    return { allowed: false, code: "VALIDATION_ERROR", reason: "Batch must contain at least 1 job" };
  }
  if (jobs.length > limits.maxBatchJobs) {
    return {
      allowed: false,
      code: "VALIDATION_ERROR",
      reason: `Batch size ${jobs.length} exceeds M6.10 maximum (${limits.maxBatchJobs})`,
    };
  }
  return { allowed: true };
}

export interface SimpleDagNode {
  id: string;
  depends_on?: string[];
  max_retries?: number;
}

/**
 * Enforce workflow DAG safety bounds: node count, retry bounds, cycle detection,
 * and maximum DAG depth (preventing infinite loops and recursive subworkflow abuse).
 */
export function validateWorkflowDagAbuseLimits(
  nodes: SimpleDagNode[],
  limits: M610AbuseLimits = getM610AbuseLimits()
): AbuseCheckResult {
  if (!Array.isArray(nodes) || nodes.length === 0) {
    return { allowed: false, code: "WORKFLOW_INVALID", reason: "Workflow DAG has no nodes" };
  }
  if (nodes.length > limits.maxDagNodes) {
    return {
      allowed: false,
      code: "WORKFLOW_INVALID",
      reason: `Workflow DAG node count (${nodes.length}) exceeds limit (${limits.maxDagNodes})`,
    };
  }

  const byId = new Map<string, SimpleDagNode>();
  for (const n of nodes) {
    if (!n.id || typeof n.id !== "string") {
      return { allowed: false, code: "WORKFLOW_INVALID", reason: "Workflow node missing valid id" };
    }
    if (byId.has(n.id)) {
      return { allowed: false, code: "WORKFLOW_INVALID", reason: `Duplicate workflow node id: ${n.id}` };
    }
    if (typeof n.max_retries === "number" && n.max_retries > limits.maxRetries) {
      return {
        allowed: false,
        code: "WORKFLOW_INVALID",
        reason: `Node ${n.id} max_retries (${n.max_retries}) exceeds limit (${limits.maxRetries})`,
      };
    }
    byId.set(n.id, n);
  }

  // DFS cycle detection + longest path (depth) calculation
  const state = new Map<string, 0 | 1 | 2>(); // 0=unvisited, 1=visiting, 2=done
  const depthMemo = new Map<string, number>();

  const visit = (id: string): number => {
    const st = state.get(id) ?? 0;
    if (st === 1) throw new Error(`Cycle detected involving workflow node: ${id}`);
    if (st === 2) return depthMemo.get(id) ?? 1;
    state.set(id, 1);
    const node = byId.get(id);
    let maxParentDepth = 0;
    for (const dep of node?.depends_on ?? []) {
      if (!byId.has(dep)) {
        throw new Error(`Node ${id} depends on unknown node: ${dep}`);
      }
      const d = visit(dep);
      if (d > maxParentDepth) maxParentDepth = d;
    }
    const myDepth = maxParentDepth + 1;
    state.set(id, 2);
    depthMemo.set(id, myDepth);
    return myDepth;
  };

  try {
    let maxDepth = 0;
    for (const id of byId.keys()) {
      const d = visit(id);
      if (d > maxDepth) maxDepth = d;
    }
    if (maxDepth > limits.maxWorkflowDepth) {
      return {
        allowed: false,
        code: "WORKFLOW_INVALID",
        reason: `Workflow DAG depth (${maxDepth}) exceeds limit (${limits.maxWorkflowDepth})`,
      };
    }
  } catch (e) {
    return {
      allowed: false,
      code: "WORKFLOW_INVALID",
      reason: e instanceof Error ? e.message : String(e),
    };
  }

  return { allowed: true };
}
