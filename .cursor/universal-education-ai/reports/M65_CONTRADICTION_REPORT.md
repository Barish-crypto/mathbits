# M6.5 Contradiction Detection Report

**Version:** M6.5  
**Date:** 2026-12-09  
**Source:** `video/server/src/m65/analyzers.ts` (`detectKnowledgeContradictions`)

## 1. Contradiction Categories Implemented

`detectKnowledgeContradictions` analyzes stored entities, relations, claims, evidence, and visual validations across 7 explicit categories:

1. **`CONFLICTING_CLAIMS`**: Claims linked via `contradictory_claim_ids`, explicit `CONTRADICTS` relations, or marked `CONTRADICTED` (`severity: critical` when either claim is `critical: true`).
2. **`INCOMPATIBLE_DEFINITIONS`**: Two `DEFINITION` entities sharing the same canonical concept/domain with incompatible or contradictory specifications.
3. **`CONFLICTING_EQUATIONS`**: Conflicting `MATHEMATICAL_FORMULA` or claim equation expressions for the same canonical quantity/symbol.
4. **`CONTRADICTORY_ASSUMPTIONS`**: Incompatible `ASSUMPTION` entities or scene/model assumption conflicts (e.g., lossless vs dissipative or vacuum vs drag asserted simultaneously without scoping).
5. **`INCONSISTENT_UNITS`**: Visual validations / models defining conflicting physical units for the same variable name within a job/domain.
6. **`OUTDATED_EVIDENCE`**: Claims verified against evidence marked `DISPUTED` / `CONTRADICTED` or older than newer contradicting evidence.
7. **`UNSUPPORTED_CAUSAL_RELATION`**: `CAUSES` graph relations lacking supporting evidence references.

## 2. Verification

- Verified in `video/server/src/m65/m65.test.ts` (injects conflicting photosynthesis claim → detects `CONFLICTING_CLAIMS` and blocks scientific gate).
- Live Experiments A, B, and C verified with `0` active contradictions on baseline validated claims.
