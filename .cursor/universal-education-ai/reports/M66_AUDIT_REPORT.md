# M6.6 Multi-Job Baseline Audit Report

**Version:** M6.6 (Phase A Audit)  
**Date:** 2026-12-09  
**Scope:** `C:/Project/video/server/src/{m6,m62,m64,m65,api}` & `C:/Project/video/dashboard/src/`

## 1. Audited Subsystems (Actual State on Disk)

| Milestone | Actual Location | Verified Status | Multi-Job Readiness |
|---|---|---|---|
| **M6.1 Job Control Plane** | `video/server/src/m6/jobControlPlane.ts` | Operational (`job.json`, `job.lock`, `job_audit.jsonl`, `idempotency.json`) | Single-job safe; lacks SQLite-atomic dispatch claims, `MultiJobSession`, `BatchRequest`, and monotonic attempt fencing |
| **M6.2 Universal Workflow Engine** | `video/server/src/m62/workflowEngine.ts` + `executionStore.ts` | Operational (SQLite DAG execution, bounded per-workflow worker pool, checkpoints, pause/resume/cancel) | Per-workflow bounded; lacks cross-job global worker coordinator & session-level failure policies |
| **M6.3 Resource Scheduler** | `video/server/src/m6/resourceScheduler.ts` *(no separate `src/m63/` module exists)* | Partial in-memory scheduler (`job` & `render` pools, 30s aging, measured `node:os` CPU/RAM) | In-memory only; missing SQLite allocation persistence, owner-enforced release, per-job budgets, 10 worker-category limits, and 5 scheduling policies |
| **M6.4 Universal Artifact Registry** | `video/server/src/m64/registry.ts` | Operational (SQLite CAS, SHA256, FFprobe, dependency DAG, owner isolation, cache lookup) | Ready for reuse; needs cross-job M6.5 knowledge staleness guard before shared cache reuse |
| **M6.5 Knowledge Traceability** | `video/server/src/m65/traceabilityEngine.ts` | Operational (12 SQLite tables, 18 entities, 15 relations, scientific gate, versioning, M6.4 stale impact) | Ready for integration; needs multi-job shared knowledge reuse & cross-job cache invalidation hook |
| **API & Dashboard** | `video/server/src/api/routes.ts` + `video/dashboard/src/app/m6/page.tsx` | Operational for single jobs, workflows, artifacts, traceability | Missing `/api/m6/multijob/*` batch, queue, scheduler decision, allocation, and multi-job observability views |

## 2. Answers to the 10 Mandatory Audit Questions

1. **Can multiple jobs exist simultaneously?** Yes (`jobs/<jobId>/job.json`), but no `MultiJobSession` or `BatchRequest` coordinator exists.
2. **Can multiple workflows execute concurrently?** Multiple `M62WorkflowExecution` rows can exist, but there is no cross-job atomic dispatcher or global worker cap.
3. **Can jobs share worker pools safely?** Not fully — `M6ResourceScheduler` only tracks `job` and `render` in-memory without persistent leases or per-category worker limits.
4. **Can one job starve another?** Partial mitigation via 30s aging; lacks `FAIR_SHARE`, per-job quotas, `RESOURCE_AWARE`, `DEADLINE_AWARE`, and explainable queue decisions.
5. **Can retries duplicate production?** File-based `idempotency.json` is vulnerable to concurrent read-modify-write races; lacks SQLite `UNIQUE` idempotency keys and monotonic attempt fencing for late worker results.
6. **Can cancellation leak resources?** In-memory leases do not survive crashes and lack strict `job_id` ownership verification on release.
7. **Are artifacts isolated by job?** Yes in M6.4 (`job_id` + `owner_id` + `authorizeM6JobAccess`), requiring explicit cross-job isolation tests at the multi-job execution layer.
8. **Can one job failure affect unrelated jobs?** Single-job runs catch errors locally, but there is no session-level policy (`CONTINUE_OTHER_JOBS`, `FAIL_FAST_SESSION`, `PAUSE_SESSION`, `REQUIRE_APPROVAL`).
9. **Are job states persistent?** Yes (`job.json`, M6.2/M6.4/M6.5 SQLite), whereas queue entries, batches, and resource allocations are not persisted yet.
10. **Are actual execution modes verified?** Host is honestly detected as CPU-only (`gpuAvailable: false`), but explicit 9-state execution distinctions (`QUEUED`, `SCHEDULED`, `DISPATCHED`, `ACTUALLY_RUNNING`, `WAITING`, `COMPLETED`, `FAILED`, `PARTIAL`, `CANCELLED`) must be persisted and enforced in M6.6.
