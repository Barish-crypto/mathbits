# M6.6 Cross-Job Isolation Report

**Version:** M6.6  
**Date:** 2026-12-09  
**Source:** `video/server/src/m66/multiJobEngine.ts`, `video/server/src/m66/m66.test.ts`

## 1. Isolation Guarantees Enforced

| Isolation Boundary | Mechanism | Negative Test Proof (`m66.test.ts`) |
|---|---|---|
| **Workflow & Checkpoints** | Independent `workflow_execution_id` + isolated M6.1 `jobs/<jobId>/work` & `tmp` | Live Experiments A & B separate `m6OsJobId` & `artifactNamespace` |
| **Artifact Ownership** | `assertJobArtifactOwnership(jobId, artifactId)` verifies `art.job_id === jobId` | Job B attempting to modify Job A's artifact throws `M66_CROSS_JOB_ARTIFACT_VIOLATION` |
| **Private Artifact Leakage** | `lookupSafeSharedCache` checks `private_artifacts` + owner/tenant | Other owner requesting private artifact rejected (`valid_authorization: false`) |
| **Resource Ownership** | `releaseResource(allocationId, jobId)` & `recordMeasuredUsage` enforce `row.job_id === jobId` | Job B releasing Job A's allocation throws `M66_ALLOCATION_OWNERSHIP_VIOLATION` |
| **Cancellation Ownership** | `cancelJob(jobId, actor, expectedOwnerId)` + per-job `AbortController` | Owner A cancelling Owner B's job throws `M66_CROSS_JOB_ACCESS_DENIED`; Exp D cancels only target job |
| **API Tenant/Owner Isolation** | `/api/m6/multijob/jobs/:id` & `/batches/:id` reject non-admin cross-owner access with `403` | `viewer` mutation returns `403 Forbidden` |
