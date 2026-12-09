# M6.6 Architecture Report — Multi-Job Autonomous Execution Engine

**Version:** M6.6  
**Date:** 2026-12-09  
**Status:** IMPLEMENTED & VERIFIED

## 1. Layered Reuse Architecture (Zero Duplicate Job/Workflow Systems)

`MultiJobAutonomousEngine` (`video/server/src/m66/`) coordinates multi-job sessions and batches strictly atop existing M6.1–M6.5 engines:

- **M6.1 `M6JobControlPlane` (`src/m6/jobControlPlane.ts`):** Single authoritative per-job lifecycle (`job.json`, `job.lock`, `job_audit.jsonl`). Every M6.6 job submission creates a real M6.1 job record (`controlPlane.createJob`) and synchronizes transitions (`WAITING_FOR_RESOURCE`, `FAILED`, `CANCELLED`).
- **M6.2 `M62WorkflowEngine` (`src/m62/workflowEngine.ts`):** Per-job DAG workflow execution referenced by `workflow_execution_id` on `m66_job_contexts`.
- **M6.3 `M6ResourceScheduler` (`src/m6/resourceScheduler.ts`):** Wrapped (never bypassed) by M6.6's persistent `m66_resource_allocations` layer for `active_jobs` and `render_workers` leases, plus 8 additional worker categories.
- **M6.4 `UniversalArtifactRegistry` (`src/m64/registry.ts`):** Authoritative CAS artifact storage, SHA-256 verification, FFprobe probing, and per-job ownership checks (`assertJobArtifactOwnership`, `lookupSafeSharedCache`).
- **M6.5 `UniversalKnowledgeTraceabilityEngine` (`src/m65/traceabilityEngine.ts`):** Scientific claim verification gate for shared cache reuse + cross-job claim invalidation (`invalidateDerivedOutputsOnClaimChange`).

## 2. Additive Persistence (`src/m66/dbAdapter.ts`)

10 additive SQLite tables under migration `2026-12-09-m66-multi-job-autonomous-execution` (`m66_sessions`, `m66_batches`, `m66_batch_items`, `m66_job_contexts`, `m66_idempotency_keys`, `m66_dispatch_leases`, `m66_resource_allocations`, `m66_scheduler_decisions`, `m66_node_attempts`, `m66_execution_events`) with `SAVEPOINT`-safe nested transactions (`runM66Tx`). Zero existing tables altered or dropped.
