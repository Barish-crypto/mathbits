# M6.10 — Workflow & Resource Abuse Protection Report (Phase H)

**Scope:** `server/src/m610/securityGuards.ts` (`M610AbuseLimits`), `server/src/m69/router.ts`, `server/src/m62/`, `server/src/m63/`, `server/src/m66/`, `server/src/m68/resourceProtector.ts`.

## 1. Documented & Configurable Limits (`GET /api/v1/security/limits`)
| Limit Key | Default | Env Override | Enforced On |
|---|---|---|---|
| `maxActiveJobs` | `8` | `M610_MAX_ACTIVE_JOBS` | `POST /api/v1/jobs`, M6.6 quotas |
| `maxQueuedJobs` | `32` | `M610_MAX_QUEUED_JOBS` | `POST /api/v1/jobs`, M6.3 scheduler |
| `maxWorkflowDepth` | `12` | `M610_MAX_WORKFLOW_DEPTH` | `validateWorkflowDagAbuseLimits()` |
| `maxDagNodes` | `40` | `M610_MAX_DAG_NODES` | `validateWorkflowDagAbuseLimits()` |
| `maxParallelWorkers` | `4` | `M610_MAX_PARALLEL_WORKERS` | M6.2/M6.3/M6.6 concurrency caps |
| `maxRetries` | `5` | `M610_MAX_RETRIES` | `validateWorkflowDagAbuseLimits()`, M6.8 retry budget |
| `minRenderDurationSec` | `15` | `M610_MIN_DURATION_SEC` | `POST /api/v1/jobs` |
| `maxRenderDurationSec` | `180` | `M610_MAX_DURATION_SEC` | `POST /api/v1/jobs` (live verified: 999s → `400`) |
| `maxTopicLength` | `240` | `M610_MAX_TOPIC_LENGTH` | `POST /api/v1/jobs` |
| `maxBatchJobs` | `12` | `M610_MAX_BATCH_JOBS` | `POST /api/v1/batches` |
| `maxArtifactSizeBytes` | `250 MB` | `M610_MAX_ARTIFACT_BYTES` | M6.4 / M6.10 guards |
| `maxUploadSizeBytes` | `25 MB` | `M610_MAX_UPLOAD_BYTES` | `validateUploadSecurity()` |
| `maxSubprocessTimeoutMs` | `180,000 ms` | `M610_MAX_SUBPROCESS_TIMEOUT_MS` | FFmpeg/FFprobe/TTS bounds |

## 2. Abuse Protections Verified
- **Infinite Workflow Loops / Cycles**: DFS cycle detector in both M6.2 and `validateWorkflowDagAbuseLimits()` rejects `A → B → A` cycles (`WORKFLOW_INVALID`).
- **Deep / Oversized DAGs**: Depth `15 > 12` and retries `99 > 5` rejected in `m610.test.ts`.
- **Duplicate Job Storms**: `Idempotency-Key` / `request_id` deduplication verified under concurrent `Promise.all` submission.
- **Resource Pressure Throttling**: M6.8 `ResourceProtector` enters `CRITICAL` with `admit_new_jobs = false` and `effective_max_concurrent_renders = 1` under synthetic 96% CPU / 95% RAM pressure (Phase N Exp #4).
- **Cancellation Responsiveness**: Active cancellation releases resource allocations cleanly without leaking locks (Phase N Exp #7).
