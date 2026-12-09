# M7.3 Chemical Reasoning Report

**Module:** `C:/Project/video/server/src/m73/chemistryReasoning.ts`  
**Integrated M4.2 Reference:** `C:/Project/video/server/src/domains/plugins/chemistry.ts`

## Implemented Capabilities

1. **Formula & Ionic Charge Parser (`parseChemicalSpecies`)**
   - Parses stoichiometric coefficients, element symbols, subscripts, nested parentheses (e.g., `Ca(OH)2`, `Fe2(SO4)3`), free electrons (`e-`), and explicit ionic charges (`Fe^2+`, `SO4^2-`).
2. **Exact Reaction Atom & Charge Conservation (`validateChemicalReaction`)**
   - Independently tallies every element on LHS vs RHS AND net electric charge on LHS vs RHS.
   - Live & unit evidence:
     - `2 H2 + O2 -> 2 H2O` -> `VALIDATED` (`EXP-F1`, `m64=uart-1796858959355-6ba89f1c`).
     - `6 CO2 + 6 H2O -> C6H12O6 + 6 O2` -> `VALIDATED` (`m73.test.ts` test #5).
     - Unbalanced `H2 + O2 -> H2O` -> `INVALID` with oxygen atom deficit counterexample (`EXP-F2`, `m64=uart-1796858959371-98530cbd`).
     - Charge-imbalanced `Fe^2+ -> Fe^3+` -> `INVALID` with net charge counterexample (`m73.test.ts` test #5).
3. **Molecular Valence, Lewis/VSEPR Geometry & Model-Hierarchy Audit (`validateMolecularGeometryAndBonding`)**
   - Verifies valence electron counts, VSEPR electron/molecular geometry, bond angles (within realistic gas-phase tolerance), and M4.2 `chemistryPlugin` parity for `H2O` (`8` valence electrons, bent, `~104.5 deg`).
   - Strictly separates `LEWIS`, `VSEPR`, `VALENCE_BOND`, `MOLECULAR_ORBITAL`, `COMPUTATIONAL_QM`, and `EXPERIMENTAL` model tiers.
   - Live evidence: `EXP-E1` (`CONDITIONALLY_VALID`, `m64=uart-1796858959319-4b2630be`) and negative `EXP-E2` (`180 deg linear` + `QM_EXACT` VSEPR overclaim -> `INVALID`, 2 counterexamples, `m64=uart-1796858959337-cb84d24b`).

## Limitations

- No quantum chemistry (DFT/HF/MP2) or RDKit 3D conformer optimizer is installed locally.
- Simplified Lewis/VSEPR diagrams are NEVER certified as complete electron-density descriptions; condensed-phase hydrogen-bonding shifts (e.g. liquid water / ice) are explicitly recorded as limitations.
