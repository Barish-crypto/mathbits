# 08 — Audio and Subtitle Report

- **Implemented, Executed & Verified:**
  - Standardized M8.9 AAC audio sample rate to `48000 Hz` (`m89/videoExporter.ts`), verified via `ffprobe` on `m811_job_1796990208063_c26848/experience.mp4` (`sample_rate: "48000"`, `duration: "18.000000"`).
  - Added `apad=whole_dur=...` before `-shortest` in both `m89/videoExporter.ts` and `m43/orchestrator.ts` (`music_only`) so short music beds cannot truncate video duration.
  - Made `metadata.voiceUsed` honest (`false` when music-only) in `m89/videoExporter.ts`.
  - Tightened `buildExperienceSrt` (`m89/videoExporter.ts`) to strictly clamp cues within scene boundaries and prevent cross-scene overlap.
  - Improved `splitViralVietnameseCues` (`m89/videoLocalization.ts`) with dynamic min cue duration (`Math.min(1.1, totalDurSec / polished.length)`) so opening cues are readable and trailing cues are never starved to `0s`.
  - Fixed tautological `subtitle_safe_zone` regex in `m43/qualityGates.ts`.
