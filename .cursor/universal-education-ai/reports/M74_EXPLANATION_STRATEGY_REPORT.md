# M7.4 Explanation Strategy & Multi-Style Report

**Source:** `C:/Project/video/server/src/m74/strategyAndBuilder.ts` (`selectExplanationStrategies`, `buildProgressiveExplanationSegments`)

## 12 Supported Strategies & M4.5 Narrative Alignment

- `INTUITIVE_FIRST` -> `abstract_analogy_formal_explanation`
- `CONCRETE_TO_ABSTRACT` -> `concept_example_visualization_application`
- `QUESTION_DRIVEN` -> `question_discovery_explanation_conclusion`
- `PROBLEM_SOLUTION` -> `problem_mechanism_solution`
- `VISUAL_DISCOVERY` -> `concept_example_visualization_application`
- `MATHEMATICAL_DERIVATION` -> `problem_mechanism_solution`
- `EXPERIMENTAL_INQUIRY` -> `observation_hypothesis_experiment_result`
- `MECHANISM_FIRST` -> `cause_process_effect`
- `COMPARATIVE_EXPLANATION` -> `comparison_difference_implication`
- `HISTORICAL_DISCOVERY` -> `historical_development_modern_impact`
- `SYSTEMS_THINKING` -> `cause_process_effect`
- `CASE_STUDY` -> `concept_example_visualization_application`

## Progressive 8-Level Selection & 10 Styles

- Supports multi-strategy videos (primary + secondary strategies per plan, each justified).
- Selects ONLY progressive levels (`L1_INTUITION`..`L8_DEEP_CONNECTIONS`) contributing to audience & duration while ALWAYS retaining `L7_LIMITATIONS` so scientific boundaries are never hidden.
- Supports all 10 presentation styles (`SIMPLE`, `VISUAL`, `INTUITIVE`, `MATHEMATICAL`, `SCIENTIFIC`, `DOCUMENTARY`, `EXPERIMENTAL`, `CINEMATIC`, `TECHNICAL`, `DEEP_DIVE`) — style changes presentation, NEVER scientific truth.
