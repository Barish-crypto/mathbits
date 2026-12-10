# M7.5 Visual Quality & Adaptive Refinement Report

**Source:** `C:/Project/video/server/src/m75/qualityAndRefinement.ts`

## 15 Evaluation Dimensions & Non-Compensatory Hard Gates

1. `CONCEPTUAL_ACCURACY` (**HARD GATE**)
2. `SCIENTIFIC_CORRECTNESS` (**HARD GATE**)
3. `VISUAL_CLARITY`
4. `HIERARCHY`
5. `READABILITY`
6. `COMPOSITION`
7. `MOTION_QUALITY` (**HARD GATE**)
8. `CAMERA_SUITABILITY` (**HARD GATE**)
9. `LIGHTING_CONSISTENCY`
10. `COLOR_CONSISTENCY`
11. `NARRATION_SYNCHRONIZATION`
12. `SUBTITLE_SAFETY` (**HARD GATE**)
13. `CONTINUITY`
14. `RENDERING_QUALITY` (**HARD GATE**)
15. `ACCESSIBILITY`

## Bounded Refinement (`runBoundedVisualRefinement`)

- Capped at `maxIterations <= 3`; preserves version history (`v1 -> v2`) and diff summaries.
- Auto-repairs fixable layout/readability/continuity defects (`SUBTITLE_OVERLAP`, `TEXT_OVERLAP`, `UNREADABLE_LABEL`, `OBJECT_OVERLAP`, `CAMERA_DISORIENTATION`, `INCONSISTENT_OBJECT_IDENTITY`) while **refusing** to auto-bypass `SCIENTIFIC_CONTRADICTION`, `UNSUPPORTED_RENDERER`, or `MISLEADING_MOTION` (`m75.test.ts` tests #5 & #6).
