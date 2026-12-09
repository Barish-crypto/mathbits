# M6.6 Test & Regression Report

**Version:** M6.6  
**Date:** 2026-12-09

## 1. Regression Suite Comparison vs M6.5 Baseline

| Workspace / Check | M6.5 Baseline | M6.6 Result | Delta | Status |
|---|---|---|---|---|
| `video/server` (`npx tsc --noEmit`) | `0` errors | **`0` errors** | `0` | PASS |
| `video/server` (`npm test`) | `1,378` (`1,377` pass, `0` fail, `1` skip) | **`1,381` (`1,380` pass, `0` fail, `1` skip)** | `+3` M6.6 tests, `0` regressions | PASS |
| `video/dashboard` (`npx tsc --noEmit`) | `0` errors | **`0` errors** | `0` | PASS |
| `video/dashboard` (`npm test`) | `148` pass, `0` fail | **`149` pass, `0` fail** | `+1` M6.6 smoke test | PASS |
| `video/dashboard` (`npm run build`) | Exit `0` (188 routes) | **Exit `0` (191 routes)** | `+4` M6.6 proxy routes | PASS |
| UEAI (`npm run audit-fs` + `npm test`) | `15/15` skills, `135/135` pass | **`15/15` skills, `135/135` pass** | `0` | PASS |

## 2. M6.6 Test Coverage Matrix (`video/server/src/m66/m66.test.ts` + `dashboardSmoke.test.ts`)

- Multi-job sessions & partial batch acceptance (invalid item rejected, in-batch duplicate deduplicated, valid items accepted).
- Atomic SQLite dispatch (`m66_dispatch_leases`) & bounded concurrency (`WAITING_FOR_RESOURCE` instead of `FAILED`).
- Idempotency deduplication vs intentional duplicates with distinct keys.
- Fair scheduling (`PRIORITY` with starvation-preventing aging, `FAIR_SHARE` owner penalty, explainable decisions).
- Per-job resource quotas & cross-job resource release violation (`M66_ALLOCATION_OWNERSHIP_VIOLATION`).
- Cross-owner job cancellation denial (`M66_CROSS_JOB_ACCESS_DENIED`) & cross-job artifact ownership violation (`M66_CROSS_JOB_ARTIFACT_VIOLATION`).
- Failure isolation (`RESEARCH_WORKER_CRASH` under `CONTINUE_OTHER_JOBS`), resource cleanup, safe retry, and scientific blocker retry guard.
- Late worker result rejection (`REJECTED_STALE`, `REJECTED_DUPLICATE`, `REJECTED_CANCELLED`).
- Batch pause / resume / cancel lifecycle.
- 7-condition safe shared cache reuse (blocks private data leakage + blocks stale artifacts after M6.5 claim revision) + cross-job claim invalidation (`auto_rewritten_videos: false`).
- Real persisted observability snapshot + API RBAC (`viewer` → `403`).
- Dashboard API proxies & `M66MultiJobPanel` real-state rendering smoke check.
