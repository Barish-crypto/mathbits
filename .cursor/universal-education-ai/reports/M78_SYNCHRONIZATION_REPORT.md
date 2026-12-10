# M7.8 Synchronization Report

**Date:** 2026-12-10  
**Authoritative Timeline:** Single timeline bound to scene boundaries and refined from actual measured FFprobe TTS duration (never assuming estimated WPM equals actual TTS length).

---

## 1. Tolerance Policy & Rationale

| Check | Tolerance | Rationale |
|---|---|---|
| Mixed audio vs authoritative timeline | `±0.35 s` | Accounts for AAC priming (1024 samples @48kHz ≈ 21ms) and fade-out rounding |
| Narration vs visual window | `≤ +1.5 s` overflow check | Prevents speech truncation while permitting natural end-of-scene comprehension pauses |
| Narration segment overlap | `0.00 s` | Primary narration segments must never overlap |
| Subtitle cue end boundary | `≤ +0.25 s` | Ensures captions remain readable before scene cut |
| SFX/sonification trigger bounds | `0.00 s` out-of-bounds | Every sound cue must land inside active timeline bounds |
| MP4 Audio-Video container drift | `≤ 0.25 s` | Covers AAC frame priming + 30fps GOP alignment while staying imperceptible for educational speech |

---

## 2. Live Synchronization Measurements

- **All 8 experiments (`A`–`H`):** `overallStatus = PASS`, `narrationTruncated = false`, `narrationOverlapsDetected = 0`, `subtitleMaxDriftSec = 0.000s`.
- **All 4 muxed MP4s (`A`, `C`, `F`, `H`):** Measured container `avDriftSec = 0.000s` (exact alignment between H.264 video stream and AAC audio stream).
- **Lip-Sync Validation:** `UNSUPPORTED` (not claimed).
