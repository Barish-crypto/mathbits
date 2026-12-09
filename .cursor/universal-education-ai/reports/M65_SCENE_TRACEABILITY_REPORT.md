# M6.5 Scene Traceability Report

**Version:** M6.5  
**Date:** 2026-12-09  
**Source:** `video/server/src/m65/analyzers.ts` (`analyzeSceneTraces`), `video/server/src/m65/dbAdapter.ts` (`m65_scene_traces`)

## 1. Storyboard & Scene Traceability Contract

Every persisted scene in `m65_scene_traces` records:
- `scene_id`, `job_id`, `storyboard_panel_id`, `scene_purpose`
- `concept_ids`, `claim_ids`, `evidence_ids`, `script_segment_ids`
- `visual_elements` (typed element IDs, kinds, scale notes)
- `animation_events` (IDs, state transitions, causal direction tags)
- `assumptions`, `limitations`
- `illustrative_scale_disclosed` (boolean — explicitly marks non-physical/schematic proportions)
- `validation_status` (`M65VerificationStatus`)

## 2. Automated Scene Validation Rules (`analyzeSceneTraces`)

Detects:
- `SCENE_UNSUPPORTED_VISUAL`: visual representation claiming scientific facts without claim/evidence linkage.
- `SCENE_CONTRADICTS_CLAIM`: scene references a `CONTRADICTED` claim (critical error).
- `SCENE_MISSING_MODEL_ASSUMPTIONS`: scene renders a model/simulation with empty `assumptions`.
- `SCENE_UNLABELED_SCHEMATIC_SCALE`: scene omits `illustrative_scale_disclosed` when using schematic/non-to-scale visuals (warns & emits required disclosure label).
- `SCENE_INCORRECT_CAUSAL_DIRECTION`: flags animation events whose declared causal direction contradicts validated `CAUSES` graph edges.
- `SCENE_MISLEADING_ANALOGY`: flags analogy visual elements missing explicit analogy labeling.

## 3. Live Verification

- Unit tested in `video/server/src/m65/m65.test.ts`.
- Live verified in Experiments A, B, and C with `illustrative_scale_disclosed: true` and documented assumptions/limitations (`0` scene errors).
