# M6 Job Control Plane Report (Phase B)

**Source:** `C:/Project/video/server/src/m6/jobControlPlane.ts`  
**Tests:** `src/m6/m6.test.ts` ("Phase B — Job Control Plane & State Persistence")

## 1. Lifecycle State Machine

Implemented all **10 primary states**:
`CREATED → VALIDATING → PLANNING → RESEARCHING → KNOWLEDGE_VALIDATION → PRODUCTION_PLANNING → PRODUCING → RENDERING → QUALITY_CONTROL → COMPLETED`

Implemented all **8 alternative states**:
`WAITING_FOR_RESOURCE`, `WAITING_FOR_APPROVAL`, `PAUSED`, `CANCELLING`, `CANCELLED`, `FAILED`, `BLOCKED`, `PARTIAL`.

All transitions are validated against `VALID_TRANSITIONS`; illegal transitions throw `Illegal job state transition for <jobId>: <from> -> <to>`.

## 2. Hard Invariants Enforced

| Requirement | Implementation Evidence |
|---|---|
| Stable job IDs | `m6-<timestamp>-<6-hex>` validated by `assertSafeId` |
| Idempotent submission | `outputs/m6/idempotency.json` maps `idempotencyKey → jobId`; duplicate key returns existing record (`deduplicated: true`) |
| Persistent state | Atomic per-job `outputs/m6/jobs/<jobId>/job.json` |
| Stage checkpoints | `recordCheckpoint(jobId, stage, status, durationMs, artifactIds)` persisted on `job.checkpoints` |
| Job-level locking | Exclusive file creation (`wx` flag) on `outputs/m6/jobs/<jobId>/job.lock` containing `{ pid, acquiredAt }` |
| Audit events | Append-only JSONL `outputs/m6/job_audit.jsonl` recording every create, transition, and recovery event |
| No fake completion | `assertCanComplete` refuses `COMPLETED` if `artifactIds.length === 0`, `independentQaVerdict === "FAILED"`, or `requireFinalVideo && !finalVideo` |

## 3. Live Verification

- Unit test confirmed: idempotent reuse, illegal transition rejection (`CREATED → COMPLETED`), refusal to complete without artifacts/QA, lock conflict rejection, and lock release.
- Live Phase N run created 3 persistent jobs (`m6-1796824597956-1cb790`, `m6-1796824597962-6f9bd2`, `m6-1796824597966-05a852`), logged every stage transition to `job_audit.jsonl`, and cleanly released all 3 locks (`recoverySweepAfterBatch.staleLocksReleased = []`).
- During Phase N debugging, the Control Plane genuinely refused to mark Job C `COMPLETED` when M4.3 failed `timeline_synchronization` (`Refusing COMPLETED ... Independent QA verdict is FAILED`), proving zero fake-pass behavior.
