# M6.8 Operations Dashboard Report

## Component & Routing
- Component: `dashboard/src/components/M68ObservabilityPanel.tsx`
- Mounted on: `dashboard/src/app/m6/page.tsx` (`#m68-observability`)
- Next.js App Router Proxies (`dashboard/src/app/api/m6/observability/`):
  1. `overview/route.ts` → `GET /api/m6/observability/overview`
  2. `health/route.ts` → `GET /api/m6/observability/health`
  3. `metrics/route.ts` → `GET /api/m6/observability/metrics`
  4. `traces/route.ts` → `GET /api/m6/observability/traces`
  5. `logs/route.ts` → `GET /api/m6/observability/logs`
  6. `incidents/route.ts` → `GET /api/m6/observability/incidents`
  7. `incidents/[id]/transition/route.ts` → `POST /api/m6/observability/incidents/:id/transition`
  8. `recovery/route.ts` → `GET /api/m6/observability/recovery`
  9. `jobs/[id]/route.ts` → `GET /api/m6/observability/jobs/:id`

## All 15 Required Operations Views Implemented
1. System Overview
2. M4 Production Health (11 probes)
3. M6 Platform Health (7 M6 + 9 Infrastructure probes)
4. Active Jobs (M6.3 live job & render leases)
5. Workflow Traces (per-span queue wait vs execution)
6. Worker Health (heartbeats, PIDs, restarts)
7. Resource Monitoring (real MetricCards with source, method, timestamp, sampling interval & explicit `NOT_AVAILABLE`/`UNKNOWN` badges)
8. Queue Monitoring (job/render depth + admission state)
9. Rendering Monitoring (resolution, fps, codec profile, bitrate, FFmpeg exit code)
10. Artifact Integrity (M6.4 CAS storage & integrity status breakdown)
11. Scientific QC (M6.5 claim/contradiction totals & separated Scientific vs Technical QC verdicts)
12. Incident Center (live lifecycle triage/resolve/close actions)
13. Root Cause Diagnostics (evidence-backed supporting/contradicting lists & confidence)
14. Recovery History (attempt budget, backoff, preserved checkpoints & post-recovery verification)
15. Historical Metrics (persisted timestamped table — zero fabricated chart curves)

## All 9 Global Filters Supported
Time Range (`all | 15m | 1h | 24h`), Job ID, Workflow ID, Worker ID, Component, Severity (`P0–P3`), Error Category, Incident ID, and Template Version.

## Verification
- `npm test` in `dashboard/`: **157/157** passed (including new M6.8 wiring smoke test).
- `npm run build` in `dashboard/`: exit 0 (204 pages + all 9 M6.8 proxies compiled cleanly).
- Live HTTP 200 verified at `http://127.0.0.1:3002/api/m6/observability/overview` and `/api/m6/observability/health`.
