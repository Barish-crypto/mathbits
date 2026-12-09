# M6 Multi-Job Autonomous Execution Report (Phase G)

**Source:** `C:/Project/video/server/src/m6/os.ts` (`runMultiJobBatch`, `executeExistingJob`)  
**Live Script:** `C:/Project/video/server/scripts/m6-live-multijob.mts`  
**Tests:** `src/m6/m6.test.ts`

## 1. Isolation Architecture

Every submitted job receives:
- Dedicated job directory: `outputs/m6/jobs/<jobId>/`
- Isolated working directory: `outputs/m6/jobs/<jobId>/work/` (containing its own isolated `m5/` and `m45/` roots and its own `m45_m43.sqlite` DB so concurrent jobs never contend on SQLite locks or shared output paths)
- Isolated temporary directory: `outputs/m6/jobs/<jobId>/tmp/`
- Exclusive file lock: `outputs/m6/jobs/<jobId>/job.lock`
- Shared **immutable** content-addressed artifact blobs (`outputs/m6/artifacts/blobs/<sha256>`)

## 2. Failure & Cancellation Isolation

- Unit test (`runMultiJobBatch` with 3 jobs: Fourier series + unsupported alchemy topic + Electromagnetic induction) proved that Job 2 terminating as `BLOCKED` does not corrupt or block Job 1 (`COMPLETED`) or Job 3 (`COMPLETED`), and confirmed distinct `workDir` paths.
- Cancellation/pause sets per-job flags (`cancelledJobs`/`pausedJobs`) and removes only that job's queued leases via `scheduler.cancelQueued(jobId)`.
- Host-native multi-agent execution boundary is preserved honestly: local Node execution never claims to spawn native Cursor Task subagents without a real host bridge.

## 3. Live Multi-Job Isolation Evidence (Phase N)

From `outputs/m6/m6_live_multijob_summary.json`:
- `isolationVerified.distinctWorkDirs`: **`true`**
- `isolationVerified.distinctMp4Paths`: **`true`**
- `isolationVerified.distinctSha256s`: **`true`**
- Job A MP4: `.../m6-1796824597956-1cb790/work/m45/m43_jobs/m43-1796824598756-a45eb3/final.mp4`
- Job B MP4: `.../m6-1796824597962-6f9bd2/work/m45/m43_jobs/m43-1796824665905-153e30/final.mp4`
- Job C MP4: `.../m6-1796824597966-05a852/work/m45/m43_jobs/m43-1796824718696-153626/final.mp4`
- Zero filename collisions, zero cross-job contamination, zero leaked leases (`totalCompletedLeases: 6`).
