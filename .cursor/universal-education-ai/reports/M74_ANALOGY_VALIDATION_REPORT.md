# M7.4 Analogy & Metaphor Validation Report

**Source:** `C:/Project/video/server/src/m74/examplesAnalogiesMisconceptions.ts`, `explanationEngine.ts`, `qualityAndRefinement.ts`

## Mandatory Analogy Fields & Hard Gate

Every `M74AnalogyItem` explicitly separates:
- `similarity_mapping[]` (what maps accurately)
- `differences[]` (what does NOT map)
- `applicable_conditions[]`
- `known_failure_points[]`
- `misconceptions_it_may_create[]`
- `scientific_validation` (linked to M7.3 `ANALOGICAL` boundary validation)
- `never_replaces_mechanism_notice`

## Verified Examples & Negative Rejection

- **General Relativity Rubber-Sheet Analogy (`an-gr-rubber-sheet`)**: Explicitly documents circular dependence on external Earth gravity and omission of time-dimension curvature (`g_00`) that drives weak-field Newtonian free fall (`m74.test.ts` test #3).
- **Negative Hard-Gate Test (`m74.test.ts` test #6a)**: Injecting an analogy claiming `"A rubber sheet literally is the exact physical mechanism of general relativity"` is validated by M7.3 as `INVALID`, setting `scientific_accuracy_hard_gate_passed = false`, `status = BLOCKED_SCIENTIFIC_GATE`, and `can_proceed_to_video = false`.
