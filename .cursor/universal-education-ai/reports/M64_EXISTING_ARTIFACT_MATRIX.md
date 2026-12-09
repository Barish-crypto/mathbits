# M6.4 Phase A — Existing Artifact Matrix

**Date:** 2026-12-09

| Artifact Category | Existing Location(s) | Current Format | Current Ownership / Versioning | Current Integrity Check | M6.4 Target Type |
|---|---|---|---|---|---|
| Research Documents | `outputs/m5/`, `outputs/m6/artifacts/blobs/` | JSON | `jobId` + `logicalKey` integer | SHA256 on M6 only | `RESEARCH_DOCUMENT` |
| Sources & Evidence | `data/reel_factory.db` (`kg_edge_evidence`), M5 JSON | SQLite / JSON | `research_job_id` | None in SQLite | `SOURCE_REFERENCE`, `EVIDENCE_RECORD` |
| Scientific Claims & KG | `data/reel_factory.db` (`kg_nodes`, `kg_edges`) | SQLite | `version` integer | None | `SCIENTIFIC_CLAIM`, `KNOWLEDGE_GRAPH` |
| Explanation Plan | `outputs/m5/`, `outputs/m6/artifacts/` | JSON | `jobId` + `logicalKey` | SHA256 on M6 only | `EXPLANATION_PLAN` |
| Scripts & Storyboards | `data/reel_factory.db` (`scripts`, `storyboards`), M4.5/M6 JSON | SQLite / JSON | `video_job_id` / `jobId` | SHA256 on M6 only | `SCRIPT`, `STORYBOARD` |
| Scene Graphs & Specs | `outputs/m43/`, `outputs/m44/`, `outputs/m6/` | JSON | Job directory path | None | `SCENE_GRAPH`, `VISUALIZATION`, `ANIMATION` |
| Image Frames | `outputs/m44/`, `outputs/free/` | PNG / JPG / PPM | Job directory path | None | `IMAGE_FRAME` |
| Audio Narration | `outputs/m43/`, `outputs/free/` | MP3 / WAV / AAC | Job directory path | None | `AUDIO` |
| Subtitles | `outputs/m43/`, `outputs/free/` | SRT / VTT / ASS | Job directory path | None | `SUBTITLE` |
| Rendered Clips & Final MP4 | `outputs/m6/jobs/*/final.mp4`, `outputs/m62_live/` | MP4 (H.264 + AAC) | `jobId` + `ownerId` | SHA256 + FFprobe in QA only | `VIDEO_CLIP`, `FINAL_VIDEO` |
| QC & Experiment Reports | `outputs/m5/`, `outputs/m6/artifacts/` | JSON | `jobId` + `ownerId` | SHA256 on M6 only | `QC_REPORT`, `EXPERIMENT_REPORT` |
