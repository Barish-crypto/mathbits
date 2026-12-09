# M5 — Knowledge Gap Report (Phase C)

**Source:** `C:/Project/video/server/src/m5/knowledgeGapDetector.ts`

## 1. Gap Taxonomy & Decision Policy
`analyzeKnowledgeGaps(research)` inspects research claims, sources, contradictions, assumptions, and uncertainties to detect:
- Missing prerequisites / ungrounded domain
- Unsupported or unverified claims (`UNVERIFIED`)
- Contradictory evidence (`DISPUTED` / `CONTRADICTED`)
- Missing model assumptions / conceptual simplifications
- Incomplete causal mechanisms / mathematical steps

Each gap returns `gapId`, `category`, `description`, `severity` (`critical | high | medium | low`), `relatedConcept`, `evidence`, `suggestedAction`, and `blocksProduction`.

Supported autonomous decisions:
1. `continue_production`
2. `research_more`
3. `simplify_explanation`
4. `add_visual_explanation`
5. `mark_uncertainty`
6. `block_topic`

## 2. Live & Unit Test Evidence
- **Unsupported topic test (`"Speculative tachyon alchemy propulsion"`):** `blockingGapCount > 0` → decision `block_topic` → workflow stops at Stage 4 (`evidence_verification`) with `status = BLOCKED` and never fabricates video content.
- **Experiment A (Derivative):** `blockingGaps = 0` → `continue_production`.
- **Experiment B (Conservation of Energy):** `blockingGaps = 0` → `mark_uncertainty` (explicit frictionless closed-system assumption surfaced).
- **Experiment C (Photosynthesis):** `blockingGaps = 0` → `mark_uncertainty` (explicit schematic simplification disclaimer surfaced for intermediate enzyme chains).
