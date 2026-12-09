# M7.3 Assumption & Limitation Analysis Report

**Module:** `C:/Project/video/server/src/m73/assumptionsAndCounterexamples.ts` (`extractAndAuditAssumptions`, `deriveDownstreamProductionImpact`)

## Assumption Taxonomy (9 Types)

Every `ScientificReasoningCase` structures assumptions across all 9 required `M73_ASSUMPTION_TYPES`:
`MATHEMATICAL`, `PHYSICAL`, `CHEMICAL`, `BIOLOGICAL`, `STATISTICAL`, `COMPUTATIONAL`, `ENVIRONMENTAL`, `IDEALIZATION`, `APPROXIMATION`.

Each `M73AssumptionRecord` preserves:
- `assumption_id`, `assumption_type`, `description`, `source`, `reason`
- `validity_conditions`, `consequences_if_omitted`, `sensitivity` (`LOW` | `MEDIUM` | `HIGH`)
- `known_limitations`, `explicitly_stated_in_claim`

## Missing Assumption Detection & M4 Downstream Impact

- `extractAndAuditAssumptions()` compares required domain conditions emitted by deterministic validators against both `claim` prose and `userAssumptions`.
- Any required assumption absent from the claim text is recorded in `missing_assumptions[]` with `sensitivity: "HIGH"`.
- **Graduated M4 Gating Policy (`deriveDownstreamProductionImpact`):**
  - `INVALID` / `CONTRADICTED` -> `BLOCK_INVALID_CLAIM` (`can_proceed_to_video: false`)
  - `ANALOGICAL` -> `ALLOW_AS_LABELED_ANALOGY` (`can_proceed_to_video: true`, requires explicit on-screen analogy label)
  - `VALIDATED` with zero missing assumptions -> `ALLOW_AS_FACT` (e.g., `EXP-B1` Chain Rule!)
  - `VALIDATED` / `CONDITIONALLY_VALID` / `PARTIALLY_VALID` with missing/scoped assumptions -> `ALLOW_WITH_REQUIRED_QUALIFIER` (lists exact `required_on_screen_qualifiers`, e.g. vacuum/no-drag, gas-phase VSEPR, Dirichlet/Gibbs conditions)
  - `INSUFFICIENT_EVIDENCE` / `NOT_FORMALLY_VERIFIED` / `UNSUPPORTED_DOMAIN` -> `NEEDS_EVIDENCE_REVIEW` (or `ALLOW_AS_LABELED_HYPOTHESIS` for optional explanatory hypotheses).
