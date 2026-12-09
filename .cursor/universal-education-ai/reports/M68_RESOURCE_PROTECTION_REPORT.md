# M6.8 Resource Pressure Protection Report

## Implementation
Implemented in `M68ResourceProtector` (`server/src/m68/resourceProtector.ts`) integrated with M6.3 `M6ResourceScheduler` (`server/src/m6/resourceScheduler.ts`) and M6.7.1 Create submission/execution (`server/src/m671/service.ts`).

## Configurable Thresholds & Hysteresis
| Resource | Escalation Threshold | Recovery Threshold (Hysteresis) |
|---|---|---|
| CPU utilization | `>= 85%` (`HIGH`), `>= 95%` (`CRITICAL`) | `<= 70%` |
| RAM utilization / Free RAM | `>= 85%` or `< 512 MB` (`HIGH`/`CRITICAL`) | `<= 75%` and `>= 512 MB` |
| Disk utilization / Free Disk | `>= 92%` or `< 2 GB` (`CRITICAL`) | `<= 85%` and `>= 2 GB` |
| Render queue depth | `>= max_render_queue` (`ELEVATED`) | `< max_render_queue` |
| Lease expiry | `> lease_expiry_ms` | Auto-reaps genuinely expired M6.3 leases |
| Cooldown window | `cooldown_ms` | Prevents rapid pause/resume oscillation |

## Protection Actions
- `ADMISSION_CONTROL_HOLD_NEW_JOBS` (`admit_new_jobs = false` under `HIGH`/`CRITICAL`)
- `CAP_CONCURRENT_RENDERS_1` (`effective_max_concurrent_renders = 1`)
- `PAUSE_LOW_PRIORITY_AT_CHECKPOINT` (`pause_low_priority_jobs = true`)
- `CPU_FALLBACK_VERIFIED` (`use_cpu_fallback = true` on CPU-only host)
- `RELEASED_N_EXPIRED_LEASES` when stale scheduler leases exceed `lease_expiry_ms`

## Live Evidence (Experiment D)
- Baseline: `NORMAL`
- Bounded non-destructive synthetic pressure (`cpu_pct: 96, ram_used_pct: 95`): escalated to `CRITICAL`, `admit_new_jobs: false`, `effective_max_concurrent_renders: 1`, `pause_low_priority_jobs: true`.
- Immediately after pressure cleared: `cooldown_held: true` (hysteresis prevented oscillation).
- After cooldown window elapsed: recovered cleanly to `NORMAL`, `admit_new_jobs: true`.
