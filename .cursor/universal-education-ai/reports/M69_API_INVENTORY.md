# M6.9 — Complete Existing API Inventory (Phase A)

Audited source: `C:/Project/video/server/src/api/routes.ts` (226 route match statements) and `C:/Project/video/server/src/index.ts`.

## 1. Security & Transport Middleware (`server/src/index.ts`)
- **HTTP Transport**: Native `node:http` `createServer(handler)`, body cap `MAX_BODY_BYTES` (default 2,000,000 bytes), JSON parse with HTTP 400 on malformed JSON.
- **AuthN**: `requireAuth` (JWT HS256 Bearer) enabled by default (`AUTH_REQUIRED=true`) on all routes except `/health`, `POST /api/auth/token`, and `GET /oauth/callback`.
- **Rate Limiting**: `apiLimiter` (60 req/min per IP) globally except `/health`.
- **File Streaming**: `sendFile(filePath, contentType)` streams via `fs.createReadStream(filePath).pipe(res)` (never buffers MP4 into memory).
- **Security Headers**: Strict CORS (`http://127.0.0.1:3002` default), `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`, `CSP: default-src 'none'`.

## 2. Existing Route Groups by Domain

| Domain | Existing Routes | AuthN / AuthZ | Persistence | Calling Service | Actual Status |
|---|---|---|---|---|---|
| **Auth & Health** | `GET /health`, `POST /api/auth/token` | Public allowlist; JWT mint | Stateless / SQLite users | `security/jwt.ts` | IMPLEMENTED |
| **Unified Create (M6.7.1)** | `GET /api/create/capabilities`, `POST /api/create/plan`, `GET/POST /api/create/jobs`, `GET /api/create/jobs/:id`, `POST /api/create/jobs/:id/action`, `GET /api/create/jobs/:id/(video\|download)` | JWT + Owner/Admin (`viewer` 403 on submit/action; cross-owner 403) | SQLite `m671_create_jobs` + M6.1–M6.8 | `getSharedM671Service()` | IMPLEMENTED (non-enveloped) |
| **M6.1 Job Control & OS** | `GET /api/m6/status`, `GET /api/m6/templates`, `POST /api/m6/recovery/sweep`, `GET /api/m6/artifacts`, `GET/POST /api/m6/jobs`, `GET/POST /api/m6/jobs/:id/(action\|video)` | JWT + Owner/Admin (`viewer` 403 on mutations) | `outputs/m6/` JSON + SQLite | `M6KnowledgeToVideoOS` | IMPLEMENTED |
| **M6.2 Workflows** | `GET /api/m6/workflows/templates`, `GET /api/m6/workflows/definitions/:id`, `POST /api/m6/workflows/validate`, `GET/POST /api/m6/workflows/executions`, `GET/POST /api/m6/workflows/executions/:id/(action\|history\|nodes/:nodeId)` | JWT + `viewer` 403 on mutations | `outputs/m6/workflows/` | `getSharedM62WorkflowRuntime()` | IMPLEMENTED |
| **M6.4 Artifact Registry** | `GET/POST /api/m6/registry/artifacts`, `GET/POST /api/m6/registry/artifacts/:id/(versions\|verify\|dependencies\|download\|action)` | JWT + ownership + path traversal guard | SQLite `m64_*` + CAS blobs | `getSharedM64Registry()` | IMPLEMENTED |
| **M6.5 Knowledge Traceability** | `GET /api/m6/traceability/overview`, `POST /api/m6/traceability/claims`, `GET/POST /api/m6/traceability/claims/:id/(version)`, `GET /api/m6/traceability/jobs/:id` | JWT + `authorizeJobRead()` | SQLite `m65_*` | `getSharedM65Engine()` | IMPLEMENTED |
| **M6.6 Multi-Job & Batches** | `GET /api/m6/multijob/overview`, `POST /api/m6/multijob/jobs`, `POST /api/m6/multijob/batches`, `GET/POST /api/m6/multijob/batches/:id/(action)`, `GET/POST /api/m6/multijob/jobs/:id/(action)` | JWT + `viewer` 403 | SQLite `m66_*` | `getSharedM66Engine()` | IMPLEMENTED |
| **M6.7 Template Engine** | `GET /api/m6/templates/v2/overview`, `POST /api/m6/templates/v2/plan`, `GET/POST /api/m6/templates/v2/:id/(version\|recommendations)` | JWT + `viewer` 403 | SQLite `m67_*` | `getSharedM67Engine()` | IMPLEMENTED |
| **M6.8 Observability & Recovery** | `GET /api/m6/observability/(overview\|health\|metrics\|traces\|logs\|incidents\|recovery\|jobs/:id)`, `POST /api/m6/observability/incidents/:id/transition` | JWT + `viewer` 403 on transition + owner check on `jobs/:id` | SQLite `m68_*` + JSONL logs | `getSharedM68Service()` | IMPLEMENTED |
| **M4.3 / M4.5 / M5 Direct** | `/api/m43/*`, `/api/m45/*`, `/api/m5/*` | JWT + `viewer` 403 | SQLite + `outputs/` | M4.3 / M4.5 / M5 engines | IMPLEMENTED (legacy/specialist) |
| **Legacy Video / Ops / Labs** | `/api/jobs/*`, `/api/stats`, `/api/ops/*`, `/api/pipeline/free-produce`, `/api/render-jobs`, `/api/qa-runs`, `/api/virtual-studio/*`, `/api/knowledge/*`, etc. | JWT | SQLite `video_jobs` + `outputs/` | Legacy routers | IMPLEMENTED (compatibility kept) |

## 3. Identified API Gaps for M6.9
- Missing `/api/v1/*` unified versioned namespace with consistent `{ success, data, meta }` / `{ success: false, error: { code, message, details }, meta }` envelopes and 14 stable error codes.
- Missing `GET /api/v1/events/stream` (SSE) + `GET /api/v1/events` (polling fallback) with ownership filtering, heartbeats, and `Last-Event-ID` replay.
- Missing `GET /api/v1/openapi.json` self-documenting contract manifest.
- Missing unified `/api/v1/scheduler` & `/api/v1/analytics` endpoints aggregating M6.3 + M6.6 + M6.8.
- Missing unified `/api/v1/knowledge/*` (sources, evidence, claims, contradictions, relations, job timecode provenance) and `/api/v1/artifacts/:id/(lineage|qc)` facade routes.
- Missing consistent pagination (`limit`, `offset`, `total`, `hasMore`) across jobs, artifacts, logs, traces, incidents, and recovery endpoints.
