# M7.4 Cognitive Load & Pacing Report

**Source:** `C:/Project/video/server/src/m74/mathVisualPacing.ts` (`evaluateCognitiveLoadAndPacing`)

## Structural Pacing Metrics Computed Deterministically

- `estimated_total_duration_sec` vs `target_duration_sec`
- `new_concepts_count` and `max_prerequisite_depth` (from M7.1 DAG)
- `equation_density_per_min`
- `estimated_narration_wpm`
- `scene_transitions_per_min`

## Detected Pacing Issues

Automatically flags `TOO_MANY_CONCEPTS`, `FAST_EQUATION_TRANSITION` (`< 10s` for an equation segment), and `OVERLOADED_SCENE` (`HIGH` visual density paired with `> 155 wpm` narration).

## Honest Measurement Disclaimer

Every `M74PacingReport` carries `honest_measurement_disclaimer`:
> *"Pacing and load indicators are deterministic heuristic estimates from word/equation/segment counts — NOT measured human viewer cognitive load or empirical comprehension."*
