# M6.5 Temporal Traceability Report

**Version:** M6.5  
**Date:** 2026-12-09  
**Source:** `video/server/src/m65/analyzers.ts` (`validateTemporalTraceability`), `video/server/src/m65/dbAdapter.ts` (`m65_timeline_intervals`)

## 1. Actual-MP4 Timeline Mapping Contract

Table: `m65_timeline_intervals` tracks intervals mapped against actual rendered MP4 metadata (from real `ffprobe` via M6.4 `UniversalArtifactRegistry`):
- `interval_kind`: `SCENE` | `SCRIPT_SEGMENT` | `SUBTITLE_CUE` | `ANIMATION_EVENT` | `CLAIM_APPEARANCE`
- `ref_id`, `scene_id`, `claim_ids` (supports multiple claims per interval), `artifact_id`
- `start_sec`, `end_sec`, `actual_video_duration_sec`

## 2. Automated Temporal Validation Rules (`validateTemporalTraceability`)

1. Rejects non-positive / unrendered video durations (`INVALID_VIDEO_DURATION`) — never infers final timing from an unrendered storyboard.
2. Rejects reversed or negative ranges (`start_sec < 0` or `end_sec <= start_sec` → `INVALID_TIME_RANGE`).
3. Rejects intervals exceeding actual FFprobe MP4 duration (`EXCEEDS_VIDEO_DURATION`, tolerance `0.25s`).
4. Verifies every `CLAIM_APPEARANCE` interval overlaps its enclosing `SCENE` and `SCRIPT_SEGMENT` window (`CLAIM_OUTSIDE_SCENE_WINDOW`).
5. Verifies `SUBTITLE_CUE` intervals do not misattribute text outside their declared `SCENE` bounds (`SUBTITLE_SCENE_MISMATCH`).
6. Verifies `ANIMATION_EVENT` windows correspond to active scene intervals (`ANIMATION_OUTSIDE_SCENE_WINDOW`).

## 3. Live Verification

- Unit tested with negative time-range overflow (`> actual_video_duration_sec`) in `m65.test.ts`.
- Live verified on all 3 freshly rendered `52.0s` MP4s (`Experiments A, B, C`): `0` temporal issues.
