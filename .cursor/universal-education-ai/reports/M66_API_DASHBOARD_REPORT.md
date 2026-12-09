# M6.6 API & Dashboard Integration Report

**Version:** M6.6  
**Date:** 2026-12-09  
**Sources:**
- Backend API: `video/server/src/api/routes.ts`
- Dashboard API Proxies: `video/dashboard/src/app/api/m6/multijob/{overview/route.ts,batches/route.ts,batches/[batchId]/action/route.ts,jobs/[jobId]/action/route.ts}`
- Dashboard Panel: `video/dashboard/src/components/M66MultiJobPanel.tsx` (mounted in `video/dashboard/src/app/m6/page.tsx`)
- Smoke Test: `video/dashboard/src/lib/dashboardSmoke.test.ts`

## 1. Backend REST Endpoints

| Method | Path | Authorization | Operation |
|---|---|---|---|
| `GET` | `/api/m6/multijob/overview` | Authenticated (owner-scoped for non-admin) | Real persisted observability, queue, batches, scheduler decisions, allocations, failures |
| `POST` | `/api/m6/multijob/jobs` | Operator/Admin (`viewer` → `403`) | Idempotent single-job submission |
| `POST` | `/api/m6/multijob/batches` | Operator/Admin (`viewer` → `403`) | Batch submission with partial acceptance & scheduling policy |
| `GET` | `/api/m6/multijob/batches/:batchId` | Owner/Admin (`403` cross-owner) | Batch detail & per-job contexts |
| `POST` | `/api/m6/multijob/batches/:batchId/action` | Operator/Admin (`viewer` → `403`) | `pause` / `resume` / `cancel` batch |
| `GET` | `/api/m6/multijob/jobs/:jobId` | Owner/Admin (`403` cross-owner) | Job detail, allocations, node attempts, decisions, failures, M6.4 artifacts |
| `POST` | `/api/m6/multijob/jobs/:jobId/action` | Operator/Admin (`viewer` → `403`) | `pause` / `resume` / `cancel` / `retry` job |

## 2. Dashboard UI Verification

- Displays real `QUEUED`, `WAITING_FOR_RESOURCE`, `ACTUALLY_RUNNING`, `COMPLETED`, `FAILED`, `CANCELLED` counters — never simulates running jobs.
- Renders live batch submission form, 10-category worker utilization bars, per-job control buttons, batch controls, and persisted scheduler decision explanations.
- Verified with `npx tsc --noEmit` (`0` errors), `npm test` (`149/149` pass), and `npm run build` (`191/191` routes compiled cleanly, exit `0`).
