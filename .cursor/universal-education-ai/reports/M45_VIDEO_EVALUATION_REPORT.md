# M4.5 Video Evaluation Engine Report

**Date:** 2026-12-09
**Source:** `C:/Project/video/server/src/m45/evaluationEngine.ts`
**Status:** IMPLEMENTED

## Six Evidence-Based Evaluation Dimensions

1. **Scientific Accuracy (`scientific_accuracy`)** — Hard blocker on any `M4.2 DomainPlugin.validateScientificConsistency` error, M4.3 scientific QC failure, or `UNSUPPORTED` domain status.
2. **Educational Clarity (`educational_clarity`)** — Backed by `validateNarrativePlan` and per-scene `wordsPerSec` measurements (`> 3.5 wps` warning, `> 4.8 wps` critical).
3. **Visual Quality (`visual_quality`)** — Backed by `validateCinematicPlan` zoom/clipping checks and real FFmpeg `freezedetect` segments from `artifacts/qc_report.v1.json`.
4. **Narrative Quality (`narrative_quality`)** — Backed by scene count and pairwise word-bigram repetition score.
5. **Audiovisual Sync (`audiovisual_sync`)** — Backed by `validateCompositionIntegrity` and M4.3 FFprobe A/V duration alignment checks.
6. **Technical Quality (`technical_quality`)** — Hard blocker on any automated FFprobe/FFmpeg check failure (`resolution`, `fps`, `audio`, `duration`, `blackdetect`, `sha256`, `m44_scene_sync`). Remains `NOT_VERIFIED` in planning-only mode.

## Anti-Fabrication Guarantees

- **No fake audience metrics:** Never generates retention, watch time, engagement, or satisfaction scores.
- **Explicit human boundary:** Every `M45EvaluationReport` sets `humanReviewStatus: "NOT_VERIFIED"` and lists 5 `HUMAN_ONLY_NOT_VERIFIED_ITEMS`.
- **No score masking:** If `hasHardBlocker === true`, `automatedVerdict` is strictly `"FAILED"` and `automatedScore` is capped `<= 35`.
