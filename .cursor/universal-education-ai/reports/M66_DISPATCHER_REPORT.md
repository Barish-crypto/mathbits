# M6.6 Atomic Multi-Job Dispatcher Report

**Version:** M6.6  
**Date:** 2026-12-09  
**Source:** `video/server/src/m66/multiJobEngine.ts` (`claimNextEligibleJob`, `executePendingJobs`)

## 1. Atomic Claim & Race Prevention

- **SQLite Lease Primary Key:** `m66_dispatch_leases (job_id PRIMARY KEY, lease_id UNIQUE, attempt_number, dispatcher_id, acquired_at, heartbeat_at, expires_at)`.
- **Transactional Claim:** `claimNextEligibleJob()` wraps re-reading job state, checking absence of an active lease, inserting the lease row, incrementing `current_attempt`, and transitioning `execution_state = 'DISPATCHED'` inside a `SAVEPOINT` transaction (`runM66Tx`).
- **Zero In-Memory Boolean Reliance:** Two concurrent dispatchers attempting to claim the same job serialize cleanly in SQLite; the second sees the lease / `DISPATCHED` state and immediately releases any speculative resource reservation.

## 2. 10-Step Dispatch Flow Verified

1. Receive eligible `QUEUED`/`WAITING_FOR_RESOURCE` jobs.
2. Validate parent session (`PAUSED`/`REQUIRES_APPROVAL` deferred) and batch concurrency cap.
3. Resolve workflow template (`workflow_template_id`).
4. Request resources from M6.6 Resource Coordinator + M6.3 `M6ResourceScheduler`.
5. Rank via `rankQueuedJobs` (`FAIR_SHARE` / `PRIORITY` / `FIFO` / `RESOURCE_AWARE` / `DEADLINE_AWARE`).
6. Acquire atomic SQLite lease (`dlease-*`) and transition `DISPATCHED`.
7. Worker confirms `ACTUALLY_RUNNING` via `markActuallyRunning`.
8. Synchronize terminal/waiting states through M6.1 `M6JobControlPlane`.
9. Persist `m66_execution_events` + `m66_scheduler_decisions`.
10. Release dispatch lease and all job resource allocations in `finally` (`allocationsReleased: true` across 100% of live experiments).
