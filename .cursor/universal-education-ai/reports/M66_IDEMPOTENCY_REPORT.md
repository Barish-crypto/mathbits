# M6.6 Idempotency & Duplicate Prevention Report

**Version:** M6.6  
**Date:** 2026-12-09  
**Source:** `video/server/src/m66/dbAdapter.ts` (`m66_idempotency_keys`, `m66_node_attempts`), `video/server/src/m66/multiJobEngine.ts`

## 1. Atomic Submission Deduplication

- Table `m66_idempotency_keys (idempotency_key PRIMARY KEY, job_id, owner_id, created_at)` executes inside a `SAVEPOINT` transaction in `submitJob()`.
- Repeated submission with the same `idempotency_key` returns `{ context, deduplicated: true }` pointing to the single existing job.
- Legitimate intentional duplicate topics using different idempotency keys (or omitting keys) create distinct isolated jobs (`m66.test.ts` proves `idem-fourier-1` deduplicates while `idem-fourier-2` creates a distinct job).
- **Live Experiment E Proof:** `idempotency_key = "m66-live-expE-unique-key"` returned `m6-1796829148507-a20d93` on both calls (`firstDeduplicated: false`, `secondDeduplicated: true`, `singleExecutionGuaranteed: true`).

## 2. Monotonic Attempt Fencing & Late Worker Result Rejection

`submitNodeAttemptResult()` reconciles worker outputs against `m66_node_attempts`:
1. If job is `CANCELLED` → marks attempt **`REJECTED_CANCELLED`** (`accepted: false`).
2. If `attempt_number < MAX(attempt_number)` for `(job_id, node_id)` → marks attempt **`REJECTED_STALE`** (`accepted: false`).
3. If `attempt_id` already `COMPLETED` → returns **`REJECTED_DUPLICATE`** (`accepted: false`).
4. Full attempt history remains permanently queryable via `listNodeAttempts(jobId)`.
