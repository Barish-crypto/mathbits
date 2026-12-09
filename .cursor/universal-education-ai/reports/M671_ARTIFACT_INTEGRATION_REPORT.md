# M6.7.1 — Artifact Registry Integration Report

**Files:** `C:/Project/video/server/src/m671/service.ts`, `server/src/m64/universalArtifactRegistry.ts`

## 1. Real M6.4 Artifact Governance (13 Artifacts per Full Video Job)

Every M6.7.1 job registers all major intermediate and final deliverables into the existing `UniversalArtifactRegistry` (`m64_artifacts` in `reel_factory.db`), retaining `artifact_id`, `job_id` (`m6_job_id`), `workflow_execution_id`, `workflow_node_id`, `producer`, `version`, `content_hash` (SHA256), `size_bytes`, `physical_presence`, `integrity_status`, and `created_at`:

1. `create_request` (`CONFIG` / `REQUEST`)
2. `topic_understanding` (`RESEARCH_NOTES`)
3. `domain_model` (`KNOWLEDGE_MODEL`)
4. `template_selection` (`TEMPLATE_SNAPSHOT`)
5. `research_bundle` (`RESEARCH_NOTES`)
6. `director_plan` (`EXPLANATION_PLAN`)
7. `educational_script` (`SCRIPT`)
8. `storyboard` (`STORYBOARD`)
9. `scene_graph` (`SCENE_GRAPH`)
10. `audio_mix` (`AUDIO_TRACK`)
11. `subtitles_srt` (`SUBTITLE`)
12. `authoritative_timeline` (`SCENE_GRAPH`)
13. `qc_report` (`QC_REPORT`)
14. `final_video_mp4` (`FINAL_VIDEO` — registered ONLY in `full_video` mode with `probe_media: true`)

## 2. Physical Existence, FFprobe & SHA256 Integrity Verification

- `final_video_mp4` is registered using its real physical path (`existing_file_path`) and verified with `artifactRegistry.verifyArtifact(mp4ArtId, "m671_unified_create")`.
- Preview (`preview_url`) and download (`download_url`) links are emitted **only** when `physical_presence === "PRESENT"` AND `integrity_status === "VERIFIED"`.
- **Idempotent Retry Protection:** Both `registerM64ContentIdempotent` and `registerM64FileIdempotent` check existing `(job_id, logical_key)` entries and re-verify SHA256 before registering. Verified in `m671.test.ts`: retrying a job produces **0 duplicate M6.4 artifacts** (`afterCount === beforeCount`).
- **Plan-Only Honesty:** In `plan_and_evidence_only` mode, `final_video_mp4` is never registered and the job honestly terminates as `PARTIAL` (never `COMPLETED`).
