/**
 * M6.9 — Unified API v1 Contracts, Envelopes, Error Taxonomy & Versioning.
 *
 * All /api/v1/* responses use standard envelopes:
 *   Success: { success: true, data, meta: { requestId, correlationId, timestamp, apiVersion, schemaVersion, pagination? } }
 *   Error:   { success: false, error: { code, message, details }, meta: { requestId, correlationId, timestamp, apiVersion, schemaVersion } }
 *
 * Security invariants:
 * - Never expose raw stack traces or secret paths to clients.
 * - Never conflate REGISTERED / INTEGRITY_VERIFIED / SCIENTIFICALLY_VALIDATED / HUMAN_APPROVED.
 */
import { randomUUID } from "node:crypto";

export const M69_API_VERSION = "v1" as const;
export const M69_SCHEMA_VERSION = "1.0.0" as const;

export const M69_ERROR_CODES = [
  "VALIDATION_ERROR",
  "AUTHENTICATION_REQUIRED",
  "PERMISSION_DENIED",
  "RESOURCE_NOT_FOUND",
  "RESOURCE_CONFLICT",
  "IDEMPOTENCY_CONFLICT",
  "TOPIC_POOL_EXHAUSTED",
  "CONFLICT",
  "RATE_LIMITED",
  "RESOURCE_UNAVAILABLE",
  "WORKFLOW_INVALID",
  "JOB_NOT_CANCELLABLE",
  "ARTIFACT_INTEGRITY_FAILURE",
  "SCIENTIFIC_VALIDATION_BLOCKED",
  "INTERNAL_ERROR",
  "DEPENDENCY_UNAVAILABLE",
] as const;

export type M69ErrorCode = (typeof M69_ERROR_CODES)[number];

export interface M69PaginationMeta {
  total: number;
  limit: number;
  offset: number;
  returned: number;
  hasMore: boolean;
}

export interface M69ResponseMeta {
  requestId: string;
  correlationId: string;
  timestamp: string;
  apiVersion: typeof M69_API_VERSION;
  schemaVersion: typeof M69_SCHEMA_VERSION;
  pagination?: M69PaginationMeta;
  deprecated?: boolean;
  sunset?: string;
}

export interface ApiSuccessEnvelope<T = unknown> {
  success: true;
  data: T;
  meta: M69ResponseMeta;
}

export interface ApiErrorEnvelope {
  success: false;
  error: {
    code: M69ErrorCode;
    message: string;
    details: Record<string, unknown>;
  };
  meta: M69ResponseMeta;
}

export type M69ProductionOutcomeState =
  | "ACCEPTED"
  | "RUNNING"
  | "COMPLETED"
  | "FAILED"
  | "BLOCKED"
  | "PARTIAL";

export interface M69VerificationMatrix {
  registered: boolean;
  integrity_verified: boolean;
  scientifically_validated: "VERIFIED" | "PARTIAL" | "BLOCKED" | "NOT_VERIFIED";
  human_approved: "APPROVED" | "REJECTED" | "NOT_REVIEWED";
}

export function extractHeader(
  headers: Record<string, string | string[] | undefined> | undefined,
  name: string
): string | undefined {
  if (!headers) return undefined;
  const target = name.toLowerCase();
  for (const [k, v] of Object.entries(headers)) {
    if (k.toLowerCase() === target) {
      if (Array.isArray(v)) return v[0]?.trim() || undefined;
      if (typeof v === "string" && v.trim()) return v.trim();
    }
  }
  return undefined;
}

export function buildMeta(opts?: {
  requestId?: string;
  correlationId?: string;
  pagination?: M69PaginationMeta;
  deprecated?: boolean;
  sunset?: string;
}): M69ResponseMeta {
  const requestId = opts?.requestId || `req-${randomUUID().slice(0, 12)}`;
  const correlationId = opts?.correlationId || requestId;
  return {
    requestId,
    correlationId,
    timestamp: new Date().toISOString(),
    apiVersion: M69_API_VERSION,
    schemaVersion: M69_SCHEMA_VERSION,
    ...(opts?.pagination ? { pagination: opts.pagination } : {}),
    ...(opts?.deprecated ? { deprecated: true } : {}),
    ...(opts?.sunset ? { sunset: opts.sunset } : {}),
  };
}

export function okEnvelope<T>(
  data: T,
  metaOpts?: Parameters<typeof buildMeta>[0]
): ApiSuccessEnvelope<T> {
  return {
    success: true,
    data,
    meta: buildMeta(metaOpts),
  };
}

export function errEnvelope(
  code: M69ErrorCode,
  message: string,
  details?: Record<string, unknown>,
  metaOpts?: Parameters<typeof buildMeta>[0]
): ApiErrorEnvelope {
  // Never leak raw stack traces or secret values in API errors
  const safeDetails: Record<string, unknown> = {};
  if (details) {
    for (const [k, v] of Object.entries(details)) {
      if (/stack|secret|token|password|key/i.test(k)) continue;
      safeDetails[k] = v;
    }
  }
  const cleanMessage = String(message || "Request failed")
    .split("\n")[0]!
    .slice(0, 400);
  return {
    success: false,
    error: {
      code,
      message: cleanMessage,
      details: safeDetails,
    },
    meta: buildMeta(metaOpts),
  };
}

export function httpStatusForErrorCode(code: M69ErrorCode): number {
  switch (code) {
    case "VALIDATION_ERROR":
    case "WORKFLOW_INVALID":
      return 400;
    case "AUTHENTICATION_REQUIRED":
      return 401;
    case "PERMISSION_DENIED":
      return 403;
    case "RESOURCE_NOT_FOUND":
      return 404;
    case "RESOURCE_CONFLICT":
    case "IDEMPOTENCY_CONFLICT":
    case "TOPIC_POOL_EXHAUSTED":
    case "CONFLICT":
    case "JOB_NOT_CANCELLABLE":
      return 409;
    case "ARTIFACT_INTEGRITY_FAILURE":
    case "SCIENTIFIC_VALIDATION_BLOCKED":
      return 422;
    case "RATE_LIMITED":
      return 429;
    case "RESOURCE_UNAVAILABLE":
    case "DEPENDENCY_UNAVAILABLE":
      return 503;
    case "INTERNAL_ERROR":
    default:
      return 500;
  }
}

export function parseBoundedPagination(
  query: Record<string, string | undefined> | undefined,
  defaults?: { limit?: number; maxLimit?: number }
): { limit: number; offset: number } {
  const defaultLimit = defaults?.limit ?? 25;
  const maxLimit = defaults?.maxLimit ?? 100;
  const rawLimit = Number(query?.limit);
  const rawOffset = Number(query?.offset);
  const limit =
    Number.isFinite(rawLimit) && rawLimit > 0
      ? Math.min(Math.floor(rawLimit), maxLimit)
      : defaultLimit;
  const offset =
    Number.isFinite(rawOffset) && rawOffset >= 0 ? Math.floor(rawOffset) : 0;
  return { limit, offset };
}

export function paginateSlice<T>(
  items: T[],
  limit: number,
  offset: number
): { items: T[]; pagination: M69PaginationMeta } {
  const total = items.length;
  const sliced = items.slice(offset, offset + limit);
  return {
    items: sliced,
    pagination: {
      total,
      limit,
      offset,
      returned: sliced.length,
      hasMore: offset + sliced.length < total,
    },
  };
}

export function mapCreateJobStatusToOutcome(status: string): M69ProductionOutcomeState {
  const s = String(status || "").toUpperCase();
  if (s === "COMPLETED") return "COMPLETED";
  if (s === "FAILED" || s === "CANCELLED") return "FAILED";
  if (s === "BLOCKED") return "BLOCKED";
  if (s === "PARTIAL") return "PARTIAL";
  if (s === "QUEUED" || s === "ACCEPTED" || s === "VALIDATED" || s === "PAUSED") return "ACCEPTED";
  return "RUNNING";
}
