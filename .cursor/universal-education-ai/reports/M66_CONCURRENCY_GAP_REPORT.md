# M6.6 Concurrency & Isolation Gap Report

**Version:** M6.6  
**Date:** 2026-12-09

## Identified Gaps Targeted by M6.6

| # | Gap Category | Concrete Defect in M6.1–M6.5 | M6.6 Remediation |
|---|---|---|---|
| 1 | **Atomic Multi-Job Dispatch** | No transactional claim/lease table preventing two concurrent dispatchers from starting the same job twice | SQLite `m66_job_contexts` + `m66_dispatch_leases` with `SAVEPOINT`-safe atomic `claimNextEligibleJob()` (`UPDATE ... WHERE execution_state = 'QUEUED'`) |
| 2 | **9-State Execution Honesty** | Submitted jobs could be conflated with running jobs | Explicit persisted `M66ExecutionState`: `QUEUED`, `SCHEDULED`, `DISPATCHED`, `ACTUALLY_RUNNING`, `WAITING_FOR_RESOURCE`, `PAUSED`, `COMPLETED`, `FAILED`, `PARTIAL`, `CANCELLED` |
| 3 | **Scheduling Policies & Fairness** | Only single priority+aging formula in `M6ResourceScheduler` | `FIFO`, `PRIORITY`, `FAIR_SHARE`, `RESOURCE_AWARE`, `DEADLINE_AWARE` + configurable priority aging + explainable `SchedulerDecisionRecord` |
| 4 | **Global Concurrency & Per-Category Workers** | Only `job` and `render` pools exist in-memory | Independent safe-default limits for all 10 categories: `active_jobs`, `active_workflows`, `workflow_nodes`, `research_workers`, `ai_agent_workers`, `cpu_workers`, `gpu_workers`, `render_workers`, `audio_workers`, `model_inference_workers` |
| 5 | **Persistent Resource Coordination** | Allocations not persisted; any caller could release a lease; no per-job quotas | SQLite `m66_resource_allocations` wrapped over `M6ResourceScheduler` with owner-verified release, double-reservation guard, per-job budget enforcement, and measured vs estimated usage tracking |
| 6 | **Idempotency & Late Result Rejection** | File-based `idempotency.json` raceable; no attempt fence | SQLite `UNIQUE` `m66_idempotency_keys` + monotonic `attempt_number` fencing (`submitWorkerResult` rejects stale attempts & cancelled job results) |
| 7 | **Failure Isolation & Session Policies** | No multi-job session or batch failure containment | `MultiJobSession` & `BatchRequest` with `CONTINUE_OTHER_JOBS`, `FAIL_FAST_SESSION`, `PAUSE_SESSION`, `REQUIRE_APPROVAL`, plus categorized failure records |
| 8 | **Batch Submission & Lifecycle** | No batch API, partial acceptance, or batch pause/resume/cancel | `m66_batches` + `m66_batch_items` with independent per-job validation, partial acceptance, duplicate detection, and isolated single-job/batch pause/resume/cancel |
| 9 | **Cross-Job Shared Cache & Knowledge Invalidation** | M6.4 cache lookup did not gate on M6.5 knowledge staleness/scientific gate | 7-condition `lookupSafeSharedCache()` integrating M6.4 SHA256/version/owner checks + M6.5 scientific gate + `invalidateDerivedOutputsOnClaimChange()` |
| 10 | **Multi-Job Observability, API & Dashboard** | No real multi-job queue, batch, or allocation panel | `/api/m6/multijob/*` REST routes + `M66MultiJobPanel.tsx` on `/m6` displaying real persisted SQLite records only |
