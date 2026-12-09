# M4.3 Quality Gate Report

Date: 2026-12-09
Module: `C:/Project/video/server/src/m43/qualityGates.ts`

## 1. Preserved M4.1.1 Thresholds (Zero Weakening)
- `checkResolution(w, h, 1080, 1920)` — exact match required.
- `checkDurationBand(durationSec, min, max)` — exact duration band enforced.
- `checkAvSyncSkew(videoSec, audioSec, 1.5)` — preserves ±1.5s skew warning threshold.
- `encodeProfileFor("vertical_9x16", 30)` — preserves `minVideoBitrateKbps = 350` soft floor; flat educational boards compressing to 283–299 kbps continue to surface honest `WARNING` verdicts rather than hiding bitrate debt.
- `blackdetect=d=0.2:pix_th=0.08`, `freezedetect=n=0.003:d=2.0`, `silencedetect=noise=-45dB:d=2.0`, `volumedetect` run via real FFmpeg null decode on every rendered MP4.

## 2. Automated vs Human Separation
Every `M43QualityReport` separates:
- `automatedVerdict`: aggregated strictly from automated video, audio, subtitle, timeline, and local scientific checks (`PASS` / `WARNING` / `FAILED` / `NOT_VERIFIED`).
- `overallVerdict`: always includes 4 mandatory non-automated checks that remain **`NOT_VERIFIED`** until human review:
  1. `human_voice_quality`
  2. `human_pronunciation`
  3. `educational_effectiveness`
  4. `full_scientific_peer_review`

Thus a technical `PASS` or `WARNING` NEVER claims human or educational `PASS`.

## 3. Live Experiment QC Summary (A, B, C)
| Check Category | Exp A (Math) | Exp B (Physics) | Exp C (Biology) |
|---|---|---|---|
| Resolution & Orientation (`1080x1920`, `9:16`) | `PASS` | `PASS` | `PASS` |
| FPS & Codec (`30fps`, `h264`, decode OK) | `PASS` | `PASS` | `PASS` |
| Duration (`52.00s` in 45–65s band) | `PASS` | `PASS` | `PASS` |
| Actual Bitrate (vs 350 kbps floor) | `WARNING` (`283 kbps`) | `WARNING` (`299 kbps`) | `WARNING` (`294 kbps`) |
| Black Frames (`blackdetect`) | `PASS` (`0`) | `PASS` (`0`) | `PASS` (`0`) |
| Freeze Segments (`freezedetect d=2.0s`) | `WARNING` (`4`) | `WARNING` (`6`) | `WARNING` (`5`) |
| Audio (`aac`, `48000 Hz`, AV sync, clipping, volume) | `PASS` | `PASS` | `PASS` |
| Subtitles (bounds, overlap, bottom ASS safe zone) | `PASS` | `PASS` | `PASS` |
| Timeline Continuity & State Binding | `PASS` | `PASS` | `PASS` |
| Scientific Domain Invariants & Traceability | `PASS` (`3/3`) | `PASS` (`3/3`) | `PASS` (`3/3`) |
| Human Voice / Pronunciation / Pedagogy / Peer Review | `NOT_VERIFIED` (4) | `NOT_VERIFIED` (4) | `NOT_VERIFIED` (4) |
| **`automatedVerdict`** | **`WARNING`** (0 failed) | **`WARNING`** (0 failed) | **`WARNING`** (0 failed) |
| **`overallVerdict`** | **`NOT_VERIFIED`** | **`NOT_VERIFIED`** | **`NOT_VERIFIED`** |
