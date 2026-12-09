# M7.1 — Complexity & Abstraction Analysis Report

**Date:** 2026-12-10  
**Implementation:** `analyzeTopicComplexity()` in `C:/Project/video/server/src/m71/analysisEngines.ts`

## 1. Transparent 9-Factor Scoring Model
Every topic complexity assessment exposes all 9 required Phase G factors with explicit raw values, normalized `[0..1]` scores, weights, and explanations:
1. `core_concept_count` (`MEASURED_FACT`)
2. `dependency_count` (`MEASURED_FACT`)
3. `mathematical_prerequisites` (`DETERMINISTIC_STRUCTURAL_ESTIMATE`)
4. `domain_breadth` (`MEASURED_FACT`)
5. `abstraction_level` (`DETERMINISTIC_STRUCTURAL_ESTIMATE`)
6. `causal_relationship_count` (`MEASURED_FACT`)
7. `dynamic_behavior` (`DETERMINISTIC_STRUCTURAL_ESTIMATE`)
8. `simulation_need` (`DETERMINISTIC_STRUCTURAL_ESTIMATE`)
9. `evidence_uncertainty` (`UNKNOWN` / `MEASURED_FACT`)

## 2. Strict Epistemic Separation (Non-Probabilistic)
`ComplexityAnalysis` explicitly separates:
- `measured_facts` (counts derived directly from the concept & prerequisite graph)
- `deterministic_structural_estimates` (heuristic rubric outputs)
- `model_generated_judgments` (empty in deterministic local mode; explicitly isolated if local LLM summary is enabled)
- `unknown_information` (items requiring M7.2 literature retrieval)

Scores are mapped to `VERY_LOW`, `LOW`, `MEDIUM`, `HIGH`, `VERY_HIGH`, or `UNKNOWN`. No heuristic or LLM score is ever presented as a statistical probability.

## 3. Observed Live Experiment Complexity Scores
| Experiment | Topic | Category | Abstraction | Composite Score |
|---|---|---|---|---|
| A | Fourier Series and Signal Reconstruction | `HIGH` | `ABSTRACT` | `0.674` |
| B | Spacetime Curvature and General Relativity | `MEDIUM` | `FORMAL_AXIOMATIC` | `0.611` |
| C | Photosynthesis and Cellular Energy Conversion | `LOW` | `SEMI_ABSTRACT` | `0.396` |
| D | Molecular Orbitals and Chemical Bonding | `LOW` | `ABSTRACT` | `0.393` |
| E | Neural Network Backpropagation | `HIGH` | `ABSTRACT` | `0.727` |
| F | Information Theory, Entropy, and Biological Systems | `HIGH` | `ABSTRACT` | `0.672` |
