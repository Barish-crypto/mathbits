# M6.9 — Duplication & Anti-Pattern Analysis (Phase A)

## 1. Services Verified as Single Sources of Truth (ZERO Duplication Permitted)
| Capability | Authoritative Singleton | Location |
|---|---|---|
| Unified Create & M4×M6 Lifecycle | `getSharedM671Service()` | `server/src/m671/index.ts` |
| Job Control Plane (M6.1) & Resource Scheduler (M6.3) & Workflow Engine (M6.2) | `getSharedM62WorkflowRuntime()` | `server/src/m62/index.ts` |
| Artifact Registry & CAS Integrity (M6.4) | `getSharedM64Registry()` | `server/src/m64/index.ts` |
| Knowledge Traceability (M6.5) | `getSharedM65Engine()` | `server/src/m65/index.ts` |
| Multi-Job & Batch Execution (M6.6) | `getSharedM66Engine()` | `server/src/m66/index.ts` |
| Production Templates (M6.7) | `getSharedM67Engine()` | `server/src/m67/index.ts` |
| Observability, Health, RCA & Autonomous Recovery (M6.8) | `getSharedM68Service()` | `server/src/m68/index.ts` |

## 2. Existing Duplications & Inconsistencies Found
1. **Fragmented Route Prefixes**: Clients currently have to know 9 different prefixes (`/api/create/*`, `/api/m6/workflows/*`, `/api/m6/registry/*`, `/api/m6/traceability/*`, `/api/m6/multijob/*`, `/api/m6/templates/v2/*`, `/api/m6/observability/*`, `/api/m6/*`, `/api/jobs/*`).
   - **M6.9 Solution**: Thin `/api/v1/*` facade module (`server/src/m69/`) delegating 100% directly to the authoritative singletons above, while keeping every existing route 100% backward-compatible with deprecation/compatibility headers where helpful.
2. **Duplicate Job Views (`/jobs` vs `/create` History vs `/m6`)**:
   - **M6.9 Solution**: `/api/v1/jobs` merges persisted unified M6.7.1 Create jobs (with real M6.1/M6.2/M6.4/M6.5/M6.8 joins) and supports unified filtering, search, pagination, pause/resume/cancel/retry; `/jobs/[id]` renders the comprehensive Unified Job Detail & Video Result experience for unified jobs while preserving legacy `/api/jobs/:id` fallback.
3. **Ad-hoc Polling Everywhere**:
   - **M6.9 Solution**: Single `M69RealtimeEventBus` (`server/src/m69/realtimeBus.ts`) bridging M6.8 telemetry/job/incident/recovery events to authenticated SSE (`GET /api/v1/events/stream`) + bounded polling fallback (`GET /api/v1/events`), with ownership filtering, heartbeats, `Last-Event-ID` cursor replay, duplicate event ID tolerance, and automatic cleanup.
4. **Unbounded Queries / Missing Indexes**:
   - **M6.9 Solution**: Enforce bounded `limit` (default 25, max 100) and `offset` pagination across all `/api/v1/*` list endpoints, add SQLite indexes on `m671_create_jobs(status, updated_at)` and `m671_create_jobs(owner_id, updated_at)` where missing, and keep MP4 downloads strictly stream-based (`fs.createReadStream`).
