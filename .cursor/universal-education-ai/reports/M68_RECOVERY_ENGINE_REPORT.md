# M6.8 Autonomous Recovery Engine Report

## Implementation
Implemented in `M68AutonomousRecoveryEngine` (`server/src/m68/recoveryEngine.ts`, table `m68_recovery_runs`).

## Eight Mandatory Preconditions Before Every Recovery Action
1. `failure_classified` — RCA diagnosis present and categorized.
2. `eligibility_validated` — Category is NOT in `STRICTLY_FORBIDDEN_AUTO_RECOVERY`.
3. `retry_budget_available` — Attempts for `(job_id, node_id)` strictly below `maxAttemptsPerNode` (default 3) and outside active cooldown.
4. `idempotency_validated` — Checkpoint & job/workflow state safe to replay without corrupting history.
5. `artifact_integrity_validated` — Existing upstream artifacts SHA256-verified (unless category is `ARTIFACT_CORRUPTION` triggering immutable rebuild).
6. `resource_available` — Free RAM/disk sufficient for safe execution.
7. `audit_event_recorded` — Append-only `RECOVERY_EVENT` emitted to telemetry store BEFORE mutation.
8. `post_recovery_verified` — Recovery is marked `VERIFIED_RECOVERED` **ONLY** when `outcome.executed && outcome.verified === true`; otherwise marked `FAILED`.

## Hard Safety Prohibitions (Enforced in Code & Tested)
- Strictly refuses auto-recovery (`status: "REFUSED"`, `action_type: "REFUSED_BY_POLICY"`) on:
  - `SCIENTIFIC_CONTRADICTION`, `MISSING_EVIDENCE`, `UNSUPPORTED_DOMAIN`
  - `AUTHENTICATION_FAILURE`, `PERMISSION_FAILURE`, `INVALID_WORKFLOW`, `DISK_FULL`, `LOCAL_MODEL_UNAVAILABLE`, `UNKNOWN`
- Refuses recovery on `CANCELLED` or `COMPLETED` jobs (`checkpoint.job_state_ok === false`) and `CANCELLED` workflows (`checkpoint.workflow_checkpoint_ok === false`).
- Rejects stale superseded attempt outputs via `registerAttempt()` / `isAttemptCurrent()`.
- Bounded exponential backoff with jitter via `computeExponentialBackoffMs()` and per-node cooldown.
- Never deletes historical artifacts or overwrites prior immutable versions.

## Verification
- Caught and fixed a real cancellation gate bug during testing (`!checkpoint.job_state_ok || !checkpoint.workflow_checkpoint_ok` added to recovery gate).
- Verified across Experiments A, B, C, E, F, and G + `server/src/m68/m68.test.ts`.
