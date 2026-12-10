# M7.5 Resource-Aware Visual Planning Report

**Source:** `C:/Project/video/server/src/m75/capabilitiesAndResources.ts` (`planM75ResourceAdaptation`)  
**Reused Module:** `C:/Project/video/server/src/m6/resourceScheduler.ts` (`M6ResourceScheduler`, `measureHostResources`)

## Measured Host Baseline (2026-12-10)

- **CPU:** `28` logical processors (`MEASURED`)
- **RAM:** `65,372 MB` total / `40,538 MB` free (`MEASURED`)
- **GPU:** `NVIDIA GeForce GTX 1660, 6144 MiB VRAM` (`MEASURED`, `gpu_used_for_render: false`)
- **M6.3 Budget:** `maxConcurrentJobs=3`, `maxConcurrentRenders=2`, `minFreeRamMb=256`

## Verified Adaptive Downgrade Rules (Zero Silent Scientific Change)

1. `m75_res_3d_to_2d_low_ram`: Free RAM `< 1024 MB` -> downgrades `TRUE_3D_RENDER` to `PURE_2D` while preserving governing equations & labels (`scientific_fidelity_preserved: true`).
2. `m75_res_scale_and_fps`: CPU `<= 4` cores or RAM `< 2048 MB` -> `renderScale=0.35, motionFps=12` (HUD text stays native crisp resolution).
3. `m75_res_preview_resolution`: Free RAM `< 512 MB` -> steps down to preview resolution with full logging.

All 3 downgrade paths verified under simulated low-RAM/low-CPU envelope in `m75.test.ts` test #3.
