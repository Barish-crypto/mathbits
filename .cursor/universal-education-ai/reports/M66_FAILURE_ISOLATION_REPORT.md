# M6.6 Failure Isolation Report

**Version:** M6.6  
**Date:** 2026-12-09  
**Source:** `video/server/src/m66/multiJobEngine.ts` (`classifyMultiJobFailure`, `recordJobFailure`)

## 1. Failure Categorization (12 Categories Covering All 10 Required Scenarios)

`RESEARCH_WORKER_CRASH`, `AGENT_TIMEOUT`, `RENDER_FAILURE`, `GPU_UNAVAILABLE`, `DISK_CAPACITY`, `ARTIFACT_INTEGRITY`, `WORKFLOW_VALIDATION`, `DB_INTERRUPTION`, `HEARTBEAT_LOST`, `CANCELLED_DURING_EXECUTION`, `SCIENTIFIC_BLOCKER`, `UNKNOWN`.

## 2. Session Failure Policies (4/4 Supported)

- **`CONTINUE_OTHER_JOBS`:** Isolates failure to the crashed job, releases its allocations/leases immediately, lets sibling jobs finish cleanly (session ends `PARTIAL`, never marking healthy jobs `FAILED`).
- **`FAIL_FAST_SESSION`:** Cancels remaining queued jobs in the session without marking completed/unrelated jobs `FAILED`.
- **`PAUSE_SESSION`:** Transitions session to `PAUSED` so remaining queued jobs halt until resumed.
- **`REQUIRE_APPROVAL`:** Transitions session to `REQUIRES_APPROVAL` for operator review.
- **Scientific Blocker Retry Guard:** `retryEligibleJob` refuses auto-retry when `last_failure_category === "SCIENTIFIC_BLOCKER"` (`M66_RETRY_BLOCKED_SCIENTIFIC`).

## 3. Live Experiment C Evidence (`mjs-1796829148103-44797e`)

- Injected crash in `m6-1796829148109-a355d4` → `FAILED` (`RESEARCH_WORKER_CRASH`, event `m66ev-1796829148181-baac07`, `allocationsReleased: true`, `session_action: ISOLATED_CONTINUE_OTHER_JOBS`).
- Sibling `m6-1796829148117-54978b` → **`COMPLETED`** (`40ms` measured CPU, `104MB` RSS).
- Session status → **`PARTIAL`** (zero false completions, zero unaffected jobs marked failed).
