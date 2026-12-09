# M5 — Resource Intelligence Report (Phase N)

**Sources:** `C:/Project/video/server/src/m5/productionPlanner.ts`, `C:/Project/video/server/src/m5/autonomousSystem.ts`

## 1. Execution Profile & Enforced Budget
- **Profile:** `FREE / LOCAL-FIRST`
- **Hard invariants:** `freeLocalOnly: true`, `allowPaidProviders: false`, `paidProviderCalls: 0` (verified on every live experiment).
- **GPU transparency:** `gpuUsed: false`, `gpuTimeMs: null` — all rendering runs deterministically on local CPU (software 2D RGBA + CPU 3D Z-buffer + FFmpeg libx264). Estimated utilization is NEVER reported as measured usage.

## 2. Actual Measured Resource Telemetry (Live Experiments)
| Experiment | Job ID | CPU Wall Time | Render Time | Peak Process RSS | Rendered Frames | Cached Frames | Disk JSON Artifacts | Final MP4 Size | Paid API Calls | Budget Exceeded |
|------------|--------|---------------|-------------|------------------|-----------------|---------------|---------------------|----------------|----------------|-----------------|
| Exp A (Math, 2 variants + refinement) | `m5-1796821681622-5101b6` | 164,222 ms | 164,094 ms | 123 MB | 6,240 | 0 | 230,111 B | 5,868,910 B | 0 ($0.00) | `false` |
| Exp B (Physics, 3D) | `m5-1796821845846-c0fe4e` | 92,052 ms | 91,962 ms | 157 MB | 3,120 | 0 | 160,932 B | 3,758,473 B | 0 ($0.00) | `false` |
| Exp C (Biology, 3D) | `m5-1796821937900-ebb941` | 75,151 ms | 75,055 ms | 168 MB | 3,120 | 0 | 169,757 B | 4,529,740 B | 0 ($0.00) | `false` |
| **Total** | **3 Live Jobs** | **331.4 s** | **331.1 s** | **168 MB max** | **12,480 frames** | **0** | **560,800 B** | **14,157,123 B** | **0 ($0.00)** | **`false`** |
