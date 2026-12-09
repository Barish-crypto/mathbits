# M6.7.1 — Create Result Page Report

**Component:** `C:/Project/video/dashboard/src/components/CreateUnifiedStudio.tsx` mounted on `C:/Project/video/dashboard/src/app/create/page.tsx`

## 1. Complete 16-Item Result Content Coverage

1. **Final MP4 preview:** `<video controls>` mounts **only** when `video.exists && video.integrity_verified && video.preview_url` (streams raw binary via `proxyBinaryToBackend` with HTTP `Range` support).
2. **Actual video duration:** FFprobe-measured `duration_sec` (24.0s verified across all 4 live runs).
3. **Resolution and frame rate:** FFprobe-measured `1080×1920`, `30 fps`.
4. **File size:** Actual byte size (`size_bytes`) formatted accurately.
5. **Video and audio metadata:** FFprobe `h264`, `aac`, `48000 Hz`, `yuv420p`, `probed_by: ffprobe`.
6. **Authorized download link:** `/api/create/jobs/:id/download` (`Content-Disposition: attachment; filename="mathbits-<id>.mp4"`), bit-exact verified against disk SHA256.
7. **Script:** All generated script segments with timecodes and linked claim IDs.
8. **Subtitles:** Parsed SRT cues (`index`, `start --> end`, text).
9. **Storyboard:** Scene-by-scene visual cue table with timecodes & narration excerpt.
10. **Production summary:** `create_job_id`, `m6_job_id`, `workflow_execution_id`, `template_id@version`, detected domain/concept, resource allocation lease IDs.
11. **Scientific verification report:** Dedicated panel showing `scientific_qc.status`, verified/total/disputed claims, consulted source count, and explicit scientific gate state.
12. **Quality control report:** Separate Technical QC panel showing `technical_qc.status`, automated score, individual check pass/fail rows, and honest warnings.
13. **Source and evidence references:** Consulted sources list with `source_id`, `title`, `type`, `consulted` badge, and `reference`.
14. **Template and version:** Exact M6.7 template ID and immutable version (`e.g. tpl-math-fourier-signal@1.0.0`).
15. **Job history:** Persistent list of past Create jobs from SQLite with click-to-inspect recovery.
16. **Artifact integrity status:** M6.4 table listing every registered artifact ID, logical key, SHA256 digest, byte size, physical presence, and `VERIFIED` integrity badge.

## 2. Honest PARTIAL vs COMPLETED & Binary Proxy Fix

- `PARTIAL` results render an amber banner and never display green success or a fake `<video>` element if `final_video_mp4` is missing or fails SHA256 verification.
- During live E2E verification, we caught and fixed UTF-8 binary corruption caused by passing MP4 streams through the JSON-oriented `proxyToBackend` helper. Adding `proxyBinaryToBackend` in `dashboard/src/lib/backend.ts` achieved **100% bit-exact 5-way SHA256 match** across all 4 live experiments.
