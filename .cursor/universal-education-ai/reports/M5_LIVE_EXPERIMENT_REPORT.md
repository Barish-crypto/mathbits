# M5 — Live End-to-End Experiments Report (Phase O)

**Execution Script:** `C:/Project/video/server/scripts/m5-live-experiments.mts`  
**Summary Artifact:** `C:/Project/video/server/outputs/m5/m5_live_experiments_summary.json`  
**Run Date:** 2026-12-09 (brand-new renders — zero reused MP4s)

## 1. Experiment Outcomes Overview

| Experiment | Topic | Job ID | Domain / Concept | Status | Claims Verified | Gap Decision | Strategy | Variants | Agent Receipts | Independent QA | Human Review |
|------------|-------|--------|------------------|--------|-----------------|--------------|----------|----------|----------------|----------------|--------------|
| **A (Math)** | Why does the derivative represent an instantaneous rate of change? | `m5-1796821681622-5101b6` | `mathematics / derivative_tangent` | `COMPLETED` | 3 / 3 | `continue_production` | `step_by_step_derivation` | 2 (`scientific`, `cinematic`) | 10 (`selfApproval: 0`) | **PASS_WITH_WARNINGS** | `NOT_VERIFIED` |
| **B (Physics)** | How does conservation of energy work? | `m5-1796821845846-c0fe4e` | `physics / energy_conservation` | `COMPLETED` | 3 / 3 | `mark_uncertainty` | `simulation_based` | 1 (`scientific`) | 10 (`selfApproval: 0`) | **PASS** (6/6) | `NOT_VERIFIED` |
| **C (Biology)** | How does photosynthesis convert light energy into chemical energy? | `m5-1796821937900-ebb941` | `biology / photosynthesis` | `COMPLETED` | 3 / 3 | `mark_uncertainty` | `mechanism_explanation` | 1 (`scientific`) | 10 (`selfApproval: 0`) | **PASS** (6/6) | `NOT_VERIFIED` |

## 2. Actual MP4 Artifacts, SHA256 & Independent FFprobe Verification

### Experiment A — Mathematics (Derivative: Secant → Tangent)
- **MP4 Path:** `C:\Project\video\server\outputs\m5\m45_runs\m43_jobs\m43-1796821722612-ce0b7a\final.mp4`
- **SHA256:** `dd26fe1c47d4d96f2b56510c6916e00313035bdc969d04a1e2d1a005ed7d9bc5`
- **Independent FFprobe:** `h264`, `1080×1920`, `30/1 fps`, `aac 48000 Hz`, duration `52.000000 s`, size `5,868,910` bytes, bitrate `902,909 bps`.
- **Narration:** `edge-tts` (`vi-VN-HoaiMyNeural`) + synchronized subtitles.
- **QC Note:** Passed scientific, educational, audio, technical, and autonomy checks; visual carried honest FFmpeg `video_freeze_segments` warning (`PASS_WITH_WARNINGS`).
- **Artifacts Dir:** `C:\Project\video\server\outputs\m5\m5-1796821681622-5101b6` (`17` SHA256-indexed JSON artifacts).

### Experiment B — Physics (Conservation of Energy 3D)
- **MP4 Path:** `C:\Project\video\server\outputs\m5\m45_runs\m43_jobs\m43-1796821904713-d7bd17\final.mp4`
- **SHA256:** `e4a2ca029cbacf203892214c9c8b2a4fb79e0ac3732c44666a64a672044abfbe`
- **Independent FFprobe:** `h264`, `1080×1920`, `30/1 fps`, `aac 48000 Hz`, duration `52.000000 s`, size `3,758,473` bytes, bitrate `578,226 bps`.
- **Narration:** Automatic local fallback to Windows SAPI TTS (`358,076` bytes) after transient `edge-tts` failure — zero paid fallback, full completion.
- **Visual:** 3D parabolic track + oscillating sphere + synchronized U/K/E 3D bars enforcing `U + K = E`.
- **Independent QA:** **PASS** across all 6 automated dimensions (`scientific`, `educational`, `visual`, `audio`, `technical`, `autonomy`); `humanReviewStatus: NOT_VERIFIED`.

### Experiment C — Biology (Photosynthesis 3D Chloroplast + Calvin Cycle)
- **MP4 Path:** `C:\Project\video\server\outputs\m5\m45_runs\m43_jobs\m43-1796821988241-34151c\final.mp4`
- **SHA256:** `e6dfef3646e2af481615297881dca5c26a1d55fe294e2dee99378e6a4e99bd91`
- **Independent FFprobe:** `h264`, `1080×1920`, `30/1 fps`, `aac 48000 Hz`, duration `52.000000 s`, size `4,529,740` bytes, bitrate `696,883 bps`.
- **Narration:** Local Windows SAPI TTS (`580,678` bytes) + synchronized subtitles.
- **Visual:** 3D chloroplast cutaway with Thylakoid grana stacks, animated photons, $H_2O \to O_2$ photolysis, ATP/NADPH shuttles, rotating Calvin cycle ring, glucose output (`6 CO2 + 6 H2O -> C6H12O6 + 6 O2`), with explicit simplification disclaimer.
- **Independent QA:** **PASS** across all 6 automated dimensions; `humanReviewStatus: NOT_VERIFIED`.

## 3. Production Intelligence, Optimization, Memory & Audit Verification
- **Production Intelligence:** Analyzed `10` persisted variants (`m4.5` + `m5.0`), `audienceAnalyticsConnected: false`, automatically detected recurring `video_freeze_segments` warning on 2D math vs `100%` clean pass on 3D physics/biology.
- **Controlled Experiment (`m5-opt-1796822013063-8ffa`):** Fail-closed `REJECT_REGRESSION` (did not auto-promote when candidate evaluation score field was absent).
- **Experiment Memory:** `3` versioned records stored in `outputs/m5/memory/experiments.json`.
- **Immutable Audit Log:** `outputs/m5/audit_log.jsonl` verified (`ok: true`, `3` entries, `0` broken hashes).
