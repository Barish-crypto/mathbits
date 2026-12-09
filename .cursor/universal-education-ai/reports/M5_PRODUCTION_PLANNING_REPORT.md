# M5 — Production Planning Report (Phase E)

**Source:** `C:/Project/video/server/src/m5/productionPlanner.ts`

## 1. Deterministic Planning & Schema Validation
`buildAutonomousProductionPlan` integrates directly with M4.3 and M4.5 to select:
- `domainId`, `conceptId`, `educationalObjective`
- `narrativeStrategy`, `visualStrategy`, `animationMethod`, `cameraStrategy`, `audioStrategy`
- `targetDurationSec` (clamped `45–65s`), `orientation` (`vertical_9x16 | landscape_16x9`), `variantTypes`
- `qualityRequirements` and `resourceBudget` (`DEFAULT_M5_RESOURCE_BUDGET`: `freeLocalOnly: true`, `allowPaidProviders: false`, `maxVariants: 2`, `maxRefinementIterations: 1`).

Every major choice is recorded as an `M5PlanningDecision` (`decisionId`, `inputs`, `selectedOption`, `alternatives`, `reasoning`, `constraints`, `evidenceReferences`, `expectedResult`, `validationMethod`).

`validateProductionPlanSchema(plan)` enforces strict schema & FREE-budget validation before execution.

## 2. Live Experiment Plans Verified
- Exp A (`mathematics/derivative_tangent`): 2 variants (`scientific`, `cinematic`), 52s, `1080x1920@30fps`, `2d_analytical_construction`, `edge-tts` / SAPI fallback.
- Exp B (`physics/energy_conservation`): `scientific`, 52s, `1080x1920@30fps`, `3d_scientific_simulation` (`M4.4 CPU 3D Z-buffer`).
- Exp C (`biology/photosynthesis`): `scientific`, 52s, `1080x1920@30fps`, `3d_scientific_simulation` (`M4.4 CPU 3D Z-buffer`).
