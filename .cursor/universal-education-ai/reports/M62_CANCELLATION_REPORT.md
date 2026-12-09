# M6.2 Cancellation & Pause Report (Phase J)

**Source:** `C:/Project/video/server/src/m62/workflowEngine.ts` (`pauseExecution`, `cancelExecution`)  
**Tests:** `src/m62/m62.test.ts` + Phase O Controlled Cancellation Race Test

## Race-Safe Cancellation Mechanics

- `cancelExecution(executionId, reason)` atomically persists `cancel_requested = true` and `status = "CANCELLING"`, triggers the execution's `AbortController`, propagates cancellation recursively to all active child subworkflows (`childExecutions`), waits safely via `Promise.allSettled` for in-flight workers, marks remaining non-terminal nodes `CANCELLED`, persists terminal `status = "CANCELLED"`, and syncs `CANCELLING → CANCELLED` into M6.1 `M6JobControlPlane`.
- **Late Worker Protection**: Before writing any node result, `executeNode()` re-reads persisted `execution.json`; if `cancel_requested || status === "CANCELLING" || status === "CANCELLED"`, the late worker result is discarded and logged as `LATE_RESULT_IGNORED`. A cancelled workflow can **never** flip to `COMPLETED`.

## Verification Evidence

- Unit test (`wf-cancel-race`): cancelled while `slow_node` was in-flight and immediately resolved the late worker → final workflow status `CANCELLED`, `after_slow` status `CANCELLED`.
- Live Phase O Controlled Cancellation Race Test (`jobId: m6-1796826028798-6394b2`, `executionId: wfexec-1796826028800-7e8994`): `finalWorkflowStatus: "CANCELLED"`, `m61JobStatus: "CANCELLED"`, `lateResultIgnoredOrCancelled: true`.
