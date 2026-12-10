# M7.5 Scene Composition & Shot Grammar Report

**Source:** `C:/Project/video/server/src/m75/representationAndComposition.ts` (`composeAdaptiveScenes`)

## 10 Composition Patterns & 11-Beat Adaptive Grammar

- Supports `SINGLE_OBJECT_EXPLANATION`, `MULTI_OBJECT_INTERACTION`, `BEFORE_AND_AFTER_COMPARISON`, `SEQUENTIAL_PROCESS`, `CAUSE_AND_EFFECT`, `SCALE_COMPARISON`, `SPATIAL_DECOMPOSITION`, `ABSTRACT_TO_CONCRETE`, `MULTI_PANEL`, `PROGRESSIVE_DISCLOSURE`.
- Adapts shot beats from the M7.4 `ExplanationPlan` (`INTRODUCE_QUESTION`, `ESTABLISH_SUBJECT`, `SHOW_EXAMPLE`, `ANIMATE_MECHANISM`, `HIGHLIGHT_COMPONENTS`, `REVEAL_GOVERNING_PRINCIPLE`, `SHOW_RELATIONSHIPS`, `EXPLAIN_LIMITATIONS`, `SUMMARIZE_INSIGHT`).
- Enforces **progressive disclosure** (scene 1 reveals 1 focal object, scene 2 reveals 2, later scenes reveal supporting elements) and tracks `continuity_preserved_ids` so object identity keys and semantic colors remain identical across shots.
- Reserves M4.4 `computeSafeZones` bottom subtitle safe band (`y >= 0.865`) on every scene.
