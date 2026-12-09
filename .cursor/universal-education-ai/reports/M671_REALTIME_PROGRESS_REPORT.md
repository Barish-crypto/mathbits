# M6.7.1 — Real-Time Create Progress Report

**Files:** `C:/Project/video/dashboard/src/components/CreateUnifiedStudio.tsx`, `C:/Project/video/server/src/m671/service.ts`

## 1. Backend-Authoritative Progress (Zero Fake Timers)

- Every stage transition inside the M6.2 workflow (`wf-m671-unified-create@6.7.1`) and every M4.3 inner callback (`onM4StageProgress("before" | "after")`) persists immediately to SQLite table `m671_create_jobs`.
- `CreateUnifiedStudio.tsx` polls `GET /api/create/jobs/:id` every `2200ms` strictly while `job.status` is non-terminal (`QUEUED`, `WAITING_FOR_RESOURCES`, `RUNNING`, `RENDERING`, `QUALITY_CONTROL`), and stops polling automatically once terminal (`COMPLETED`, `PARTIAL`, `FAILED`, `BLOCKED`, `PAUSED`, `CANCELLED`).
- Progress percentage is computed solely from persisted stage counts (`(succeeded + skipped) / total`). Zero client-side fake percentage timers or simulated progress bars exist.

## 2. Stage Visibility & Recovery Across Page Refresh / Browser Restart

- **Displayed per stage:** `stage_id`, `stage_name`, `service_owner` (`M6` vs `M4`), status (`PENDING`, `RUNNING`, `SUCCEEDED`, `SKIPPED`, `FAILED`, `BLOCKED`, `CANCELLED`, `UNSUPPORTED`), measured `duration_ms`, retry count, checkpoint reuse badge, and structured error diagnostics.
- **Persistence & Recovery:**
  - Active `createJobId` is synced to both URL query `?createJobId=<id>` and `localStorage["m671_last_create_job_id"]`.
  - On page refresh or browser restart, `/create` reloads the persisted job directly from SQLite via `GET /api/create/jobs/:id` and refreshes `GET /api/create/jobs` for full job history recovery.
  - Verified by automated service restart test in `server/src/m671/m671.test.ts` (re-instantiating `M671UnifiedCreateService` against the same SQLite DB restores exact job status, stages, M6.4 artifacts & M6.1 audit trail).
