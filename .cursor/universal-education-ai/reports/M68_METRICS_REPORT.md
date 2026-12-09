# M6.8 System & Production Metrics Report

## Implementation
Implemented in `M68MetricsCollector` (`server/src/m68/metricsCollector.ts`), persisted to `m68_metric_samples` and `m68_m4_production_metrics`.

## Measurement Status Discipline
Every `MetricRecord` records: `value`, `unit`, `timestamp`, `measurement_source`, `collection_method`, `status` (`MEASURED | ESTIMATED | UNKNOWN | NOT_AVAILABLE`), and `sampling_interval_ms`.
- Unavailable metrics NEVER substitute `0`; they explicitly return `value: null` with `status: "NOT_AVAILABLE"` or `"UNKNOWN"`.

## System & Resource Metrics (Phase D)
| Category | Metrics Collected | Source / Method | Status on Current Host |
|---|---|---|---|
| CPU | `system.cpu.utilization_pct`, `process.cpu.utilization_pct`, `system.cpu.cores` | `node:os.cpus` delta times, `process.cpuUsage` | `MEASURED` |
| Memory | `system.memory.used_pct`, `system.memory.total_mb`, `used_mb`, `available_mb`, `process.memory.rss_mb` | `node:os`, `process.memoryUsage` | `MEASURED` |
| GPU / VRAM | `system.gpu.utilization_pct`, `system.gpu.vram_used_mb`, `system.gpu.vram_available_mb` | `host_gpu_probe` | `NOT_AVAILABLE` (`value: null` — CPU-only host) |
| Disk | `system.disk.free_gb`, `used_pct`, `total_gb`, `storage.artifacts.total_bytes` | `fs.statfsSync`, M6.4 `getStorageUsage()` | `MEASURED` |
| Process | `process.workers.active`, `process.ffmpeg.count`, `process.ffprobe.count`, `process.inference.count` | M6.8 worker registry / subprocess counters | `MEASURED` |
| Network | `network.request.failures` | Live API/dependency failure counter | `MEASURED` |

## M4 Production Stage Metrics (Phase E)
Per-job structured capture across all 8 M4 areas:
- Research (`duration_ms`, `source_count`, `consulted_source_count`, failures)
- Script (`duration_ms`, `validation_failures`, `unsupported_claims`, `revision_count`, `segment_count`)
- Visualization & Animation (`scene_generation_duration_ms`, `frame_count`, `simulation_failures`, `unsupported_domain`)
- Audio & Subtitles (`narration_duration_sec`, `cue_count`, `out_of_range_cues`, `timing_mismatches`)
- Rendering (`duration_ms`, `encoding_profile`, `frame_rate`, `resolution`, `video_bitrate_bps`, `audio_bitrate_bps`, `ffmpeg_exit_code`)
- Quality Control — **strictly separated** into `technical_qc_verdict`, `scientific_qc_verdict`, `human_review_status`, `integrity_status`, and `failed_quality_gates` (never collapsed into a misleading composite score).

## Verification
- Verified in `server/src/m68/m68.test.ts` (asserting GPU `NOT_AVAILABLE` + `null` and separated QC verdicts).
- Exposed via `GET /api/m6/observability/metrics` and `/m6#m68-observability` Views 7, 9, 11, and 15.
