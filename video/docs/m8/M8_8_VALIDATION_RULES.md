# M8.8 — Validation Rules Catalog (15 Modular Validators)

All 15 validators implement `M88ValidatorDescriptor` (stable `validatorId`, `version = "1.0.0"`, `category`, `rules[]`) and execute inside fault-isolated `wrapValidator(...)` wrappers.

| # | Validator ID | Category | Key Rules & Detected Defects |
|---|---|---|---|
| 1 | `val_semantic_quality` | `semantic_correctness` | M7.9/M7.10 canonical context validation; detects `BITCOIN_NEURAL_SUBSTITUTION`, `SHA256_CALLED_ENCRYPTION`, `WRONG_MODEL_FOR_TOPIC` across Bitcoin, Neural Networks, DNA Replication, A\*, and Physics. |
| 2 | `val_concept_coverage` | `semantic_correctness` | Checks learning-objective coverage across scenes (`MISSING_ESSENTIAL_CONCEPT` → `REQUIRE_REVIEW`) and scene-objective traceability. |
| 3 | `val_scientific_correctness` | `scientific_and_algorithm_correctness` | Independently validates RK4 projectile range vs. exact vacuum analytical \(v_0^2\sin(2\theta)/g\), canonical SI unit `"m/s²"` (`INVALID_PHYSICAL_UNIT`), ideal gas \(PV = nRT\) residual, DNA Watson-Crick complementarity, and explicit model assumptions. |
| 4 | `val_algorithm_correctness` | `scientific_and_algorithm_correctness` | Verifies Bitcoin SHA-256 against `node:crypto` NIST FIPS 180-4 (`CORRUPTED_ALGORITHM_OUTPUT`), NN finiteness & non-negative MSE, A\* search metrics, and M8.4 `"merge_sort"` reference execution. |
| 5 | `val_visual_semantic_consistency` | `visual_semantic_consistency` | Inspects scene metadata, visual elements, and model bindings; blocks unrelated visuals (`UNRELATED_VISUAL_OBJECT`, e.g., neuron diagrams in Bitcoin or Bitcoin blocks in NN). |
| 6 | `val_simulation_integrity` | `simulation_and_interaction` | Verifies active sessions, detects `STALE_SIMULATION_STATE` (`lastComputedRevision < activeRevision`), and actively probes M8.6 `commitRevisionResult` stale-result rejection. |
| 7 | `val_interaction_functionality` | `simulation_and_interaction` | Verifies bound parameter IDs exist in M8.6 schema (`BROKEN_PARAMETER_BINDING`), actively mutates parameters on a real session to verify output propagation (not decorative controls), and verifies reset → `IDLE`. |
| 8 | `val_2d_3d_rendering` | `visual_semantic_consistency` | Checks graceful 2D fallback capability when WebGL is unavailable and live visualization payload availability. |
| 9 | `val_audio_quality` | `audio_and_narration` | Validates track configuration and volume bounds (`[0, 1]`, `INVALID_AUDIO_VOLUME`). Honestly marks unmaterialized acoustic LUFS/waveform checks in `untestedChecks` (`evidenceCoverage = 0.6`). |
| 10 | `val_narration_relevance` | `audio_and_narration` | Validates narration-to-scene binding, non-empty scripts, and absence of off-topic narration drift. |
| 11 | `val_subtitle_sync` | `subtitle_and_timeline` | Detects `SUBTITLE_EXCEEDS_DURATION` and `SUBTITLE_OVERLAP` against scene/timeline bounds. |
| 12 | `val_timeline_consistency` | `subtitle_and_timeline` | Verifies contiguous non-overlapping scene ranges (`TIMELINE_RANGE_MISMATCH`) and total timeline duration alignment (`TIMELINE_DURATION_DRIFT`). |
| 13 | `val_accessibility` | `accessibility_and_usability` | Checks caption availability, reduced-motion support, keyboard control descriptors, and explicit execution/error state visibility. |
| 14 | `val_performance` | `performance_and_stability` | Measures real execution latency (`< 500ms`), bounded history/timeline caps (`<= 200` / `<= 40`), and records real Node RSS memory + platform/CPU environment. |
| 15 | `val_experience_completeness` | `semantic_correctness` | Validates minimum scene structure (`>= 2` scenes), unique scene IDs, and honest mastery notice (`PLAYBACK_COMPLETION_DOES_NOT_EQUAL_LEARNER_MASTERY`). |

## Repair Policy Matrix

| Action | Behavior in `runControlledM88RepairLoop` |
|---|---|
| `AUTO_FIX` | Deterministic safe repair applied (`SUBTITLE_EXCEEDS_DURATION`, `SUBTITLE_OVERLAP`, `TIMELINE_RANGE_MISMATCH`, `TIMELINE_DURATION_DRIFT`, `INVALID_AUDIO_VOLUME`, `INVALID_PHYSICAL_UNIT`, `BROKEN_PARAMETER_BINDING`, `STALE_SIMULATION_STATE`, `WRONG_MODEL_FOR_TOPIC`), immediately followed by full revalidation. |
| `SUGGEST_FIX` | Reported as actionable guidance; not auto-mutated. |
| `REQUIRE_REVIEW` | Escalated for human review (e.g., `MISSING_ESSENTIAL_CONCEPT`, `SHA256_CALLED_ENCRYPTION`); never silently alters user topic or learning objectives. |
| `BLOCK` | Hard stop (e.g., `BITCOIN_NEURAL_SUBSTITUTION`, `UNRELATED_VISUAL_OBJECT`, `CORRUPTED_ALGORITHM_OUTPUT`, `PHYSICS_EQUATION_MISMATCH`). |
