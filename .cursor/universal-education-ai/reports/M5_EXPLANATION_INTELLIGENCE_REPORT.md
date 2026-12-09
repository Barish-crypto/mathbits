# M5 — Explanation Intelligence Report (Phase D)

**Source:** `C:/Project/video/server/src/m5/explanationPlanner.ts`

## 1. Supported Strategies (11/11)
`M5_EXPLANATION_STRATEGIES`:
`first_principles`, `step_by_step_derivation`, `visual_analogy`, `concrete_example`, `mathematical_proof`, `mechanism_explanation`, `comparative_explanation`, `historical_development`, `simulation_based`, `cause_and_effect`, `experimental_explanation`.

## 2. Scientific Meaning Preservation & Epistemic Labeling
Every `M5ExplanationPlan` records:
- `targetConcept`, `requiredPrerequisites`, `primaryStrategy`, `secondaryStrategies`
- Ordered `steps[]` where every step carries an explicit `epistemicLabel` (`established_fact | mathematical_derivation | scientific_model | approximation | analogy | hypothesis | open_question`)
- `supportingEvidenceIds`, `mathematicalRequirements`, `visualRequirements`, `commonMisconceptions`, `knownLimitations`, `validationCriteria`, and `preservesScientificMeaning: boolean`.

## 3. Live Experiment Strategy Selections
- **Experiment A (Mathematics — Derivative):** `step_by_step_derivation` (secant $\Delta y/\Delta x \to$ limit $\Delta x \to 0 \to$ tangent slope $f'(x)$).
- **Experiment B (Physics — Conservation of Energy):** `simulation_based` (parabolic potential/kinetic exchange under closed frictionless assumption $U + K = E$).
- **Experiment C (Biology — Photosynthesis):** `mechanism_explanation` (two-stage chloroplast spatial separation: Thylakoid light-dependent reactions + Stroma Calvin cycle).
