# M7.10 — Resource & Performance Benchmark Report
**Date:** 2026-12-10  
**Evidence Source:** `C:\Project\video\server\data\m710_live_experiments_evidence.json`

## 1. Live Measured Host Hardware & Runtime Profile
| Resource | Value | Classification |
|---|---|---|
| CPU Cores | `28` logical cores | `MEASURED` |
| Total RAM | `65,372 MB` (~63.8 GB) | `MEASURED` |
| Free RAM (start -> end of 10-run suite) | `38,827 MB` -> `39,633 MB` | `MEASURED` |
| GPU Acceleration | `CPU_ONLY_VERIFIED` | `MEASURED` |
| FFmpeg / FFprobe | Available (`true`, FFmpeg 9.1 CPU x264 + AAC) | `MEASURED` |
| TTS Providers | `edge_tts` (`IMPLEMENTED`, online), `sapi_tts` (`IMPLEMENTED`, local offline) | `MEASURED` |
| Direct API / Cloud Spend | `$0.00 USD` (100% free local-first execution) | `MEASURED` |
| Daily Throughput Promise | `NOT_CLAIMED_WITHOUT_BENCHMARK` | Honest Boundary |

## 2. Measured End-to-End Execution Benchmarks (10 Live Runs)
| Run Type | Sample Count | Min Elapsed | Max Elapsed | Mean Elapsed | Mean MP4 Output Size |
|---|---|---|---|---|---|
| **Full Real MP4 Render + Live Edge-TTS + EBU R128 Mix + FFprobe + M7.9 Repair** (`A, C, D, F, H, I`) | 6 | `7,241 ms` (`H`) | `8,986 ms` (`C`) | **`8,310 ms`** | `450,047 bytes` (`~16.2s` 720p H.264+AAC) |
| **Intelligence Plan + M7.9 Evaluation & Repair Only (`renderRealMp4=false`)** (`B, E, G, J`) | 4 | `55 ms` (`G, J`) | `56 ms` (`B, E`) | **`55.5 ms`** | n/a |

## 3. Honesty Notes
- No synthetic daily video capacity quota (e.g., "X videos/day") is promised because multi-job thermal/network/TTS rate-limit soak benchmarks have not been executed.
- All numbers above are directly measured wallclock/OS/FFprobe readings from the live execution run on `2026-12-10`.
