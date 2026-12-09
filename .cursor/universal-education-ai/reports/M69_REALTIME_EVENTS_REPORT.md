# M6.9 — Real-Time Event Subscription Report (Phase H)

## Architecture (`server/src/m69/realtimeBus.ts`)
- **Canonical Event Types (19)**: `JOB_CREATED`, `JOB_STAGE_CHANGED`, `JOB_PROGRESS_UPDATED`, `JOB_PAUSED`, `JOB_RESUMED`, `JOB_CANCELLED`, `JOB_COMPLETED`, `JOB_FAILED`, `WORKFLOW_NODE_STARTED`, `WORKFLOW_NODE_COMPLETED`, `WORKER_HEALTH_CHANGED`, `RESOURCE_PRESSURE_CHANGED`, `INCIDENT_CREATED`, `INCIDENT_UPDATED`, `RECOVERY_STARTED`, `RECOVERY_COMPLETED`, `ARTIFACT_REGISTERED`, `ARTIFACT_VERIFIED`, `QC_COMPLETED`.
- **Primary Transport (SSE)**: `GET /api/v1/events/stream` (`text/event-stream; charset=utf-8`, `retry: 3000`, 15s keepalive heartbeats, `Last-Event-ID` cursor replay, disconnect cleanup on `req`/`res` close/error).
- **Reliable Polling Fallback**: `GET /api/v1/events?afterSequence=N&after=ev-N&jobId=...&types=...&limit=...`.
- **Frontend Resilience**: `M69UnifiedOpsDashboard.tsx` connects to `/api/v1/events/stream` via `EventSource` and automatically degrades to `/api/v1/events` polling if SSE drops.
- **Security & Backpressure**:
  - Strictly authenticated (JWT required); ownership-filtered (`admin` sees all; non-admin sees own job events + system-wide events, NEVER other owners' private jobs).
  - Duplicate event IDs ignored idempotently; bounded 500-event ring buffer; max 64 SSE subscribers (`503 RESOURCE_UNAVAILABLE` with polling fallback hint); 64 KB socket write-buffer drop guard.
  - **Zero Fake Progress**: Every event originates exclusively from persisted backend transitions.

## Live & Automated Evidence
- Live SSE probe (`GET http://127.0.0.1:3002/api/v1/events/stream`): HTTP `200`, `Content-Type: text/event-stream`, first frame `retry: 3000\n: connected subscriber=sub-1 latestSeq=0\n\n`.
- Live E2E polling evidence: all 3 experiments emitted 3 persisted events each (`JOB_CREATED`, `QC_COMPLETED`, `JOB_COMPLETED`).
- Automated unit tests (`server/src/m69/m69.test.ts`): ordering, duplicate tolerance, `Last-Event-ID` replay, cross-owner filtering, SSE subscriber cap, and disconnect cleanup all PASS.
