# M6.9 — Unified Observability API Report (Phase G)

## Implemented `/api/v1/observability*` Routes
All routes integrate directly with `getSharedM68Service()` (zero duplicate observability subsystem):
- `GET /api/v1/observability/overview` — Aggregated M6.8 system health, resources, pressure, scheduler, workers, traces, logs, incidents, and recovery history.
- `GET /api/v1/observability/health` — Multi-layer health snapshot across M6 (7), M4 (11), and Infrastructure (9) probes (`?refresh=1` bypasses TTL cache).
- `GET /api/v1/observability/metrics` — Paginated historical metrics + live OS/resource observations preserving honest measurement status (`MEASURED | ESTIMATED | UNKNOWN | NOT_AVAILABLE` — GPU honestly `NOT_AVAILABLE` on CPU-only host).
- `GET /api/v1/observability/traces` — Paginated distributed traces or single trace lookup by `?traceId=` / `?jobId=`.
- `GET /api/v1/observability/logs` — Paginated structured JSONL log search (`level`, `jobId`, `workflowId`, `nodeId`, `workerId`, `artifactId`, `traceId`, `component`, `errorCategory`, `since`, `until`, `q`) with secret redaction preserved.
- `GET /api/v1/observability/workers` — Active worker registry, PIDs, heartbeats, restart counts, and active allocations.
- `GET /api/v1/observability/incidents` — Paginated incidents + RCA diagnoses (`severity`, `status`, `category`, `jobId` filters).
- `POST /api/v1/observability/incidents/:id/transition` — Mutator-only (`owner`/`admin`) incident status transition publishing `INCIDENT_UPDATED` to the real-time bus.
- `GET /api/v1/observability/recovery` — Paginated autonomous recovery runs exposing action, target, reason, attempt, start/completion timestamps, outcome, and verification evidence.

## Verification
- Verified across all 3 live E2E runs (distinct M6.8 Trace IDs recorded per experiment) and `m69.test.ts`.
