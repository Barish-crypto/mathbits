# M6.7.1 — Production Controls Report

**Endpoint:** `POST /api/create/jobs/:id/action` (Next.js proxy `dashboard/src/app/api/create/jobs/[id]/action/route.ts`)  
**Implementation:** `M671UnifiedCreateService.performAction` (`server/src/m671/service.ts`) + `CreateUnifiedStudio.tsx`

## 1. Implemented Real Backend Controls

| Control | Action Payload | Backend Services Invoked | Verified Behavior |
|---|---|---|---|
| **Pause job** | `{ action: "pause" }` | `workflowEngine.pauseExecution` + `controlPlane.transition(..., "PAUSED")` | Refuses terminal `COMPLETED`/`CANCELLED` (`409`); persists `PAUSED` |
| **Resume job** | `{ action: "resume" }` | `executeUnifiedJob(..., isRetry=true)` | Reuses verified checkpoints without duplicating M6.4 artifacts |
| **Cancel job** | `{ action: "cancel" }` | `workflowEngine.cancelExecution` + `m43Orchestrator.cancelJob` + `controlPlane.transition(..., "CANCELLED")` | Refuses already `COMPLETED` (`409`); persists `CANCELLED` |
| **Retry eligible job** | `{ action: "retry" }` | `executeUnifiedJob(..., isRetry=true)` | Idempotently reuses verified M6.4/M4.3 artifacts; refuses non-retryable `UNSUPPORTED_DOMAIN` / `SCIENTIFIC_BLOCKER` with HTTP `422` |
| **Retry eligible stage** | `{ action: "retry_stage", stageId }` | Resets eligible stage, increments `retry_count`, re-runs workflow | Refuses unknown stage (`404`) or non-retryable stage (`422`) |
| **View logs / DAG / Artifacts / Scientific QC / Technical QC** | Inspector tabs in `CreateUnifiedStudio` | Reads persisted `job.logs`, `job.audit_events`, `job.stages`, `job.artifacts`, `job.traceability`, `job.scientific_qc`, `job.technical_qc` | Always reflects backend SQLite state |

## 2. Authorization & Idempotency Verification

- `performAction` calls `getJobAuthorized` (owner/admin only) and explicitly rejects `role === "viewer"` with HTTP `403`.
- Verified in `server/src/m671/m671.test.ts`: retrying a job keeps `artifactRegistry.listArtifacts({ job_id }).total` strictly unchanged (`afterCount === beforeCount`).
