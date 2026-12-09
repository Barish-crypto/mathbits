# M6.6 Batch Submission Report

**Version:** M6.6  
**Date:** 2026-12-09  
**Source:** `video/server/src/m66/multiJobEngine.ts` (`submitBatch`, `getBatch`, `listBatches`, `pauseBatch`, `resumeBatch`, `cancelBatch`)

## 1. Batch Submission Capabilities

Persisted in `m66_batches` + `m66_batch_items`:
- Independent per-job validation via `validateTopicInput`.
- **Partial batch acceptance (`PARTIAL_ACCEPTED`):** One invalid job rejects only that item (`status: "REJECTED"`) while valid items are accepted (`status: "ACCEPTED"`), unless `strict_all_or_nothing: true` is requested.
- **In-batch & cross-batch duplicate detection:** Repeated `idempotency_key` recorded as `status: "DEDUPLICATED"` linking to the existing `job_id`.
- **Shared configuration inheritance:** Merges `shared_configuration` (`language`, `orientation`, `workflow_template_id`, `run_media_render`, `private_artifacts`) with per-item overrides.
- **Batch lifecycle controls:** `pauseBatch`, `resumeBatch`, `cancelBatch`, plus `cancelSelectedJobs`.

## 2. Live Experiment B Proof (`batch-1796829146602-b70f1e`)

- Submitted 3 STEM jobs (`Physics — Electromagnetic induction`, `Computer science — Neural networks`, `Chemistry — Molecular bonding`) with `scheduling_policy: "FAIR_SHARE"`, `concurrency_limit: 2`, `failure_policy: "CONTINUE_OTHER_JOBS"`.
- `acceptedCount: 3`, `rejectedCount: 0`, `batchStatus: COMPLETED`, all 3 jobs completed independently with unique M6.4 artifacts (`uart-1796829147518-1891738a`, `uart-1796829147577-a518f8f4`, `uart-1796829148048-005aca86`).
