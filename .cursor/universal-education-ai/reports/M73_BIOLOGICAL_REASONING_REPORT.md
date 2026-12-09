# M7.3 Biological Reasoning Report

**Module:** `C:/Project/video/server/src/m73/bioAndStatsReasoning.ts` (`validateBiologicalClaim`)  
**Integrated M4.2 Reference:** `C:/Project/video/server/src/domains/plugins/biology.ts`

## Implemented Capabilities

1. **Photosynthesis Mechanism & Stoichiometry Audit (`biology_mode: "PHOTOSYNTHESIS"`)**
   - Cross-checks the summary equation `6 CO2 + 6 H2O -> C6H12O6 + 6 O2` using the deterministic chemical atom/charge validator (`validateChemicalReaction`) while disclosing that the mechanistic water-splitting stoichiometry involves `12 H2O` input / `6 H2O` product.
   - Separates light-dependent thylakoid reactions (Photosystems II/I, water photolysis releasing `O2`, ATP/NADPH generation) from the stromal Calvin-Benson-Bassham carbon-fixation cycle.
   - Detects classic educational misconceptions with reproducible counterexamples:
     - Claiming released `O2` originates from splitting `CO2` (falsified by `18O` isotope-tracer evidence, Ruben & Kamen 1941).
     - Claiming the Calvin cycle occurs *only* in the dark (falsified by its direct dependence on light-generated ATP/NADPH).
   - Live evidence: `EXP-G1` (`CONDITIONALLY_VALID`, `m64=uart-1796858959389-c0807197`) and negative `EXP-G2` (`INVALID`, 2 counterexamples, `m64=uart-1796858959405-d12b527c`).
2. **Epistemic Context & Generalization Guards (`GENERAL_MECHANISM`)**
   - Flags omitted species/population/environmental scope (e.g., C3 vs C4 vs CAM plants; oxygenic vs anoxygenic phototrophs; model organism overgeneralization to humans).
   - Rejects inferring biological causation solely from observational correlation without experimental control.
   - Distinguishes observed biological facts, experimental results, proposed mechanisms, evolutionary explanations, and open hypotheses.

## Limitations

- M4.2 `biologyPlugin` represents discrete conceptual stages rather than kinetic ODE enzyme networks or quantum exciton dynamics; this limitation is explicitly attached to every biological `M73SimulationValidationReport`.
