# M4.3 Live End-to-End Production Report

Date: 2026-12-09
Runner: `C:/Project/video/server/scripts/m43-live-experiments.mts`
Execution Mode Classification:
- **Actual Host-Agent Execution**: None (0 fabricated Cursor Task receipts).
- **Local Deterministic Execution**: 3 / 3 live jobs (`executionModeLabel: "local_deterministic"` — real M3 `KnowledgeService`, real M4.2 `DomainPlugin`s, real Edge-TTS `vi-VN-HoaiMyNeural`, real rotated Pixabay music, real ASS subtitle burn-in, real `@xnct.official` watermark, real FFmpeg 1080×1920@30fps H.264/AAC 48kHz encode, real FFprobe, real automated QC).
- **Mock Execution**: 0 / 3 live jobs (used only in isolated unit tests).
- **Prepared-Only Execution**: 0 / 3 live jobs.

---

## Experiment A — Mathematics: `Quadratic function y = x² - 2x - 3`
- **Job ID**: `m43-1796813201799-dc92be`
- **Status**: `COMPLETED` (all 16/16 stages `COMPLETED`, 0 failed stages)
- **Domain / Concept**: `mathematics` / `quadratic_function`
- **Exact Output Path**: `C:\Project\video\server\outputs\m43\m43-1796813201799-dc92be\final.mp4`
- **SHA256**: `a952d561ecfc02086f4c4fca7871c72b9669166452e24daab4bc41d826b63490` (disk integrity verified: `true`)
- **File Size**: `1,837,184` bytes (`1.75 MB`)
- **FFprobe Metadata**: `1080x1920`, `30 fps`, `duration=52.00s`, `video=h264`, `audio=aac (48000 Hz)`, `bitrate=283 kbps`
- **M3 Knowledge Store**: `C:\Project\video\server\outputs\m43\m43-1796813201799-dc92be\m3_knowledge\knowledge-store.json` (2 sources, 3 claims, 3/3 traced links)
- **Artifact Manifest**: 21 registered SHA256-verified artifacts (`topic_understanding`, `domain_detection`, `domain_model`, `research_plan`, `research_report`, `scientific_claims`, `evidence_manifest`, `video_concept`, `script`, `storyboard`, `simulation_states`, `visualization_frames`, `intermediate_clip`, `audio_mix`, `subtitles_srt`, `subtitles_ass`, `timeline`, `traceability_manifest`, `final_mp4`, `qc_report`, `final_package`)
- **QC Verdict**: `automatedVerdict = WARNING` (0 failures), `overallVerdict = NOT_VERIFIED`
- **Warnings**:
  - `video_bitrate: actual=283 kbps (M4.1.1 soft floor 350 kbps; flat educational boards often compress low)`
  - `video_freeze_segments: freezedetect(d=2.0s) segments=4`
- **NOT_VERIFIED**: `human_voice_quality`, `human_pronunciation`, `educational_effectiveness`, `full_scientific_peer_review`

---

## Experiment B — Physics: `Projectile motion`
- **Job ID**: `m43-1796813226203-623e19`
- **Status**: `COMPLETED` (all 16/16 stages `COMPLETED`, 0 failed stages)
- **Domain / Concept**: `physics` / `projectile_motion`
- **Exact Output Path**: `C:\Project\video\server\outputs\m43\m43-1796813226203-623e19\final.mp4`
- **SHA256**: `7f7d00cf61094e6d527334b761ee5a44a531eb364e46432fe0419ccb98908269` (disk integrity verified: `true`)
- **File Size**: `1,943,260` bytes (`1.85 MB`)
- **FFprobe Metadata**: `1080x1920`, `30 fps`, `duration=52.00s`, `video=h264`, `audio=aac (48000 Hz)`, `bitrate=299 kbps`
- **M3 Knowledge Store**: `C:\Project\video\server\outputs\m43\m43-1796813226203-623e19\m3_knowledge\knowledge-store.json` (2 sources, 3 claims, 3/3 traced links)
- **Artifact Manifest**: 21 registered SHA256-verified artifacts
- **QC Verdict**: `automatedVerdict = WARNING` (0 failures), `overallVerdict = NOT_VERIFIED`
- **Warnings**:
  - `video_bitrate: actual=299 kbps (M4.1.1 soft floor 350 kbps; flat educational boards often compress low)`
  - `video_freeze_segments: freezedetect(d=2.0s) segments=6`
- **NOT_VERIFIED**: `human_voice_quality`, `human_pronunciation`, `educational_effectiveness`, `full_scientific_peer_review`

---

## Experiment C — Biology: `DNA replication`
- **Job ID**: `m43-1796813250518-34feba`
- **Status**: `COMPLETED` (all 16/16 stages `COMPLETED`, 0 failed stages)
- **Domain / Concept**: `biology` / `dna_replication`
- **Exact Output Path**: `C:\Project\video\server\outputs\m43\m43-1796813250518-34feba\final.mp4`
- **SHA256**: `27dab6e7107f89ad1207645d1c2310cd245ec124c009a758cdb43e9746b8b1e0` (disk integrity verified: `true`)
- **File Size**: `1,911,543` bytes (`1.82 MB`)
- **FFprobe Metadata**: `1080x1920`, `30 fps`, `duration=52.00s`, `video=h264`, `audio=aac (48000 Hz)`, `bitrate=294 kbps`
- **M3 Knowledge Store**: `C:\Project\video\server\outputs\m43\m43-1796813250518-34feba\m3_knowledge\knowledge-store.json` (2 sources, 3 claims, 3/3 traced links)
- **Artifact Manifest**: 21 registered SHA256-verified artifacts
- **QC Verdict**: `automatedVerdict = WARNING` (0 failures), `overallVerdict = NOT_VERIFIED`
- **Warnings**:
  - `video_bitrate: actual=294 kbps (M4.1.1 soft floor 350 kbps; flat educational boards often compress low)`
  - `video_freeze_segments: freezedetect(d=2.0s) segments=5`
- **NOT_VERIFIED**: `human_voice_quality`, `human_pronunciation`, `educational_effectiveness`, `full_scientific_peer_review`

## Checkpoint Resume Live Proof
During live development, earlier jobs `m43-1796812828741-c8e7ac`, `m43-1796812882408-6ffc28`, and `m43-1796812946808-12639b` failed at stage 14 (`video_rendering`) due to missing `fontfile` in `brandWatermarkFilter`. After fixing `fontfile`, resuming those exact 3 jobs skipped all 13 valid SHA256 upstream stages and completed rendering + QC + packaging in 26.8s total — validating real-world checkpoint recovery. All 3 final canonical live experiments above (`m43-1796813201799-dc92be`, `m43-1796813226203-623e19`, `m43-1796813250518-34feba`) then ran cleanly end-to-end from scratch with M3 `knowledge-store.json` persistence.

*Human visual/audio inspection was NOT performed and is explicitly marked `NOT_VERIFIED`.*
