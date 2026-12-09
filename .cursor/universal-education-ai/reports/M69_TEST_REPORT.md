# M6.9 — Automated Test & Regression Comparison Report (Phase O)

## Baseline Comparison (M6.8 → M6.9)
| Check | M6.8 Baseline | M6.9 Verified | Delta / Status |
|---|---:|---:|---|
| Backend TypeScript (`npx tsc --noEmit`) | Exit 0 | Exit 0 | **PASS (0 errors)** |
| Backend Full Regression Suite (M4.2–M6.9) | 126 / 126 | **138 / 138** | **+12 M6.9 tests, 0 failures, 0 weakened** |
| Dashboard Unit & Smoke Suite (`npm test`) | 157 / 157 | **158 / 158** | **+1 M6.9 smoke suite, 0 failures** |
| Dashboard Production Build (`npm run build`) | Exit 0 | Exit 0 | **PASS (all routes built)** |
| Live E2E Multi-Domain Experiments | 7/7 M6.8 | **3/3 M6.9 (Math, Physics, Biology)** | **PASS (3 fresh verified MP4s)** |

## M6.9 Focused Test Suite (`server/src/m69/m69.test.ts` — 16 tests, 5 suites)
1. **API Contract, Versioning & OpenAPI Accuracy (5 tests)**: 14 error codes + stack/secret stripping, `/api/v1` headers & deprecation map, OpenAPI 3.1.0 exact catalog parity, `404 RESOURCE_NOT_FOUND` envelope, backward compatibility with `/api/create/*` & `/api/m6/*`.
2. **Authentication, RBAC & Cross-Tenant Authorization (3 tests)**: `401 AUTHENTICATION_REQUIRED`, `403 PERMISSION_DENIED` for `viewer` mutations, `400 VALIDATION_ERROR` for path-traversal IDs.
3. **Job Lifecycle, Idempotency, Cross-Owner Isolation & Batch API (3 tests)**: Create plan validation, persistent job creation + idempotency dedupe + unified detail/events/production + cross-owner `403` + search/pagination + `409 JOB_NOT_CANCELLABLE` on terminal job, batch submission/isolation/cancellation.
4. **Workflow, Scheduler, Artifact, Knowledge, Templates & Observability APIs (3 tests)**: Workflow defs/executions, scheduler admission control, 4-axis artifact verification separation, knowledge claims/contradictions, templates, analytics, overview, health, metrics measurement statuses, traces, logs, workers, incidents, recovery.
5. **Real-Time Event Bus (2 tests)**: Monotonic ordering, duplicate event tolerance, `Last-Event-ID` replay, ownership isolation, SSE subscriber cap backpressure & disconnect cleanup, authenticated polling fallback (`GET /api/v1/events`).

## Dashboard M6.9 Smoke Test (`dashboard/src/lib/dashboardSmoke.test.ts`)
Verifies `/api/v1` + `/api/v1/[...path]` proxies (binary streaming, SSE `text/event-stream`, `Last-Event-ID`, `Idempotency-Key`), all 18 operational views in `M69UnifiedOpsDashboard.tsx`, and 4-axis verification + gated video playback in `M69UnifiedJobDetail.tsx`.
