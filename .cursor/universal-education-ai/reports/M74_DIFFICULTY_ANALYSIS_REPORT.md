# M7.4 Concept Difficulty Analysis Report

**Source:** `C:/Project/video/server/src/m74/audienceAndDifficulty.ts` (`analyzeConceptDifficulty`)

## 10 Transparent Difficulty Factors

1. `ABSTRACTION` (`RULE_BASED_ESTIMATE` from M7.1 abstraction level)
2. `PREREQUISITE_DEPTH` (`DETERMINISTIC_COMPUTED` from M7.1 prerequisite DAG `max_depth` & `edges.length`)
3. `MATHEMATICAL_DEMAND` (`RULE_BASED_ESTIMATE`)
4. `VOCABULARY_COMPLEXITY` (`DETERMINISTIC_COMPUTED` from M7.1 decomposed concept count)
5. `CONCEPTUAL_NOVELTY` (`RULE_BASED_ESTIMATE`)
6. `INTERACTING_VARIABLES` (`DETERMINISTIC_COMPUTED` from concept graph connectivity)
7. `SPATIAL_REASONING` (`RULE_BASED_ESTIMATE`)
8. `TEMPORAL_REASONING` (`RULE_BASED_ESTIMATE`)
9. `COUNTERINTUITIVE_BEHAVIOR` (`RULE_BASED_ESTIMATE`)
10. `MISCONCEPTION_RISK` (`DETERMINISTIC_COMPUTED` from tracked misconceptions count)

## Honest Uncertainty Disclosure

Every `M74DifficultyProfile` carries `provenance_disclaimer` explicitly stating that indicators are deterministic graph metrics + rule-based pedagogical estimates, **NOT measured human cognitive load or learner comprehension**. Verified in `m74.test.ts` test #3.
