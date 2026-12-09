# M6.7.1 — Resource Scheduler & Multi-Job Integration Report

**Files:** `C:/Project/video/server/src/m671/service.ts`, `server/src/m6/resourceScheduler.ts`, `server/src/m66/multiJobEngine.ts`

## 1. Existing M6.3 & M6.6 Engines Reused (No Duplicate Scheduler)

Every unified Create submission coordinates with:
- **M6.3 `M6ResourceScheduler`**:
  - Acquires a `"job"` lease (`scheduler.acquire(m6JobId, "job", priority)`) before starting M6.2 workflow execution, recording the `leaseId` in `job.resource_allocation_ids`.
  - Acquires an exclusive `"render"` lease (`scheduler.acquire(m6JobId, "render", priority)`) before invoking M4 FFmpeg rendering in `full_video` mode.
  - Always releases leases in `finally` blocks on completion, failure, or cancellation.
  - Exposes real host CPU cores, free/total RAM, and honest `gpu_available: false` telemetry via `GET /api/create/capabilities`.
  - Rejects `allow_cpu_fallback: false` when no GPU is present (`RESOURCE_UNAVAILABLE`).
- **M6.6 `MultiJobAutonomousEngine`**:
  - Registers each Create job in the M6.6 multi-job context store (`registerOrUpdateJobContext`) so concurrent Create submissions share queue tracking, priority metadata (`low`/`normal`/`high`/`urgent`), and batch visibility with `/m6`.

## 2. Honest Execution State Machine

The Create UI displays only real backend-persisted states:
`QUEUED` → `WAITING_FOR_RESOURCES` → `RUNNING` → `RENDERING` → `QUALITY_CONTROL` → `COMPLETED` | `PARTIAL` | `FAILED` | `BLOCKED` | `PAUSED` | `CANCELLED`.

`RUNNING` is set strictly after `scheduler.acquire(..., "job")` succeeds. Progress percentages are computed strictly from real M6.2 stage counts (`(succeeded + skipped) / total`), never from timers.
