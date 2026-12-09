# M6.10 — Multi-Job Isolation & Reliability Report (Phase J)

**Scope:** M6.6 Multi-Job Engine (`server/src/m66/`), M6.7.1 Create Service (`server/src/m671/`), M6.4 Artifact Registry (`server/src/m64/`), M6.8 Observability (`server/src/m68/`), M6.9 Unified API (`server/src/m69/router.ts`).

## 1. Verified Isolation Guarantees
| Dimension | Verification Method | Evidence / Result | Status |
|---|---|---|---|
| **Job State Isolation** | `m610.test.ts` + `m66.test.ts` | User A & User B concurrent jobs have separate IDs, workspaces, and states | **VERIFIED** |
| **Workflow State Isolation** | `m69.test.ts` + `m610.test.ts` | `/api/v1/workflows/executions` filters by `owner_id` (`403` on foreign execution) | **VERIFIED** |
| **Artifact Ownership** | `m64.test.ts` + `m610.test.ts` | Content deduplication preserves independent `owner_id` & `job_id` rows; cross-user download → `403` | **VERIFIED** |
| **Resource Allocation Ownership** | `m66.test.ts` + `m610.test.ts` | Cancelling `jA` releases ONLY `jA`'s allocations (`status === "RELEASED"`); `jB` unaffected | **VERIFIED** |
| **Cancellation Isolation** | `m610.test.ts` Phase J & Phase N Exp #7 | Cancelling `m6-1796854226609-95f7be` left `m6-1796854226617-b18e59` in `QUEUED` | **VERIFIED** |
| **Failure Isolation** | `m66.test.ts` + `m68.test.ts` | Injected failure on job 1 does not corrupt sibling job 2 | **VERIFIED** |
| **Trace & Log Separation** | `m610.test.ts` + Live 5-Domain E2E (SEC-001 fix) | User B receives `403` on User A's `?jobId=` logs/traces AND sees zero User A records in lists | **VERIFIED** |
| **Recovery Isolation** | `m610.test.ts` Phase N | Recovery on cancelled job returns `REFUSED`; sibling jobs untouched | **VERIFIED** |
