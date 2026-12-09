# M6 Observability & Reliability Report (Phase I)

**Source:** `C:/Project/video/server/src/m6/observability.ts`  
**Telemetry File:** `C:/Project/video/server/outputs/m6/os_telemetry.jsonl`  
**API Endpoint:** `GET /api/m6/status`

## 1. Measured Runtime Observability

`M6ObservabilityHub` collects and serves strictly measured runtime data (no invented numbers):
- Structured JSONL logs (`os_telemetry.jsonl`) with automatic secret redaction (`redactSecrets`) before writing to disk.
- Job lifecycle counts by status (`jobCountsByStatus`).
- Stage execution durations (`Node <id> -> COMPLETED|FAILED (<ms>ms)`).
- Real queue latency (`avgQueueWaitMs`), render duration (`avgRenderDurationMs`), retry counts (`totalRetries`), and categorized failure counts (`failureCategories`).
- Real host CPU/RAM/RSS snapshots from `M6ResourceScheduler`.
- Artifact count & integrity status (`artifactCount`).
- Health status classification (`HEALTHY` | `DEGRADED` | `CRITICAL`) derived from measured free RAM and failure rate.

## 2. Live Diagnostic Snapshot (Phase N)

Captured from `outputs/m6/m6_live_multijob_summary.json` after completing all 3 jobs:
- `health`: `HEALTHY`
- `totalJobsSubmitted`: `3`, `totalJobsCompleted`: `3`, `totalJobsFailed`: `0`, `totalJobsBlocked`: `0`
- `avgQueueWaitMs`: `22,751 ms` (Job A: `0 ms`, Job B: `0 ms`, Job C: `68,253 ms`)
- `avgRenderDurationMs`: `112,371 ms`
- `totalRetries`: `0`
- `artifactCount`: `18`
- `host`: `28` CPU cores, `65,372 MB` total RAM, `42,633 MB` free RAM, `248 MB` process RSS, `gpuAvailable: false`.
