# M6.7 — Adaptive Production Planning Report

**Date:** 2026-12-09
**Source:** `C:/Project/video/server/src/m67/templateEngine.ts` (`buildAdaptiveProductionPlan`)

## 1. Adaptation Parameters & Hard Constraints

Before any workflow executes, `buildAdaptiveProductionPlan()` produces an auditable `AdaptiveProductionPlan` containing:
- Selected `template_id` and exact `template_version`
- Ranked `alternatives` and explicit `selection_reasons`
- `missing_capabilities` and `known_limitations`
- `expected_artifacts`, `resource_estimate`, and `validation_requirements`
- Adapted parameters:
  - `narrative_structure` & `explanation_order`
  - `visual_style` (from verified M4.2/M4.4 visual engine)
  - `scene_count` (bounded by target duration, e.g., `6` scenes for 48s target)
  - `animation_density` (`low` / `medium` / `high`)
  - `narration_wpm` (e.g., `130` introductory, `145` intermediate, `155` advanced)
  - `subtitle_density` (`compact` for `9:16` vertical vs `balanced` for `16:9` landscape)
  - `rendering_profile` (`1080×1920` or `1920×1080`, `30fps`, `h264`, `uses_3d: false` on CPU-only host)
  - `qc_thresholds` (`scientific_accuracy_hard_gate: true` — **never relaxed for engagement**)

## 2. Executability Gate

- For `IMPLEMENTED`, `PARTIAL`, and `EXPERIMENTAL` templates passing 6-layer validation, `plan.executable = true`.
- For `UNSUPPORTED` templates (e.g., Economics, Engineering, Earth Science), `plan.executable = false`, `missing_capabilities` enumerates exact gaps, and `executeTemplateProduction()` refuses execution with status `BLOCKED`.
