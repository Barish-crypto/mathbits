# M6.9 — Universal Platform API v1 Documentation (Phase M)

**Base Path:** `/api/v1`  
**OpenAPI 3.1.0 Spec Endpoint:** `GET /api/v1/openapi.json` (generated directly from `M69_V1_ROUTE_CATALOG` in `server/src/m69/openapi.ts` — 51 implemented routes, zero phantom routes).  
**Authentication:** Bearer JWT (`Authorization: Bearer <token>`) required on all `/api/v1/*` routes.

## 1. Standard Envelopes
### Success
```json
{
  "success": true,
  "data": {},
  "meta": {
    "requestId": "req-...",
    "correlationId": "corr-...",
    "timestamp": "2026-12-09T21:50:00.000Z",
    "apiVersion": "v1",
    "schemaVersion": "1.0.0",
    "pagination": { "total": 10, "limit": 25, "offset": 0, "returned": 10, "hasMore": false }
  }
}
```
### Error
```json
{
  "success": false,
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Human-safe summary without stack trace",
    "details": {}
  },
  "meta": { "requestId": "...", "correlationId": "...", "timestamp": "...", "apiVersion": "v1", "schemaVersion": "1.0.0" }
}
```

## 2. Canonical Error Codes (14)
| Error Code | HTTP Status | Meaning |
|---|---|---|
| `VALIDATION_ERROR` | 400 | Invalid input schema, ID format, or query parameter |
| `WORKFLOW_INVALID` | 400 | Invalid workflow DAG definition |
| `AUTHENTICATION_REQUIRED` | 401 | Missing/invalid/expired Bearer JWT |
| `PERMISSION_DENIED` | 403 | Viewer attempting mutation or cross-owner access |
| `RESOURCE_NOT_FOUND` | 404 | Unknown endpoint or non-existent resource |
| `RESOURCE_CONFLICT` | 409 | Invalid state transition (e.g., pause completed job) |
| `IDEMPOTENCY_CONFLICT` | 409 | Conflicting payload for existing idempotency key |
| `JOB_NOT_CANCELLABLE` | 409 | Job already in terminal state (`COMPLETED|FAILED|CANCELLED|PARTIAL|BLOCKED`) |
| `ARTIFACT_INTEGRITY_FAILURE` | 422 | Physical SHA256 mismatch or missing blob |
| `SCIENTIFIC_VALIDATION_BLOCKED` | 422 | Scientific fact-check blocker |
| `RATE_LIMITED` | 429 | Request quota exceeded |
| `RESOURCE_UNAVAILABLE` | 503 | Capacity/subscriber cap exhausted |
| `DEPENDENCY_UNAVAILABLE` | 503 | Required upstream dependency unreachable |
| `INTERNAL_ERROR` | 500 | Unexpected internal failure (stack hidden) |

## 3. Complete Implemented Route Table (51 Routes)
- **Platform**: `GET /api/v1`, `GET /api/v1/openapi.json`, `GET /api/v1/overview`
- **Create & Jobs**: `GET /api/v1/create/capabilities`, `POST /api/v1/create/plan`, `POST /api/v1/jobs`, `GET /api/v1/jobs`, `GET /api/v1/jobs/:id`, `GET /api/v1/jobs/:id/events`, `GET /api/v1/jobs/:id/production`, `POST /api/v1/jobs/:id/(pause|resume|cancel|retry)`, `GET /api/v1/jobs/:id/(video|download)`
- **Batches**: `GET /api/v1/batches`, `POST /api/v1/batches`, `GET /api/v1/batches/:id`, `POST /api/v1/batches/:id/cancel`
- **Workflows & Scheduler**: `GET /api/v1/workflows/definitions`, `GET /api/v1/workflows/definitions/:id`, `GET /api/v1/workflows/executions`, `GET /api/v1/workflows/executions/:id`, `GET /api/v1/scheduler`
- **Artifacts**: `GET /api/v1/artifacts`, `GET /api/v1/artifacts/:id`, `GET /api/v1/artifacts/:id/versions`, `POST /api/v1/artifacts/:id/verify`, `GET /api/v1/artifacts/:id/lineage`, `GET /api/v1/artifacts/:id/download`
- **Knowledge**: `GET /api/v1/knowledge/overview`, `GET /api/v1/knowledge/sources`, `GET /api/v1/knowledge/evidence`, `GET /api/v1/knowledge/claims`, `GET /api/v1/knowledge/contradictions`, `GET /api/v1/knowledge/jobs/:id`
- **Templates & Analytics**: `GET /api/v1/templates`, `POST /api/v1/templates/plan`, `GET /api/v1/analytics`
- **Observability**: `GET /api/v1/observability/(overview|health|metrics|traces|logs|workers|incidents|recovery)`, `POST /api/v1/observability/incidents/:id/transition`
- **Real-Time**: `GET /api/v1/events` (polling fallback), `GET /api/v1/events/stream` (SSE)

## 4. Example Create & Inspect Flow
```http
POST /api/v1/jobs
Authorization: Bearer <jwt>
Idempotency-Key: fourier-lesson-01
Content-Type: application/json

{
  "topic": "Fourier Series and Signal Reconstruction",
  "domain": "mathematics",
  "duration": 30,
  "production_mode": "full_video",
  "awaitCompletion": true
}
```
Returns HTTP `201` with `{ success: true, data: { jobId, deduplicated: false, outcome: "COMPLETED", job: {...} }, meta: {...} }`.
