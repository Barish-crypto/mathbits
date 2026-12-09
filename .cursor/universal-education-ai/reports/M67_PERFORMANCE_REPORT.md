# M6.7 — Template Performance Intelligence Report

**Date:** 2026-12-09
**Source:** `C:/Project/video/server/src/m67/templateEngine.ts` (`getTemplatePerformance`)

## 1. Strict Epistemic Separation (`MEASURED` vs `ESTIMATED` vs `UNKNOWN`)

`TemplatePerformanceSummary` strictly partitions metrics into three separate sub-objects so measured telemetry can never be confused with static estimates or fabricated engagement numbers:

- **`measured`**: Computed exclusively from persisted `m67_template_executions` rows (`total_executions`, `completed_count`, `failed_count`, `blocked_count`, `workflow_success_rate`, `avg_render_duration_ms`, `avg_cpu_ms`, `avg_peak_ram_mb`, `avg_retry_frequency`, `qc_failure_categories`, `scientific_validation_failures`, `artifact_integrity_failures`, `paid_api_cost_usd: 0`).
- **`estimated`**: Declared template resource budget (`expected_cpu_units`, `expected_ram_mb`, `expected_disk_mb`).
- **`unknown`**: Explicitly marked `"UNKNOWN"` (`audience_engagement_rate`, `viewer_retention_curve`, `human_pedagogical_rating`). Never fabricated.

## 2. Live Measured Performance Data (4 Fresh M6.7 Experiments)

| Template@Version | Executions | Success Rate | Render Duration (ms) | Measured CPU (ms) | Peak RSS RAM (MB) | Paid Cost | Audience Engagement |
|---|---:|---:|---:|---:|---:|---:|---|
| `tpl-math-fourier-signal@1.0.0` | 1 | `1.00` | `36,326` | `21,219` | `114` | `$0` | `UNKNOWN` |
| `tpl-phys-electromagnetism@1.0.0` | 1 | `1.00` | `39,328` | `31,813` | `214` | `$0` | `UNKNOWN` |
| `tpl-bio-photosynthesis@1.0.0` | 1 | `1.00` | `25,385` | `11,547` | `210` | `$0` | `UNKNOWN` |
| `tpl-cs-neural-networks@1.0.0` | 1 | `1.00` | `28,230` | `11,359` | `205` | `$0` | `UNKNOWN` |

## 3. Promotion Safeguard

No template version is automatically promoted based on video count or throughput. Scientific accuracy and technical correctness remain hard constraints.
