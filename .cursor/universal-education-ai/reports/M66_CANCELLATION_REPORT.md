# M6.6 Pause, Resume & Cancellation Report

**Version:** M6.6  
**Date:** 2026-12-09  
**Source:** `video/server/src/m66/multiJobEngine.ts` (`pauseJob`, `resumeJob`, `cancelJob`, `pauseBatch`, `resumeBatch`, `cancelBatch`, `cancelSelectedJobs`)

## 1. Supported Operations

- Single job: `pauseJob`, `resumeJob`, `cancelJob`, `retryEligibleJob`.
- Batch level: `pauseBatch`, `resumeBatch`, `cancelBatch`.
- Selective: `cancelSelectedJobs(jobIds, actor, expectedOwnerId)`.

## 2. Safety & Isolation Proof

- Per-job `AbortController` (`activeAbortControllers.get(jobId)`) aborts only the targeted worker — never sibling jobs.
- `cancelJob()` immediately cancels queued M6.3 leases (`scheduler.cancelQueuedForJob`), deletes `m66_dispatch_leases`, releases all `m66_resource_allocations`, transitions M6.1 Control Plane to `CANCELLED`, preserves already-completed artifacts, and rejects any late worker result (`REJECTED_CANCELLED`).
- **Live Experiment D Evidence (`mjs-1796829148296-a072f9`):**
  - Target `m6-1796829148303-dbf53f` → `CANCELLED`, `allocationsReleased: true`, late worker result returned `{ accepted: false, status: "REJECTED_CANCELLED", reason: "Job is CANCELLED" }`.
  - Active sibling `m6-1796829148311-92910e` → **`COMPLETED`** (`80ms` measured CPU, unaffected).
