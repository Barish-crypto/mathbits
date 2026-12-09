# M4.4 Performance & Rendering Telemetry Report

**Source Paths:** `C:/Project/video/server/src/m44/renderer.ts`, `C:/Project/video/server/src/m44/assetManager.ts`  
**Host:** Intel Xeon E5-2680 v4 (14C/28T @ 2.40GHz) · NVIDIA GTX 1660 (detected, **not used** — `gpuUsed: false`) · Node v24.22.1 · FFmpeg 9.1

## 1. Measured Live Production Metrics (52s · 1080×1920 · 30 FPS Output · `renderScale=0.5` · `motionFps=24`)

| Experiment | Backend | Frames Total | Rendered | Cached | Dropped | Render Time | Render FPS | Peak RSS RAM | Intermediate Bitrate | Final MP4 Bitrate | Total 16-Stage Job Time |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| **Math: Quadratic (2D)** | `cpu_software_2d_3d_rgba_ffmpeg` | 1,248 | 1,248 | 0 | **0** | 22.49 s | **55.50 fps** | 136 MB | 2,338 kbps | **931 kbps** | 40.94 s |
| **Physics: Projectile (3D)** | `cpu_software_2d_3d_rgba_ffmpeg` | 1,248 | 1,248 | 0 | **0** | 30.91 s | **40.37 fps** | 186 MB | 1,985 kbps | **738 kbps** | 49.67 s |
| **Biology: DNA Helix (3D)** | `cpu_software_2d_3d_rgba_ffmpeg` | 1,248 | 900 | **348** | **0** | 20.29 s | **61.51 fps** | 200 MB | 2,470 kbps | **1,182 kbps** | 38.64 s |

## 2. Implemented Performance Features
- **Static Backdrop Caching**: Vertical gradient background buffer pre-computed once per render and cloned via `Uint8ClampedArray.set()`.
- **Frame Signature Deduplication**: Identical consecutive scientific/camera frames reuse the prior raw RGBA buffer (`348` cache hits in Biology!).
- **Zero Temp-PNG Disk Bloat**: Streams RGBA directly to FFmpeg `pipe:0` instead of writing 1,248 PNG files to disk.
- **Checkpoint Resume (`resumeIfValid`)**: Reuses existing FFprobe-verified clips without re-rendering (verified in `m44.test.ts`).
- **Parallel Independent Scene Queue (`renderScenesInParallel`)**: Bounded concurrency worker pool.
- **Memory Limit Guard (`memoryLimitMb`)** & **Cooperative Cancellation (`AbortSignal`)**.
- **GPU Honesty**: `detectHardwareCapabilities()` reports `gpuDetected: "NVIDIA GeForce GTX 1660, 6144 MiB"` and `nvencAvailable: true`, while `M44RenderMetrics.gpuUsed` strictly reports `false` because actual rendering executes deterministically on CPU.
