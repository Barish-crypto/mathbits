# M6.2 Retry & Failure Policies Report (Phase G)

**Source:** `C:/Project/video/server/src/m62/workflowEngine.ts` (`classifyWorkflowError`, `computeRetryDelayMs`)  
**Tests:** `src/m62/m62.test.ts` + Phase O Controlled Transient Retry Test

## Categorized Retry Rules

- **Error Categories (8/8)**: `TRANSIENT`, `RESOURCE`, `VALIDATION`, `SCIENTIFIC`, `SECURITY`, `PERMANENT`, `CANCELLED`, `UNKNOWN`.
- **Backoff Strategies (3/3)**: `FIXED`, `LINEAR`, `EXPONENTIAL` strictly bounded by `[initial_delay_ms, maximum_delay_ms]`.
- **Hard Non-Retryable Guard**: `SCIENTIFIC`, `SECURITY`, `PERMANENT`, and `CANCELLED` errors are forbidden from auto-retry both at DAG validation time (`FORBIDDEN_AUTO_RETRY_CATEGORY`) and at runtime (`NEVER_RETRY_CATEGORIES`).
- **Attempt Persistence**: Every attempt (failed or succeeded) is persisted in `node_states[id].attempts[]` with `attempt_number`, timestamps, `duration_ms`, `error_category`, `retry_decision`, and any failed-attempt `artifact_ids`.
- **Failure Policies (5/5)**: `FAIL_FAST`, `CONTINUE_INDEPENDENT_BRANCHES`, `SKIP_OPTIONAL_NODE`, `REQUIRE_APPROVAL` (`WAITING`), `MARK_PARTIAL`.

## Verification Evidence

- Unit test verified: transient error retries and succeeds on attempt 2 (`retry_decision: "SCHEDULED_RETRY"`); optional node skips cleanly under `SKIP_OPTIONAL_NODE`; scientific error executes exactly once (`sciAttempts === 1`) and marks workflow `BLOCKED`.
- Live Phase O Controlled Transient Failure Test (`jobId: m6-1796826027590-ff631f`, `executionId: wfexec-1796826027593-6447f3`): injected transient timeout on `research_plan` attempt 1 → logged `NODE_RETRYING` event → succeeded on attempt 2 → workflow `COMPLETED`.
