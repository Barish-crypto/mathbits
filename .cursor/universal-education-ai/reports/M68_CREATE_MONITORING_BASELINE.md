# M6.8 — Create User Experience Monitoring Baseline

**Date:** 2026-12-10  
**Audited Paths:** `dashboard/src/app/create/page.tsx`, `dashboard/src/components/CreateUnifiedStudio.tsx`, `server/src/m671/service.ts`

## What Create Already Displays (M6.7.1 Baseline)
- Job status (`QUEUED`, `WAITING_FOR_RESOURCES`, `RUNNING`, `RENDERING`, `QUALITY_CONTROL`, `COMPLETED`, `PARTIAL`, `FAILED`, `BLOCKED`, `PAUSED`, `CANCELLED`).
- Stage list with `duration_ms`, retry count, checkpoint reuse badge, and structured error category/message.
- Browser refresh & restart recovery via `?createJobId=`, `localStorage`, and SQLite `GET /api/create/jobs/:id`.
- Production controls (`Pause`, `Resume`, `Cancel`, `Retry`, `Retry stage`).
- Separate Scientific QC, Technical QC, M6.4 artifact integrity, M6.5 traceability, and authorized MP4 preview/download.

## Missing M6.8 Create Observability Elements
- Dedicated **Queue wait vs Execution duration** breakdown + `trace_id` / `correlation_id` visibility.
- Live **Worker health & host resource state** banner on Create.
- Active **Incident warnings** linked to the current Create job (with severity `P0`–`P3` and evidence-based RCA summary).
- **Autonomous Recovery status & Recovery History** (showing bounded attempt count, cooldown, checkpoint validation, and whether post-recovery verification actually succeeded — never claiming recovered prematurely).
- Direct link/filter from a Create job into the Operations Dashboard (`/m6`) telemetry, trace, incident, and recovery views.
