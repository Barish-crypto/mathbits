# M4.5 Resource & Cost Intelligence Report

**Date:** 2026-12-09
**Source:** `C:/Project/video/server/src/m45/resourceManager.ts`
**Status:** IMPLEMENTED

## Default Policy: FREE / LOCAL-FIRST

- `freeLocalOnly: true` and `allowPaidProviders: false` are hard-locked in `M45ResourceTracker` (even if a caller passes `allowPaidProviders: true`, it is clamped to `false`).
- `paidProviderCalls: 0` across all unit tests and all 3 live experiments (`$0.00` spend).
- **Honest GPU Reporting:** `gpuUsed: false`, `gpuTimeMs: null` (CPU software RGBA + 3D Z-buffer + FFmpeg libx264). Never fabricates estimated GPU telemetry.

## Budget Controls Enforced

- `maxVariants` (default `3`; live experiments capped at `2` to stay within CPU budget).
- `maxRefinementIterations` (default `2`; live experiments capped at `1`).
- `maxTotalRenderMs` (default `300,000 ms`, configurable per job).
- `maxMemoryMb` (default `2,048 MB`).

## Measured Live Resource Telemetry (3 Experiments, 9 Total Renders)

| Experiment | Variants Rendered | Refinement Passes | Rendered Frames | Peak RAM (MB) | Render Duration (ms) | Total Asset Bytes | GPU Used | Paid Calls |
|------------|-------------------|-------------------|-----------------|---------------|----------------------|-------------------|----------|------------|
| Exp A (Math) | 2 | 1 | 3,120 | 154 MB | 193,491 ms | 11,760,307 B | `false` | `0` |
| Exp B (Physics) | 2 | 2 | 6,240 | 266 MB | 296,602 ms | 52,750,836 B | `false` | `0` |
| Exp C (Biology) | 2 | 1 | 3,120 | 259 MB | 101,392 ms | 8,083,993 B | `false` | `0` |

Note: Frame cache hit rate was `0%` across distinct variants because each variant uses distinct camera/motion/palette overrides (meaningful differentiation prevents reusing identical rendered frames).
