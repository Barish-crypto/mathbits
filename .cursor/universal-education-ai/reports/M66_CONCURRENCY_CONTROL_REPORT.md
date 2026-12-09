# M6.6 Global Concurrency Control Report

**Version:** M6.6  
**Date:** 2026-12-09  
**Source:** `video/server/src/m66/fairScheduler.ts` (`computeSafeGlobalConcurrencyLimits`), `video/server/src/m66/multiJobEngine.ts`

## 1. Independent Limits Across All 10 Worker Categories

Measured live workstation host (`28` CPU cores, `65,372 MB` RAM, `gpu_available: false`):

| Worker Category | Safe Default Derivation | Live Experiment Limit |
|---|---|---|
| `active_jobs` | `clamp(1..4, floor(cpuCores/2))` | `2` (bounded live cap) |
| `active_workflows` | `safeJobs` | `4` |
| `workflow_nodes` | `max(2, safeJobs * 2)` | `8` |
| `research_workers` | `max(2, safeJobs)` | `4` |
| `ai_agent_workers` | `max(2, safeJobs)` | `4` |
| `cpu_workers` | `clamp(2..8, cpuCores)` | `4` |
| `gpu_workers` | `host.gpuAvailable ? 1 : 0` | `0` (honestly CPU-only) |
| `render_workers` | `cores >= 8 && freeRam >= 4096 ? 2 : 1` | `1` (bounded live cap) |
| `audio_workers` | `max(1, safeRenders)` | `2` |
| `model_inference_workers` | `clamp(1..2, safeJobs)` | `2` |

## 2. Backpressure Without False Failure

When capacity is exhausted (`active + units > limit` or M6.3 scheduler full), `claimNextEligibleJob` transitions eligible jobs to **`WAITING_FOR_RESOURCE`** and logs `DEFERRED_RESOURCE` / `DEFERRED_QUOTA` — never marking queued jobs `FAILED`. Verified in `m66.test.ts` (Test 1).
