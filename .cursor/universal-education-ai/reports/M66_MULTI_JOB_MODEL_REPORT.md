# M6.6 Multi-Job Execution Model Report

**Version:** M6.6  
**Date:** 2026-12-09  
**Source:** `video/server/src/m66/types.ts`, `video/server/src/m66/multiJobEngine.ts`

## 1. Core Contracts Implemented

- **`JobExecutionContext` (`m66_job_contexts`):** `job_id`, `session_id`, `batch_id`, `tenant_id`, `owner_id`, `topic`, `workflow_template_id`, `workflow_execution_id`, `priority`, `deadline_at`, `execution_state`, `resource_budget`, `artifact_namespace` (`ns/<tenant>/<owner>/<jobId>`), `execution_policy`, `idempotency_key`, `current_attempt`, `retry_count`, `queue_wait_ms`, `execution_duration_ms`, timestamps (`created_at`, `scheduled_at`, `dispatched_at`, `started_at`, `completed_at`, `updated_at`).
- **`MultiJobSession` (`m66_sessions`):** Aggregates `submitted_job_ids`, `active_job_ids`, `queued_job_ids`, `completed_job_ids`, `failed_job_ids`, `cancelled_job_ids`, `session_policy`, and `session_status` (`CREATED` | `RUNNING` | `PAUSED` | `REQUIRES_APPROVAL` | `COMPLETED` | `PARTIAL` | `FAILED` | `CANCELLED`).
- **`MultiJobPolicy`:** `max_active_jobs`, `max_queued_jobs`, `max_workflows_per_job`, `max_parallel_nodes_per_job`, `max_global_workers`, `per_job_resource_budget`, `priority_policy`, `fairness_policy`, `failure_isolation_policy`, `aging_seconds_per_boost`.

## 2. Explicit 10-State Execution Honesty

`M66_EXECUTION_STATES`: `QUEUED`, `SCHEDULED`, `DISPATCHED`, `ACTUALLY_RUNNING`, `WAITING_FOR_RESOURCE`, `PAUSED`, `COMPLETED`, `FAILED`, `PARTIAL`, `CANCELLED`.
- Submitted jobs start strictly in `QUEUED` (never `ACTUALLY_RUNNING`).
- `claimNextEligibleJob` transitions to `DISPATCHED` only after acquiring a SQLite dispatch lease + resource allocation.
- `markActuallyRunning` transitions to `ACTUALLY_RUNNING` only when the worker confirms execution start.
