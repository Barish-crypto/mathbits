# M8.11 — 15-State Persistent Job State Machine

## Canonical States (`server/src/m811/types.ts`)

`IDLE` → `QUEUED` → `SELECTING_TOPIC` → `RESEARCHING` → `PLANNING` → `GENERATING` → `COMPOSING` → `VALIDATING` → (`REPAIRING` → `VALIDATING` if safe auto-repairs run) → `RENDERING` → `EXPORTING` → `SAVING` → `COMPLETED` | `FAILED` | `CANCELLED`.

## Transition Guarantees

- Every transition is enforced by `assertValidM811Transition(from, to)` against `M811_VALID_TRANSITIONS`; illegal jumps (e.g., `IDLE -> COMPLETED` or `SELECTING_TOPIC -> RENDERING`) throw `INVALID_M811_STATE_TRANSITION`.
- Every transition is atomically persisted (`tmp` + `rename`) to `m811_jobs.json` with timestamp, stage duration, and detail message.

## Atomic Creation Lock, Idempotency & Crash Recovery

- **Atomic Creation Lock:** `activeJobByTenant` is acquired synchronously before the first `await`. Rapid double-clicks return the active job (`deduplicated: true, reason: "ACTIVE_LOCK_DEDUP"`) instead of spawning duplicate runs.
- **Idempotency Replay:** `Idempotency-Key` headers are indexed per tenant (`tenantId::key`), replaying the exact original job (`reason: "IDEMPOTENCY_REPLAY"`).
- **Backend Restart Recovery:** On startup (`loadAndRecoverStore()`), any persisted job stuck in an active state (`QUEUED`..`SAVING`) is cleanly transitioned to `FAILED` with `code: "RECOVERY_BACKEND_RESTART"` and `recoverable: true`, preventing permanent zombie locks.
- **Safe Bounded Retry:** Internal/API `POST /api/v1/autonomous-creator/jobs/:id/retry` transitions `FAILED -> QUEUED` with a hard cap of 2 retries.
