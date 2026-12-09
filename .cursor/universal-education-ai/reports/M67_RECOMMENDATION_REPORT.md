# M6.7 — Template Recommendation & Improvement Report

**Date:** 2026-12-09
**Source:** `C:/Project/video/server/src/m67/templateEngine.ts` (`generateRecommendations`, `listRecommendations`)

## 1. Bounded Recommendation Policy

Every generated recommendation is persisted in `m67_template_recommendations` with:
- `recommendation_id`
- `affected_template_id` & `affected_version`
- `recommendation_type`: one of `ADD_SCENE_COMPONENT`, `IMPROVE_EXPLANATION_ORDER`, `CHANGE_VISUALIZATION_METHOD`, `IMPROVE_SUBTITLE_DENSITY`, `ADJUST_RENDER_PROFILE`, `ADD_SCIENTIFIC_LIMITATIONS`, `ADD_MISCONCEPTION_CORRECTION`
- `summary`, `evidence[]`, `expected_benefit`, `potential_risk`, `validation_requirement`
- `status: "PENDING_REVIEW"`
- `auto_applied: false` (strictly typed literal `false`)

## 2. Safety Guarantees

- **No automatic modification of `ACTIVE` templates.** Applying any recommendation requires creating a brand-new semver version via `createNewVersion()`, which runs the full 6-layer validation engine.
- **Zero self-modification of source code.**
- Verified in `src/m67/m67.test.ts` and during all 4 live experiments (each produced 1 traceable bounded recommendation with `auto_applied: false` and `status: "PENDING_REVIEW"`).
