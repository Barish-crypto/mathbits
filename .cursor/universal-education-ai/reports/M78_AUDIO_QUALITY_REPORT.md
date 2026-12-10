# M7.8 Audio Quality Report

**Date:** 2026-12-10  
**Measurement Tooling:** FFprobe 9.1 + FFmpeg 9.1 (`ebur128=peak=true`, `volumedetect`, `silencedetect`).

---

## 1. Automated Technical Measurements Across All 8 Live Outputs

- **Codec:** `aac` (`192 kbps`, `48,000 Hz`, `2 ch` stereo) — **8/8 PASS**
- **Integrated Loudness (EBU R128):** `-16.3` to `-16.7 LUFS` against `-16.0 ±2.5 LU` educational target — **8/8 PASS**
- **True Peak Headroom:** `-1.5` to `-2.7 dBTP` (strictly below `-1.5 dBTP` ceiling after fixing FFmpeg `alimiter` `:level=false` auto-normalization gotcha discovered during live measurement) — **0/8 clipped (8/8 PASS)**
- **Silence Ratio:** `0.1394`–`0.1868` (natural speech comprehension pauses, zero silent dead-air failures) — **8/8 PASS**
- **License & Distribution Rights:** All music beds and SFX/sonification cues generated locally via FFmpeg `lavfi` (`PROJECT_OWNED_GENERATED`, `distributionApproved: true`); `LICENSE_UNKNOWN` assets are hard-blocked prior to synthesis.

---

## 2. Honest Separation of Automated vs Human Review Statuses

| Verification Axis | Automated Status | Human / External Status |
|---|---|---|
| File Integrity (`sha256` + FFprobe decode) | `PASS` (`true`) | N/A |
| Technical Audio Spec (codec/SR/LUFS/peak/silence) | `PASS` (`true`) | N/A |
| Rule-based Pronunciation Lexicon (`m78-sci-lexicon-1.0.0`) | `PASS` (or `WARNING` on ambiguity) | **`NOT_VERIFIED`** (requires human listening audit) |
| Voice Naturalness & Prosody | **`NOT_VERIFIED`** | **`NOT_VERIFIED`** (never claimed from provider marketing) |
| Automated ASR Word-Error-Rate | **`NOT_AVAILABLE`** | Whisper ASR not installed on host |
| Distribution Rights Verification | `PASS` (`true` for project-owned lavfi) | Separate from listening review |
