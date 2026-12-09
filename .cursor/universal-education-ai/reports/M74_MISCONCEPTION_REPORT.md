# M7.4 Misconception Prevention Report

**Source:** `C:/Project/video/server/src/m74/examplesAnalogiesMisconceptions.ts`

## Epistemic Prevalence Discipline

M7.4 NEVER claims a misconception is "common" without a credible basis; every `M74MisconceptionItem` explicitly tags `prevalence_classification`:
- `SOURCED_LITERATURE` (backed by documented references/M7.3 checks)
- `POTENTIAL_CONCEPTUAL_MISUNDERSTANDING` (used for general fallback topics lacking external survey citations)

## Verified Domain Misconceptions Addressed Across Phase R

1. **Entropy**: "Entropy always means visual disorder/messiness" + "Living organisms violate the Second Law" (open vs isolated system).
2. **General Relativity**: "Gravity pulls objects down into a physical 2D rubber-sheet dip."
3. **Photosynthesis**: "Released `O2` comes from `CO2`" (falsified by `18O` water photolysis) + "Calvin cycle occurs only in the dark."
4. **Fourier Series**: "Adding enough harmonics eliminates Gibbs overshoot at jump discontinuities."
5. **Backpropagation**: "Neural networks simply memorize lookup answers / guarantee global minima."
6. **Molecular Orbitals**: "Lewis/VSEPR completely describe electron bonding" (fails on `O2` paramagnetism).
7. **Evolution**: "Individual organisms intentionally adapt traits they need."
8. **Electromagnetic Induction**: "A stronger stationary magnet induces a larger steady voltage."

Each misconception includes `why_attractive`, `why_wrong_or_incomplete`, `correct_explanation`, `recommended_visual_demonstration`, and `recommended_corrective_narration`.
