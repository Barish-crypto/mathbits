# M4.5 Multi-Variant Generation Report

**Date:** 2026-12-09
**Source:** `C:/Project/video/server/src/m45/variantEngine.ts`
**Status:** IMPLEMENTED

## Supported Variants (`M45VariantType`)

| Variant | Default Narrative Structure | Density | Camera Intensity | Visual Simplification | Motion Boost |
|---------|-----------------------------|---------|------------------|-----------------------|--------------|
| `scientific` | Domain analytical default | `high` | `0.72` | `false` | `1.00` |
| `cinematic` | `question_discovery_explanation_conclusion` | `medium` | `1.18` | `false` | `1.25` |
| `conceptual` | `abstract_analogy_formal_explanation` | `low` | `0.85` | `true` | `1.08` |
| `technical` | `problem_mechanism_solution` | `high` | `0.80` | `false` | `1.15` |
| `documentary` | `historical_development_modern_impact` | `medium` | `1.05` | `false` | `1.12` |

## Anti-Duplicate Guarantee (`verifyVariantsDifferMeaningfully`)

- Enforces every pair of variants differs across at least **2 director dimensions** (`narrativeStructure`, `informationDensity`, `cameraIntensity`, `simplifyVisuals`, `pacingMultiplier`, `visualPaletteAndMotion`).
- All variants share the **exact same M4.2 verified domain model and scientific constraints**.
- Live rendered MP4 evidence confirms distinct bitstreams & SHA256 hashes across every variant pair:
  - Exp A (`scientific` vs `cinematic`): `5,704,333 B (878 kbps)` vs `6,180,080 B (951 kbps)`
  - Exp B (`scientific` vs `documentary`): `13,494,856 B (2,076 kbps)` vs `13,133,130 B (2,020 kbps)`
  - Exp C (`scientific` vs `conceptual`): `4,045,207 B (622 kbps)` vs `4,069,458 B (626 kbps)`
- Bounded by `budget.maxVariants` (default `3`, live experiment cap `2`).
