# M6.10 — Authorization & Cross-User Isolation Report (Phase C)

**Audit & Verification Date:** 2026-12-10  
**Isolated Test Identities:** `m610-user-a` (`owner`), `m610-user-b` (`owner`), `m610-viewer` (`viewer`), `m610-admin` (`admin`), plus live `m610-live-user-a`, `m610-live-user-b`, `m610-live-viewer`.

## 1. Vulnerability Found & Remediated (SEC-001 — HIGH)
- **Before M6.10**: `/api/v1/observability/(overview|metrics|traces|logs|workers|incidents|recovery)` and `/api/v1/overview` returned telemetry records across all jobs for non-admin callers.
- **Fix Applied (`server/src/m69/router.ts`, `server/src/m610/securityGuards.ts`)**:
  - Added `buildJobOwnershipScope()`, `authorizeObservabilityJobFilter()`, and `filterRecordsForUserScope()`.
  - Non-admin queries with `?jobId=<foreign_job>` or `?traceId=<foreign_trace>` return **`403 PERMISSION_DENIED`**.
  - Unfiltered lists strip any record referencing a job owned by another user while retaining system-level records (`job_id === null`).
  - Restricted `POST /api/v1/observability/incidents/:id/transition` strictly to `admin` role (`403 PERMISSION_DENIED` for `owner` and `viewer`).

## 2. Verification of All 7 Mandatory Cross-User Checks
| # | Mandatory Check | Unit Evidence (`m610.test.ts`) | Live HTTP Evidence (All 5 E2E Jobs) | Status |
|---|---|---|---|---|
| 1 | User A cannot access User B's job | `GET /api/v1/jobs/<B>` → `403`, absent from list | `m610-live-user-b` on all 5 User A jobs → **403** (5/5) | **VERIFIED** |
| 2 | User A cannot inspect User B's workflow | `authorizeM6JobAccess` + `m69.test.ts` → `403` | Filtered out of `/api/v1/workflows/executions` & `/overview` | **VERIFIED** |
| 3 | User A cannot download User B's artifact/video | `GET /api/v1/artifacts/<B>/download` → `403` | `GET /api/v1/jobs/<A>/video` as User B → **403** (5/5) | **VERIFIED** |
| 4 | User A cannot inspect User B's private logs/traces | `GET /observability/(logs\|traces)` → `403` on `?jobId`/`?traceId`, filtered from list | `GET /observability/(logs\|traces)?jobId=<A>` as User B → **403** (5/5) | **VERIFIED** |
| 5 | User A cannot cancel or retry User B's job | `POST /jobs/<B>/(cancel\|retry)` → `403` | Enforced in `m671.cancelJob` / `m671.retryJob` | **VERIFIED** |
| 6 | Unauthorized users cannot perform admin actions | `owner` & `viewer` on incident transition → `403`; `viewer` on `POST /jobs` → `403` | `m610-live-viewer` on `POST /api/v1/jobs` → **403** | **VERIFIED** |
| 7 | Expired/revoked sessions cannot mutate resources | Expired JWT → `401`; logged-out JWT → `401` | Live logout revocation → **401** | **VERIFIED** |

## 3. Multi-Tenancy Scope Honesty
- The platform implements **per-user ownership isolation** (`owner_id === user.id || role === "admin"`) with 3 roles (`admin`, `owner`, `viewer`). Enterprise multi-organization tenant isolation (SSO/SAML/org-level RLS) is **NOT implemented** and is NOT claimed.
