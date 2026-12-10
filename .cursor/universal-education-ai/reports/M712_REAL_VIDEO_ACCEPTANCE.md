# M7.12 — Real Video Production Acceptance (6 Topics)

**Date:** 2026-12-10  
**Entry Point:** Unified One-Click Create (`M671UnifiedCreateService`, `production_mode: "full_video"`, topic-only default settings)  
**Evidence Files:** `C:/Project/video/server/data/m712_acceptance/m712_live_evidence.json`, `m712_mp4_probe.json`

## Summary

**6 / 6 topics across 5 distinct domains (Mathematics, Physics, Biology, Computer Science / Algorithms, Chemistry) completed the full One-Click Create-to-MP4 pipeline** with real narration (`edge-tts` + automatic `SAPI TTS` fallback on Chemistry), real subtitles (`captions.srt` & `captions.ass`), real scientific claim/evidence/traceability manifests, real M7.10 plans, real M7.9 evaluations, and real 1080×1920 H.264/AAC MP4 files verified by `ffprobe`, `blackdetect`, `freezedetect`, and `SHA256`.

## Per-Topic Verified Media Table

| # | Topic | Domain | Job Status | Elapsed | File Size | SHA256 | Video | Audio | Duration | Bitrate | Black (>0.5s) | Freeze (>3s) | Subtitles | Output Path |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| A | Fourier Series and Signal Reconstruction | mathematics | `COMPLETED` | 28.0s | 2,142,752 B | `275aff8c0fa6e8b6b0abff2b49ef6c6b1da7df3d47c784519cd6e387b987d29f` | h264 1080×1920 @ 30fps | aac 48kHz 1ch | 52.0s | 330 kbps | 0 | 0 | `captions.srt` | `outputs/m43/m43-1796870006868-043023/final.mp4` |
| B | Electromagnetic Induction | physics | `COMPLETED` | 28.4s | 2,145,953 B | `9cd2cb5289fb83d26dae7db4d60ad7e423dcb84e71f7bb2762d5d098100ca632` | h264 1080×1920 @ 30fps | aac 48kHz 1ch | 52.0s | 330 kbps | 0 | 0 | `captions.srt` | `outputs/m43/m43-1796870034919-d4366e/final.mp4` |
| C | Photosynthesis | biology | `COMPLETED` | 29.6s | 2,114,051 B | `2291eb171edc4f8fbfb8e777e41c6f850f9f099dedaf3c2285305a78bac240fb` | h264 1080×1920 @ 30fps | aac 48kHz 1ch | 52.0s | 325 kbps | 0 | 0 | `captions.srt` | `outputs/m43/m43-1796870063462-943999/final.mp4` |
| D | Neural Network Backpropagation | computer_science | `COMPLETED` | 29.2s | 1,833,706 B | `4c266ab6ec687e3aac503d665eeca1b32bde67b096cdd9bbc8fe91d2837d34c3` | h264 1080×1920 @ 30fps | aac 48kHz 1ch | 52.0s | 282 kbps | 0 | 0 | `captions.srt` | `outputs/m43/m43-1796870092906-cb081f/final.mp4` |
| E | Molecular Orbitals and Chemical Bonding | chemistry | `COMPLETED` | 50.4s | 1,679,184 B | `3c0752ced0ea77aa089ba3052c990fa4cb7cce1253fe4ab520e187625ca8c3e9` | h264 1080×1920 @ 30fps | aac 48kHz 1ch | 52.0s | 258 kbps | 0 | 0 | `captions.srt` | `outputs/m43/m43-1796870122046-801e7e/final.mp4` |
| F | Merge Sort Visualization | computer_science | `COMPLETED` | 25.6s | 1,784,049 B | `b911ac8c78cb1b36c1234f6e1d2725ce6dd4a31ab353e8edc1c9b633cc8a3812` | h264 1080×1920 @ 30fps | aac 48kHz 1ch | 52.0s | 274 kbps | 0 | 0 | `captions.srt` | `outputs/m43/m43-1796870172625-53557d/final.mp4` |

## Representative Frame Inspection vs Human Review

- **Automated technical QC (`ffprobe`, `blackdetect`, `freezedetect`, `SHA256`)**: **PASS (6/6)**.
- **Representative mid-video frame inspection (automated visual check)**: Inspected `frame_0006.png` (Fourier Series, \( N=3 \) square-wave harmonics + Gibbs caveat) and `frame_0008.png` (Photosynthesis Thylakoid vs Stroma Calvin Cycle + balanced equation) — readable typography, clear dark-mode layout, accurate formulas, honest teaching caveats.
- **Human visual & audio listening review**: Honestly labeled **`NOT_VERIFIED`** (no human playback/listening review was performed during this automated audit).
