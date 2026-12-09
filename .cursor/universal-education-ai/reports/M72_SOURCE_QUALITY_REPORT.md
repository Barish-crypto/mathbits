# M7.2 Source Quality Evaluation Report

- **Milestone:** M7.2 — Deep Research Intelligence Engine
- **Module:** `C:/Project/video/server/src/m72/evidenceAndQuality.ts` (`evaluateSourceQuality`)

## 1. 12-Dimension Explainable Evaluation Framework (No Opaque Single Score)

Every source receives a structured `M72SourceQualityEvaluation` across 12 explicit dimensions:
1. `source_origin`
2. `author_qualifications`
3. `publisher_or_institution`
4. `peer_review_status`
5. `publication_date`
6. `methodology_transparency`
7. `data_availability`
8. `reproducibility`
9. `conflicts_of_interest`
10. `retractions_or_corrections`
11. `independent_corroboration`
12. `applicability`

Each dimension records `status` (`STRONG` / `MODERATE` / `WEAK` / `UNKNOWN`), explicit `evidence_note`, `unknown_dimensions[]`, `limitations[]`, and transparent categorical `overall_assessment`:
`HIGH_CONFIDENCE_SOURCE` · `USEFUL_WITH_LIMITATIONS` · `WEAK_SOURCE` · `UNVERIFIED_SOURCE` · `UNSUITABLE_SOURCE`.

## 2. Scientific Honesty Rules Enforced

- **Abstract-only guard:** Even a peer-reviewed primary journal paper with complete metadata is capped at `USEFUL_WITH_LIMITATIONS` when only `ABSTRACT_ONLY` was inspected — `HIGH_CONFIDENCE_SOURCE` requires `fullTextInspected === true` (`m72.test.ts` Test 6 explicitly asserts this invariant!).
- **Preprint guard:** arXiv preprints explicitly record `peer_reviewed: false`, `is_preprint: true`, and `USEFUL_WITH_LIMITATIONS` with explicit preprint warning.
- **Tertiary guard:** Wikipedia summaries are classified `TERTIARY_SOURCE` (`USEFUL_WITH_LIMITATIONS`), never treated as primary scientific proof.
- **Unsuitable guard:** Retracted, `ACCESS_DENIED`, `FAILED`, or `GARBLED` extractions receive `UNSUITABLE_SOURCE`.
- **Foundational classics:** Older foundational literature (e.g., 1962/1965 photosynthesis and 1967 Mulliken molecular orbital papers retrieved live in Experiments C & D) are explicitly noted as foundational rather than penalized purely for age.
