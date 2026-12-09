# M6 Recovery & Self-Healing Report (Phase J)

**Source:** `C:/Project/video/server/src/m6/recoveryEngine.ts`  
**Audit Log:** `C:/Project/video/server/outputs/m6/recovery_events.jsonl`  
**API Endpoint:** `POST /api/m6/recovery/sweep`  
**Tests:** `src/m6/m6.test.ts` ("recovers stale locks and interrupted jobs while refusing to auto-retry permanent scientific failures")

## 1. Controlled Recovery Mechanisms

- **Stale lock release**: inspects `job.lock` files across all jobs; releases locks older than `staleLockMaxAgeMs` (default 30 min) and emits a `stale_lock_released` audit event.
- **Interrupted job detection**: scans non-terminal in-progress jobs (`VALIDATING`, `PLANNING`, `RESEARCHING`, `PRODUCING`, `RENDERING`, etc.) that lack an active lock, transitions them cleanly to `PARTIAL` with `interrupted_job_detected` audit events so operators can inspect or resume safely.
- **Missing temp directory recreation**: checks `isolatedTempDir` for active jobs and recreates missing directories (`temp_dir_recreated`).
- **Permanent failure guard (`classifyRetryableFailure`)**:
  - Transient network/timeout/ECONNRESET/429/503 errors → `retryable: true`.
  - Scientific validation failures, `BLOCKED` domains, missing evidence, unsupported claims, or hard-blocker QC failures → `retryable: false` (never auto-retried, never bypassed).

## 2. Live Bug Found & Fixed During Phase N

During the initial Phase N test run, `job_audit.jsonl` immediately exposed a real concurrency bug:
1. A stale job snapshot in `execute_production` overwrote status before transitioning to `RENDERING`, causing an exception before the `try/finally` block released `renderLease`.
2. **Fix applied** (`src/m6/os.ts`): reload fresh job records after transitions and wrap `scheduler.acquire("render")` in a dedicated outer `try/finally` so render leases can never leak on retry or failure.
3. Re-running Phase N confirmed `totalCompletedLeases: 6`, `activeRenderLeases: []`, and `recoverySweepAfterBatch: { staleLocksReleased: [], incompleteJobsDetected: [], tempDirsRecreated: [] }`.
