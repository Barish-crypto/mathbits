# M6.8 Multi-Layer Health Monitoring Report

## Implementation
Implemented in `M68HealthMonitor` (`server/src/m68/healthMonitor.ts`) with bounded per-probe timeouts and TTL response caching (`cacheTtlMs = 5000ms`) to prevent health-check storms.

## 27 Real Component Probes Across 3 Layers
Each probe explicitly separates:
- `process_alive`
- `process_responsive`
- `dependency_available`
- `production_capability_verified`
- `status`: `HEALTHY | DEGRADED | UNHEALTHY | UNKNOWN | NOT_CONFIGURED`

### M6 Operating System (7 probes)
1. `m6_job_control` — reads live M6.1 jobs
2. `m6_workflow_engine` — inspects M6.2 persisted workflow execution store
3. `m6_resource_scheduler` — verifies M6.3 free RAM & concurrency budgets
4. `m6_artifact_registry` — queries M6.4 storage usage & blob count
5. `m6_knowledge_engine` — queries M6.5 sources, claims & contradiction counts
6. `m6_multijob_dispatcher` — inspects M6.6 active job contexts
7. `m6_template_registry` — verifies M6.7 68-template catalog

### M4 Production Engine (11 probes)
1. `m4_research`, 2. `m4_scientific_validation`, 3. `m4_script_engine`, 4. `m4_storyboard_engine`, 5. `m4_domain_plugins` (live `runDomainPipeline("Fourier series")` verification), 6. `m4_visualization`, 7. `m4_animation`, 8. `m4_audio`, 9. `m4_subtitles`, 10. `m4_rendering` (live `ffmpeg -version`), 11. `m4_quality_control` (live `ffprobe -version`).

### Infrastructure (9 probes)
1. `infra_api`, 2. `infra_database` (live SQLite `SELECT 1`), 3. `infra_storage` (disk write/stat probe), 4. `infra_ffmpeg`, 5. `infra_ffprobe`, 6. `infra_gpu_backend` (honestly `NOT_CONFIGURED` on CPU-only host), 7. `infra_cpu_fallback` (`HEALTHY`), 8. `infra_local_model_runtime` (probes local Ollama only when configured; otherwise `NOT_CONFIGURED`), 9. `infra_worker_pools` (live M6.8 worker registry).

## Live Result
- Live `GET http://127.0.0.1:3002/api/m6/observability/health` verified `overall_status = HEALTHY` across `m6: 7`, `m4: 11`, `infra: 9`.
- Unit test verified TTL cache hit (`cached: true`) on consecutive calls.
