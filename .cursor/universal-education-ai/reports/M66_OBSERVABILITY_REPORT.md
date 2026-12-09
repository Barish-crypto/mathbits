# M6.6 Multi-Job Observability Report

**Version:** M6.6  
**Date:** 2026-12-09  
**Source:** `video/server/src/m66/multiJobEngine.ts` (`getObservabilitySnapshot`)

## 1. Real Persisted Metrics (Zero Fabricated Rates)

`getObservabilitySnapshot()` computes every counter strictly from persisted SQLite rows (`m66_job_contexts`, `m66_resource_allocations`, `m66_node_attempts`, `m66_execution_events`) and real `node:os` host probes:
- Per-state counts (`total_submitted`, `queued`, `scheduled`, `dispatched`, `actually_running`, `waiting_for_resource`, `paused`, `completed`, `failed`, `partial`, `cancelled`, `active_workflows`, `active_nodes`).
- Worker utilization across all 10 `M66WorkerCategory` pools (`active / limit`).
- Per-job resource allocation breakdown separating `estimated_*` from `measured_*`.
- Queue wait time (`avg_queue_wait_ms`), execution duration (`avg_execution_duration_ms`), retry totals, and categorized failure counts.

## 2. Live Experiment Run Final Snapshot (`outputs/m66_live/m66_live_experiments_summary.json`)

- `total_submitted: 10`, `completed: 7`, `failed: 1` (`RESEARCH_WORKER_CRASH`), `cancelled: 1`, `queued: 1` (Exp E idempotency target), `active_workflows: 0`, `active_nodes: 0`.
- `avg_queue_wait_ms: 153 ms`, `avg_execution_duration_ms: 13,415 ms`, `total_retries: 0`.
- Host measured: `28` CPU cores, `65,372 MB` total RAM, `44,229 MB` free RAM, `105 MB` RSS, `gpu_available: false`.
- All 10 worker categories reconciled to `0 / limit` after completion.
