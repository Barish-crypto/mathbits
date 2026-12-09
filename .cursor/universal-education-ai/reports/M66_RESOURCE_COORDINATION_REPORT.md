# M6.6 Cross-Job Resource Coordination Report

**Version:** M6.6  
**Date:** 2026-12-09  
**Source:** `video/server/src/m66/multiJobEngine.ts` (`reserveResource`, `recordMeasuredUsage`, `releaseResource`, `releaseAllJobResources`)

## 1. M6.3 Scheduler Integration & Persistent Accounting

- `reserveResource()` never bypasses M6.3 `M6ResourceScheduler` for `active_jobs` / `render_workers`: it checks live scheduler snapshot capacity, acquires a real `M6ResourceLease` (`lease-*`), and persists an `m66_resource_allocations` row (`alloc-*`) bound to `job_id`, `owner_id`, and `scheduler_lease_id`.
- Enforces both global category limits (`concurrencyLimits`) and per-job budgets (`max_cpu_units`, `max_ram_mb`, `max_vram_mb`, `max_render_workers`).
- **Owner-Enforced Release:** `releaseResource(allocationId, requestingJobId)` verifies `row.job_id === requestingJobId` and throws `M66_ALLOCATION_OWNERSHIP_VIOLATION` on cross-job tampering.

## 2. Measured vs Estimated Resource Separation

Each allocation stores separate columns:
- **Estimated:** `estimated_cpu_units`, `estimated_ram_mb`, `estimated_vram_mb`.
- **Measured:** `measured_cpu_ms`, `measured_peak_ram_mb` recorded via `recordMeasuredUsage`.
- **Live Measured Examples (Experiment A):**
  - `m6-1796829080452-c438fd` (Fourier series MP4): `measured_cpu_ms = 38,758`, `measured_peak_ram_mb = 107 MB`, `active_allocations = 0` (released).
  - `m6-1796829080462-b1a97e` (Photosynthesis MP4): `measured_cpu_ms = 65,897`, `measured_peak_ram_mb = 96 MB`, `active_allocations = 0` (released).
