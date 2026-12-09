# M6.9 — Unified API & Operations Dashboard Architecture Decision Record (ADR)

## Decision Summary
Implement **M6.9 — Universal API (`v1`) & Unified Operations Dashboard** as a clean, non-duplicating platform facade (`server/src/m69/`) and unified frontend experience (`dashboard/src/components/M69UnifiedOpsDashboard.tsx` + `dashboard/src/components/M69UnifiedJobDetail.tsx`), preserving 100% backward compatibility with all M1–M6.8 routes and tests.

## 1. Backend Architecture (`server/src/m69/`)
Zero new web frameworks (continues using existing native `node:http` + `apiRouter`):
1. `server/src/m69/contracts.ts`:
   - Standard `ApiSuccessEnvelope<T>` & `ApiErrorEnvelope` with `{ requestId, correlationId, timestamp, apiVersion: "v1" }` and pagination metadata `{ total, limit, offset, hasMore }`.
   - Stable 14-code `M69ErrorCode` taxonomy (`VALIDATION_ERROR`, `AUTHENTICATION_REQUIRED`, `PERMISSION_DENIED`, `RESOURCE_NOT_FOUND`, `RESOURCE_CONFLICT`, `IDEMPOTENCY_CONFLICT`, `RATE_LIMITED`, `RESOURCE_UNAVAILABLE`, `WORKFLOW_INVALID`, `JOB_NOT_CANCELLABLE`, `ARTIFACT_INTEGRITY_FAILURE`, `SCIENTIFIC_VALIDATION_BLOCKED`, `INTERNAL_ERROR`, `DEPENDENCY_UNAVAILABLE`).
   - Safe error sanitizer (never exposes stack traces to clients).
2. `server/src/m69/realtimeBus.ts`:
   - `M69RealtimeEventBus` supporting all 19 canonical event types (`JOB_CREATED`, `JOB_STAGE_CHANGED`, `JOB_PROGRESS_UPDATED`, `JOB_PAUSED`, `JOB_RESUMED`, `JOB_CANCELLED`, `JOB_COMPLETED`, `JOB_FAILED`, `WORKFLOW_NODE_STARTED`, `WORKFLOW_NODE_COMPLETED`, `WORKER_HEALTH_CHANGED`, `RESOURCE_PRESSURE_CHANGED`, `INCIDENT_CREATED`, `INCIDENT_UPDATED`, `RECOVERY_STARTED`, `RECOVERY_COMPLETED`, `ARTIFACT_REGISTERED`, `ARTIFACT_VERIFIED`, `QC_COMPLETED`).
   - Bounded ring buffer (500 events), monotonic sequence IDs (`ev-...`), `Last-Event-ID` replay, ownership filtering (`ownerId` / `admin` sees all), 15s SSE heartbeats, bounded subscriber cap & backpressure drop protection, and clean disconnect teardown.
3. `server/src/m69/openapi.ts`:
   - Accurate OpenAPI 3.1.0 JSON specification generated directly from the implemented `/api/v1/*` routes (`GET /api/v1/openapi.json`) — zero undocumented or phantom routes.
4. `server/src/m69/router.ts`:
   - Unified `/api/v1/*` handler delegated from `server/src/api/routes.ts` (before legacy routes), covering:
     - **Meta/Docs**: `GET /api/v1`, `GET /api/v1/openapi.json`
     - **Create & Jobs (Phase D)**: `GET /api/v1/create/capabilities`, `POST /api/v1/create/plan`, `POST /api/v1/jobs`, `GET /api/v1/jobs`, `GET /api/v1/jobs/:id`, `GET /api/v1/jobs/:id/events`, `GET /api/v1/jobs/:id/production`, `POST /api/v1/jobs/:id/(pause|resume|cancel|retry)`, `GET /api/v1/jobs/:id/(video|download)`
     - **Batches (Phase D)**: `GET/POST /api/v1/batches`, `GET /api/v1/batches/:id`, `POST /api/v1/batches/:id/cancel`
     - **Workflows & Scheduler (Phase E)**: `GET /api/v1/workflows/definitions`, `GET /api/v1/workflows/definitions/:id`, `GET /api/v1/workflows/executions`, `GET /api/v1/workflows/executions/:id`, `GET /api/v1/scheduler`
     - **Artifacts (Phase F)**: `GET /api/v1/artifacts`, `GET /api/v1/artifacts/:id`, `GET /api/v1/artifacts/:id/versions`, `POST /api/v1/artifacts/:id/verify`, `GET /api/v1/artifacts/:id/lineage`, `GET /api/v1/artifacts/:id/download`
     - **Knowledge (Phase F)**: `GET /api/v1/knowledge/overview`, `GET /api/v1/knowledge/sources`, `GET /api/v1/knowledge/evidence`, `GET /api/v1/knowledge/claims`, `GET /api/v1/knowledge/contradictions`, `GET /api/v1/knowledge/relations`, `GET /api/v1/knowledge/jobs/:id`
     - **Templates & Analytics**: `GET /api/v1/templates`, `POST /api/v1/templates/plan`, `GET /api/v1/analytics`
     - **Observability (Phase G)**: `GET /api/v1/observability/overview`, `GET /api/v1/observability/health`, `GET /api/v1/observability/metrics`, `GET /api/v1/observability/traces`, `GET /api/v1/observability/logs`, `GET /api/v1/observability/workers`, `GET /api/v1/observability/incidents`, `POST /api/v1/observability/incidents/:id/transition`, `GET /api/v1/observability/recovery`
     - **Real-Time Events (Phase H)**: `GET /api/v1/events` (authenticated polling fallback with `after` cursor), `GET /api/v1/events/stream` (authenticated SSE stream)
5. `server/src/index.ts`:
   - Pass optional `rawReq`/`rawRes` SSE hook into `apiRouter.handle` so `GET /api/v1/events/stream` streams real `text/event-stream` over `node:http`, and attach `X-API-Version: v1` / `X-Request-Id` headers cleanly.
   - Add per-route mutation rate limiting on `POST /api/v1/jobs` & `POST /api/v1/batches` while avoiding false 429s during legitimate high-frequency SSE/polling status checks on loopback.

## 2. Dashboard Architecture (`dashboard/src/`)
1. **Single Catch-All Next.js v1 Proxy** (`dashboard/src/app/api/v1/[...path]/route.ts`):
   - Proxies ALL `GET`/`POST`/`PUT`/`DELETE` `/api/v1/*` requests cleanly to backend `/api/v1/*` — including streaming binary responses for `/video` and `/download` (via `proxyBinaryToBackend`), and streaming `text/event-stream` for `/api/v1/events/stream`! Zero proxy bloat!
2. **Unified Operations Dashboard** (`dashboard/src/components/M69UnifiedOpsDashboard.tsx` mounted on `/dashboard` while keeping legacy smoke elements intact):
   - Responsive sidebar + mobile tab navigation covering ALL **18 required operational views**:
     1. System Overview, 2. Create Video (embedded `CreateUnifiedStudio`), 3. Active Jobs, 4. Job History, 5. Batch Jobs, 6. Workflow Explorer, 7. Resource Scheduler, 8. Worker Monitor, 9. Artifact Registry, 10. Knowledge Traceability, 11. Template Registry, 12. Production Analytics, 13. System Health, 14. Distributed Traces, 15. Metrics Explorer, 16. Incident Center, 17. Recovery History, 18. Settings.
   - Live real-time event indicator connecting to `/api/v1/events/stream` (SSE) with automatic fallback to `/api/v1/events` polling.
3. **Unified Job Detail & Video Result Page** (`dashboard/src/components/M69UnifiedJobDetail.tsx` integrated into `/jobs/[id]` + unified list tab on `/jobs`):
   - Displays all 29 required job detail attributes across clean tabs + upgraded **Video Result Experience** (Phase K) that ONLY unlocks MP4 preview & download when physical file exists AND SHA256 integrity is verified, displaying exact FFprobe metadata, Technical QC vs Scientific Validation vs Human Review (`NOT_VERIFIED`), source references, claim-to-scene mapping, artifact versions, and production history.
   - Seamlessly falls back to legacy `/api/jobs/:id` for non-M6 legacy job IDs.
