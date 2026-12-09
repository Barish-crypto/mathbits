# M6.10 — Performance & Resource Validation Report (Phase O)

**Measurement Timestamp:** `2026-12-09T22:15:11Z`  
**Raw Evidence JSON:** `C:/Project/video/server/data/m610_live_e2e_evidence.json` & `m610_recovery_evidence.json`  
**Methodology:** Bounded, non-destructive measurements on live local host (`win32`, 28 logical CPUs, 63.84 GB RAM). All values below are **MEASURED** (no fabricated estimates or unverified daily throughput claims).

## 1. Host Resource Utilization (MEASURED)
| Resource | Measured Value | Measurement Source | Status |
|---|---|---|---|
| **CPU Utilization** | `9.69%` across `28` logical cores | `node:os.cpus` delta | **MEASURED** |
| **System RAM** | `21,011 MB` used / `65,372 MB` total (`32.14%`), `44,361 MB` available | `node:os` | **MEASURED** |
| **Backend Process RSS** | `153 MB` | `process.memoryUsage` | **MEASURED** |
| **GPU Utilization** | `null` (CPU-only host; no CUDA/NVENC runtime) | `host_gpu_probe` | **NOT_AVAILABLE** |
| **VRAM** | `null` (CPU-only host) | `host_gpu_probe` | **NOT_AVAILABLE** |
| **Disk Usage** | `34.46%` used (`610.13 GB` free / `930.86 GB` total) | `fs.statfsSync` | **MEASURED** |
| **M6.4 Artifact Storage** | `25,866,892 bytes` (~24.67 MB) | `m64_artifacts` SQLite aggregate | **MEASURED** |
| **Post-Render Active FFmpeg/FFprobe Processes** | `0` ffmpeg / `0` ffprobe (zero zombie leak) | `m68_worker_registry` | **MEASURED** |

## 2. API, Database & Recovery Latency (MEASURED)
| Operation | Samples | p50 | p95 |
|---|---|---|---|
| `GET /api/v1/observability/health` | 10 | `2.27 ms` | `4.61 ms` |
| `GET /api/v1/jobs?limit=25` | 10 | `6.93 ms` | `9.81 ms` |
| `GET /api/v1/overview` | 10 | `152.52 ms` | `333.35 ms` |
| SQLite `SELECT` (`m671_create_jobs` limit 25) | 10 | `0.06 ms` | `3.11 ms` |
| Worker / Render / Restart Recovery (Phase N) | 8 scenarios | `94 ms` (median) | `914 ms` (restart) |

## 3. End-to-End Video Production Duration (MEASURED — Sequential Local CPU)
| Domain | End-to-End Wall Duration | Output File Size | Video Duration |
|---|---|---|---|
| **A. Mathematics** (Fourier Series) | `24,542 ms` (~24.5 s) | `1,908,417 B` | `52.0 s` |
| **B. Physics** (EM Induction) | `24,865 ms` (~24.9 s) | `2,117,347 B` | `52.0 s` |
| **C. Biology** (Photosynthesis) | `24,171 ms` (~24.2 s) | `1,976,618 B` | `52.0 s` |
| **D. Chemistry** (Chemical Bonding) | `25,180 ms` (~25.2 s) | `1,711,655 B` | `52.0 s` |
| **E. Computer Science** (Backpropagation) | `24,385 ms` (~24.4 s) | `1,827,200 B` | `52.0 s` |

- **Mean E2E Production Time (5 domains)**: `24.63 s` (single-worker sequential on CPU).
- **Throughput Honesty**: No sustained 24-hour soak test was executed; therefore **no daily videos/day SLA is promised**.
