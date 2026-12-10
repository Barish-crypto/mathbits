/**
 * M6.9 Modular Sub-Router Contracts & Shared Context.
 *
 * Every domain sub-router under `m69/routes/` receives the same normalized
 * `M69RouteContext` and returns `true` when it handles the request, or `false`
 * to pass through to the next domain sub-router.
 */
import type { IncomingMessage, ServerResponse } from "node:http";
import type { DatabaseSync } from "node:sqlite";
import type { AuthUser } from "../../security/authMiddleware.js";
import type { JobOwnershipScope } from "../../m610/securityGuards.js";
import type {
  M69ErrorCode,
  M69VerificationMatrix,
  paginateSlice,
} from "../contracts.js";
import type { getSharedM69RealtimeBus } from "../realtimeBus.js";

export interface M69ApiRequest {
  method: string;
  path: string;
  body?: unknown;
  query?: Record<string, string | undefined>;
  headers?: Record<string, string | string[] | undefined>;
  user?: AuthUser;
  rawReq?: IncomingMessage;
  rawRes?: ServerResponse;
}

export interface M69ApiResponse {
  status: (code: number) => M69ApiResponse;
  json: (data: unknown) => void;
  sendFile?: (filePath: string, contentType?: string) => void;
  setHeader?: (name: string, value: string) => void;
}

export type M69SendOk = <T>(
  data: T,
  opts?: { status?: number; pagination?: ReturnType<typeof paginateSlice>["pagination"] }
) => void;

export type M69SendErr = (
  code: M69ErrorCode,
  message: string,
  details?: Record<string, unknown>,
  explicitStatus?: number
) => void;

export interface M69RouteContext {
  db: DatabaseSync;
  req: M69ApiRequest;
  res: M69ApiResponse;
  path: string;
  method: string;
  user: AuthUser;
  query: Record<string, string | undefined>;
  bus: ReturnType<typeof getSharedM69RealtimeBus>;
  requestId: string;
  correlationId: string;
  sendOk: M69SendOk;
  sendErr: M69SendErr;
  loadOwnershipScope: () => Promise<JobOwnershipScope>;
}

export type M69SubRouterHandler = (ctx: M69RouteContext) => Promise<boolean>;

export interface M69SubRouterModule {
  readonly id: string;
  readonly domain: string;
  readonly handler: M69SubRouterHandler;
}

export function deriveVerificationMatrix(artifact: {
  integrity_status?: string;
  validation_status?: string;
  approval_status?: string;
}): M69VerificationMatrix {
  const integrityVerified = artifact.integrity_status === "VERIFIED";
  const valRaw = String(artifact.validation_status ?? "NOT_VERIFIED").toUpperCase();
  const scientificallyValidated: M69VerificationMatrix["scientifically_validated"] =
    valRaw === "VERIFIED" || valRaw === "VALIDATED" || valRaw === "PASSED" || valRaw === "SCIENTIFICALLY_VERIFIED"
      ? "VERIFIED"
      : valRaw === "PARTIAL" || valRaw === "PARTIALLY_VERIFIED"
        ? "PARTIAL"
        : valRaw === "FAILED" || valRaw === "BLOCKED" || valRaw === "INVALID" || valRaw === "DISPUTED"
          ? "BLOCKED"
          : "NOT_VERIFIED";
  const appRaw = String(artifact.approval_status ?? "NOT_REVIEWED").toUpperCase();
  const humanApproved: M69VerificationMatrix["human_approved"] =
    appRaw === "APPROVED"
      ? "APPROVED"
      : appRaw === "REJECTED"
        ? "REJECTED"
        : "NOT_REVIEWED";
  return {
    registered: true,
    integrity_verified: integrityVerified,
    scientifically_validated: scientificallyValidated,
    human_approved: humanApproved,
  };
}

export function requireMutatorRole(
  user: AuthUser,
  action: string,
  sendErr: M69SendErr
): boolean {
  if (user.role === "viewer") {
    sendErr("PERMISSION_DENIED", `Viewer role cannot perform mutation: ${action}`, {
      role: user.role,
      action,
    });
    return false;
  }
  return true;
}

export function mapHttpStatusToErrorCode(status: number, message = ""): M69ErrorCode {
  const m = message.toLowerCase();
  if (status === 401) return "AUTHENTICATION_REQUIRED";
  if (status === 403) return "PERMISSION_DENIED";
  if (status === 404) return "RESOURCE_NOT_FOUND";
  if (status === 429) return "RATE_LIMITED";
  if (status === 503) return "RESOURCE_UNAVAILABLE";
  if (status === 409) {
    if (m.includes("idempoten")) return "IDEMPOTENCY_CONFLICT";
    if (m.includes("cancel")) return "JOB_NOT_CANCELLABLE";
    return "RESOURCE_CONFLICT";
  }
  if (status === 422) {
    if (m.includes("integrity") || m.includes("sha256")) return "ARTIFACT_INTEGRITY_FAILURE";
    if (m.includes("scientific") || m.includes("claim")) return "SCIENTIFIC_VALIDATION_BLOCKED";
    return "VALIDATION_ERROR";
  }
  if (status === 400) {
    if (m.includes("workflow")) return "WORKFLOW_INVALID";
    return "VALIDATION_ERROR";
  }
  return "INTERNAL_ERROR";
}
