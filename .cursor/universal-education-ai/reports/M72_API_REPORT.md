# M7.2 Research Intelligence API Report

- **Milestone:** M7.2 — Deep Research Intelligence Engine
- **Router:** `C:/Project/video/server/src/m69/router.ts` (Section `3c. M7.2 Deep Research Intelligence Engine API`)
- **OpenAPI Catalog:** `C:/Project/video/server/src/m69/openapi.ts` (16 new `/api/v1/research/*` entries; zero phantom routes)

## 1. Implemented Endpoints (All JWT-Authenticated, RBAC-Enforced)

| Method | Path | Roles | Idempotent | Live Verified |
|---|---|---|---|---|
| `GET` | `/api/v1/research/providers` | `admin`, `owner`, `viewer` | — | HTTP 200 (7 providers) |
| `POST` | `/api/v1/research/plan` | `admin`, `owner`, `viewer` | — | Unit + router verified |
| `POST` | `/api/v1/research/search` | `admin`, `owner`, `viewer` | — | Live provider adapter verified |
| `POST` | `/api/v1/research/retrieve` | `admin`, `owner` | — | SSRF + path containment verified |
| `POST` | `/api/v1/research/runs` | `admin`, `owner` (403 viewer) | Yes (`Idempotency-Key`) | HTTP 201 × 6 live experiments |
| `GET` | `/api/v1/research/runs` | `admin`, `owner`, `viewer` (owner-scoped) | — | Paginated |
| `GET` | `/api/v1/research/runs/:id` | Owner/Admin (`403` cross-user) | — | Unit + cross-user 403 verified |
| `GET` | `/api/v1/research/runs/:id/plan` | Owner/Admin | — | HTTP 200 live (Exp A) |
| `GET` | `/api/v1/research/runs/:id/sources` | Owner/Admin | — | HTTP 200 live (Exp A) |
| `GET` | `/api/v1/research/runs/:id/evidence` | Owner/Admin | — | HTTP 200 live (Exp A) |
| `GET` | `/api/v1/research/runs/:id/claims` | Owner/Admin | — | HTTP 200 live (Exp A) |
| `GET` | `/api/v1/research/runs/:id/contradictions` | Owner/Admin | — | HTTP 200 live (Exp A) |
| `GET` | `/api/v1/research/runs/:id/compare` | Owner/Admin | — | HTTP 200 live (Exp A) |
| `GET` | `/api/v1/research/runs/:id/gaps` | Owner/Admin | — | HTTP 200 live (Exp A) |
| `GET` | `/api/v1/research/runs/:id/synthesis` | Owner/Admin | — | HTTP 200 live (Exp A) |
| `POST` | `/api/v1/research/runs/:id/sources/:sourceId/annotate` | Owner/Admin (`403` viewer) | Append-only | HTTP 200 live (Exp A) |

## 2. Security & Auth Verification

Verified in `server/src/m72/m72.test.ts` Test 9 & Test 10:
- Unauthenticated request → `401 AUTHENTICATION_REQUIRED`.
- Viewer mutation (`POST /api/v1/research/runs` with `persist: true`) → `403 PERMISSION_DENIED`.
- Cross-owner inspection (`GET /api/v1/research/runs/:id` by another owner) → `403 PERMISSION_DENIED`.
- Idempotency key replay returns the identical `research_run_id` without duplicating records.
- Non-destructive source annotation never mutates `content_hash` or immutable retrieved text.
