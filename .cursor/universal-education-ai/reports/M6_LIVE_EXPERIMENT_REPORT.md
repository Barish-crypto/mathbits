# M6 Live Multi-Job Experiment Report (Phase N)

**Script:** `C:/Project/video/server/scripts/m6-live-multijob.mts`  
**Summary Artifact:** `C:/Project/video/server/outputs/m6/m6_live_multijob_summary.json`  
**Executed:** 2026-12-09T13:56:37Z → 2026-12-09T13:59:05Z  
**Scheduler Budget:** `maxConcurrentJobs: 3`, `maxConcurrentRenders: 2`, `maxQueueDepth: 8`, `minFreeRamMb: 256`  
**Total Batch Wall Time:** **147,909 ms** (2m 27.9s)  
**Paid API Spend:** **$0.00** (100% free local Edge-TTS + M4.4 CPU 3D software renderer + FFmpeg libx264)

## 1. Three Live Video Jobs Executed

| Label | Job ID | Topic | Priority | Queue Wait | Exec Duration | Status | QA Verdict | Human Review |
|---|---|---|---|---|---|---|---|---|
| **JOB A** | `m6-1796824597956-1cb790` | Mathematics — Fourier series | `high` | **0 ms** | 68,510 ms | `COMPLETED` | `PASS` | `NOT_VERIFIED` |
| **JOB B** | `m6-1796824597962-6f9bd2` | Physics — Electromagnetic induction | `normal` | **0 ms** | 120,708 ms | `COMPLETED` | `PASS` | `NOT_VERIFIED` |
| **JOB C** | `m6-1796824597966-05a852` | Computer science — How a neural network learns | `low` | **68,253 ms** | 147,895 ms | `COMPLETED` | `PASS_WITH_WARNINGS` | `NOT_VERIFIED` |

## 2. Independent SHA256 & FFprobe Verification

### JOB A — Mathematics — Fourier series (`fourier_series`)
- **MP4 Path:** `C:\Project\video\server\outputs\m6\jobs\m6-1796824597956-1cb790\work\m45\m43_jobs\m43-1796824598756-a45eb3\final.mp4`
- **SHA256:** `6e04e293e04b800320c3f2d11879a298b42f8005b7263d9b3fbf3c944bb183b5` (verified with `Get-FileHash`)
- **FFprobe:** `h264`, `1080×1920`, `30/1 fps`, `duration=52.000000s`, `size=6,762,822 bytes`, `bit_rate=1,040,434 bps`, audio `aac`, `48000 Hz`, mono.
- **Traceability:** `trace-1796824666425-8730` — 4/4 scenes grounded, 0 flagged.

### JOB B — Physics — Electromagnetic induction (`electromagnetic_induction`)
- **MP4 Path:** `C:\Project\video\server\outputs\m6\jobs\m6-1796824597962-6f9bd2\work\m45\m43_jobs\m43-1796824665905-153e30\final.mp4`
- **SHA256:** `b115ec7f732cec7b78dca4b2c2b853ed29d59c6cde341ff942b4de69cc8d564f` (verified with `Get-FileHash`)
- **FFprobe:** `h264`, `1080×1920`, `30/1 fps`, `duration=52.000000s`, `size=5,246,827 bytes`, `bit_rate=807,204 bps`, audio `aac`, `48000 Hz`, mono.
- **Traceability:** `trace-1796824718646-e40f` — 4/4 scenes grounded, 0 flagged.
- **Strategy Reuse:** Reused validated physics configuration from M5 historical memory (`reusedValidatedConfig: true`).

### JOB C — Computer science — How a neural network learns (`neural_learning`)
- **MP4 Path:** `C:\Project\video\server\outputs\m6\jobs\m6-1796824597966-05a852\work\m45\m43_jobs\m43-1796824718696-153626\final.mp4`
- **SHA256:** `317183deac16e4bad141aed93b463fd6ccc120b7107e071880f76091d7c991ba` (verified with `Get-FileHash`)
- **FFprobe:** `h264`, `1080×1920`, `30/1 fps`, `duration=52.000000s`, `size=3,734,250 bytes`, `bit_rate=574,500 bps`, audio `aac`, `48000 Hz`, mono.
- **Traceability:** `trace-1796824745841-573e` — 4/4 scenes grounded, 0 flagged.
- **Honest QC Finding:** `PASS_WITH_WARNINGS` — `video_freeze_segments: freezedetect(d=2.0s) segments=8` (non-blocking visual warning preserved honestly without weakening QC gates; zero hard blockers).

## 3. Scheduler, Isolation & Recovery Verification

- **Bounded Concurrency & Fair Queueing:** Jobs A (`high`) and B (`normal`) acquired the 2 render slots immediately (`queueWaitMs = 0 ms`) and rendered concurrently; Job C (`low`) queued for `68,253 ms` until Job A completed at `68,510 ms` and immediately acquired the freed slot.
- **Isolation Verified:** `distinctWorkDirs: true`, `distinctMp4Paths: true`, `distinctSha256s: true`; 18/18 content-addressed artifacts passed SHA256 integrity checks (`artifactsIntegrityOk: true`).
- **Host Resource Measurements:** 28 CPU cores, 65,372 MB total RAM, 42,633 MB free RAM, 248 MB Node process RSS, `gpuAvailable: false`.
- **Recovery Sweep Post-Batch:** `staleLocksReleased: []`, `incompleteJobsDetected: []`, `tempDirsRecreated: []`; 6/6 leases released cleanly.
