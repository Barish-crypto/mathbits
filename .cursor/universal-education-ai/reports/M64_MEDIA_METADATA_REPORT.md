# M6.4 Real Media Metadata Report (Phase J)

**Source:** `C:/Project/video/server/src/m64/integrityAndMedia.ts`  
**Live Evidence:** Phase N Experiment F (`outputs/m64_live/m64_live_experiments_summary.json`)

## Actual Measured Probe Outputs (Zero Inferred / Fabricated Fields)

| Artifact Type | Artifact ID | Tool | Measured Metadata |
|---|---|---|---|
| **Video (`FINAL_VIDEO`)** | `uart-1796826939675-0d9d233b` | `ffprobe` | `mov,mp4,m4a,3gp,3g2,mj2`, `h264` + `aac`, `1080×1920`, `30 fps`, `52 s`, video `840,337 bps`, audio `191,556 bps`, `48,000 Hz`, `1 ch`, `6,766,748 B`, SHA256 `c3d4b25cea725163d9a922b77494ccb5ea131e54df0060d1af3cf3886bbba5f7` |
| **Audio (`AUDIO`)** | `uart-1796826939310-4164dce7` | `ffprobe` | `pcm_s16le`, `5 s`, `48,000 Hz`, `1 ch`, `768,000 bps`, `480,078 B`, SHA256 `cf04218489a8d89101ef6a32811561a55fe65a9071f5bf9146b56e31a6afb0d6` |
| **Image (`IMAGE_FRAME`)** | `uart-1796826939062-8a567dc5` | `header_parser` | `png`, `1×1`, `rgba`, `67 B` |
| **Subtitle (`SUBTITLE`)** | `uart-1796826939323-59c1986a` | `subtitle_parser` | `srt`, `lang=en`, `2` cues, `9 s`, `utf-8`, `185 B` |
