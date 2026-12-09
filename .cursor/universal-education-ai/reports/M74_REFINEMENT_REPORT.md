# M7.4 Adaptive Rewrite & Bounded Refinement Report

**Source:** `C:/Project/video/server/src/m74/qualityAndRefinement.ts` (`runBoundedExplanationRefinement`)

## Bounded Refinement Rules Enforced

- **Bounded Iterations:** Hard capped at `maxIterations <= 3` (default `2`).
- **Preserve Original Version:** Every accepted revision increments `version` (`v1 -> v2 -> ...`) and records a `M74RefinementRecord` containing `iteration`, `from_version`, `to_version`, `weak_segment_ids`, `root_cause`, `correction_strategy`, `changes_summary`, `before_score`, `after_score`, `revalidated_claim_ids`, `accepted`, and `rejection_reason`.
- **No Gate Lowering & No Content Stripping:**
  - Never removes difficult essential equations or assumptions.
  - Only repairs concrete structural defects: fast equation pacing (`+3s`), missing `L7_LIMITATIONS` segment, or missing transition links (`transition_to_next`).
  - Re-evaluates all 14 dimensions and rejects any revision that regresses the scientific hard gate or score.

Verified in `m74.test.ts` test #5 (`v1 -> v2`, version history preserved, scientific hard gate intact).
