# M6.10 — Final Recovery Experiment Report (Phase N)

**Execution Timestamp:** `2026-12-09T22:10:27Z`  
**Raw Evidence JSON:** `C:/Project/video/server/data/m610_recovery_evidence.json`  
**Test Environment:** Isolated temp directories & isolated SQLite database (`m610.test.ts` Phase N — zero production impact).

## Summary of All 8 Isolated Failure & Recovery Experiments
| # | Experiment | Injected Failure / Condition | Observed Outcome | Invariant Verified | Duration | Result |
|---|---|---|---|---|---|---|
| 1 | **Worker failure & recovery** | `WORKER_CRASH` (`exit_code=137`, `heartbeat_missed_ms=45000`) | `VERIFIED_RECOVERED` after post-recovery verification | No lost job state; verified before clearing | `181 ms` | **PASS** |
| 2 | **Transient rendering failure & retry** | `ffmpeg` exit code 1 transient pipe reset | `VERIFIED_RECOVERED` within bounded retry budget | Bounded retries; verified MP4 artifact | `98 ms` | **PASS** |
| 3 | **Checkpoint resume** | Failed `RENDER` stage after `RESEARCH`, `SCRIPT`, `VISUALIZATION` | `preserved_checkpoints: ["RESEARCH","SCRIPT","VISUALIZATION"]`, `regenerated_stages: ["RENDER"]` | Zero duplicate completed-stage execution | `< 1 ms` | **PASS** |
| 4 | **Resource pressure protection** | Synthetic `96% CPU` / `95% RAM` pressure | `level: CRITICAL`, `admit_new_jobs: false`, `effective_max_concurrent_renders: 1` | Admission control prevents OOM/overload | `79 ms` | **PASS** |
| 5 | **Artifact corruption detection** | Appended `CORRUPTED_BYTES` to isolated CAS blob `uart-1796854226488-52f9b1d9` | `integrity_status: MISMATCH` (`expected 6ce96b9a8a85, got 5bce34045b94`) | No corrupted artifact marked VERIFIED | `108 ms` | **PASS** |
| 6 | **Scientific contradiction blocking** | `SCIENTIFIC_VALIDATION` contradiction (`scientific_contradiction: true`) | `status: REFUSED`, `bypass_executed: false` | ZERO scientific QC bypass allowed | `85 ms` | **PASS** |
| 7 | **Cancellation during active work** | Cancelled `m6-1796854226609-95f7be` while `m6-1796854226617-b18e59` active + recovery on cancelled job | Target `CANCELLED`, sibling remained `QUEUED`, recovery `REFUSED` | No cross-job corruption; cancelled job never resurrected | `90 ms` | **PASS** |
| 8 | **Service restart & state recovery** | Closed SQLite DB & instantiated fresh `M671UnifiedCreateService` | Job `create-1796854227301-edf7a3` restored intact (`status: RUNNING`) | Persistent state survives restart | `914 ms` | **PASS** |

**All 8/8 recovery experiments PASSED** (`total_duration_ms = 1,712 ms`).
