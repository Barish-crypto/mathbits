# M6.8 Create Integration Report

## Summary
M6.8 observability and autonomous recovery are fully integrated into the unified Create production pipeline (`server/src/m671/service.ts`, `server/src/m671/types.ts`, `server/src/m671/index.ts`, and `dashboard/src/components/CreateUnifiedStudio.tsx`).

## Backend Wiring
- `M671UnifiedCreateService` attaches `observability: M68ObservabilityRecoveryService` (singleton via `getSharedM68Service()`).
- Before acquiring an M6.3 job lease, Create evaluates M6.8 resource pressure (`evaluatePressureNow()`).
- Every Create execution creates a root distributed trace span (`trace_id`, `correlation_id`) and per-stage child spans separating `queue_wait_ms` from `execution_duration_ms`.
- Stage completions persist M4 production metrics (`recordM4ProductionMetrics`) and structured redacted logs.
- Recoverable stage failures automatically invoke M6.8 Incident → RCA → Bounded Checkpoint Recovery → Post-Recovery Verification; unrecoverable/scientific failures are never bypassed.
- `refreshPersistentJob()` populates `job.observability` (`M68JobObservabilityView`), and `GET /api/m6/observability/jobs/:id` enforces cross-job ownership isolation via `getJobAuthorized()`.

## Frontend `/create` UI (`CreateUnifiedStudio.tsx`)
- Real-time M6.8 Telemetry & Recovery Bar shows `queue_wait_ms`, `execution_duration_ms`, retry count, worker state, resource pressure level, active incident warnings, and honest `RECOVERY` badge (`NONE | RECOVERING | VERIFIED_RECOVERED | RECOVERY_FAILED | RECOVERY_REFUSED`).
- Added Tab `7. M6.8 Trace & Recovery` showing distributed trace spans, incidents + RCA causes, and full Recovery History with preserved checkpoints and post-recovery verification detail, plus deep link to `/m6#m68-observability`.
- Zero simulated timer progress; recovery is shown as `VERIFIED_RECOVERED` only after backend verification.

## Live Verification (Experiment G)
- Submitted real Create job via `POST http://127.0.0.1:3002/api/create/jobs` (`create-1796851528416-d94f0a`).
- Injected controlled one-shot recoverable failure at `RENDER`.
- Backend detected incident `inc-1796851542515-80bc8298`, ran recovery `rec-1796851542546-b21aee96` preserving 16 upstream checkpoints, rendered fresh 1920×1080 20s MP4 (`762,053 B`, 5-way bit-exact SHA256 `a06391a849c90f84c48bd3bf08bf30818d80290443ce90f5177fe1b9fd341c36`), re-ran QC, and returned `recovery_status: "VERIFIED_RECOVERED"` via Create API.
