# M7.5 Timeline Synchronization Report

**Source:** `C:/Project/video/server/src/m75/representationAndComposition.ts`, `cameraLightingMotionAssets.ts`

## Authoritative M4.3 Timeline Alignment

- Every `M75SceneSpec` and `M75MotionEventSpec` maps explicitly to `explanation_segment_id`, `subtitle_segment_id`, `[start_sec, end_sec]`, `trigger_condition`, and `expected_visual_state`.
- When actual M4.3 audio/subtitle timeline intervals (`actual_timeline_segments`) are supplied, M7.5 preserves exact timestamps verbatim (`timing_source: "ACTUAL_M43_TIMELINE"`) rather than guessing from text length (`m75.test.ts` test #2).
- When invoked standalone in Create preview before audio synthesis, M7.5 honestly tags `timing_source: "ESTIMATED_EXPLANATION_SEGMENT"`.
