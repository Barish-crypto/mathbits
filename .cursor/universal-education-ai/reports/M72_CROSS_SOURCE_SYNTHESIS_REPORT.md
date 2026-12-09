# M7.2 Cross-Source Synthesis Report

- **Milestone:** M7.2 — Deep Research Intelligence Engine
- **Modules:** `C:/Project/video/server/src/m72/evidenceAndQuality.ts` (`deduplicateSourcesAndDetectLineage`), `C:/Project/video/server/src/m72/synthesisAndGaps.ts` (`synthesizeAcrossSources`)

## 1. Independent Corroboration & Lineage Protection

- Before cross-source synthesis, `deduplicateSourcesAndDetectLineage` normalizes DOIs, titles, and 260-char content fingerprints.
- Any source sharing a DOI, normalized title, or copied excerpt with an earlier source is flagged `duplicate_of_source_id` with an explicit `lineage_note` and **excluded** from `distinct_independent_sources`.
- Verified both synthetically (`m72.test.ts` Test 5: mirror DOI + blog repost both excluded) and live in **Experiment C (Biology)** where Crossref returned two records with identical title `"Efficiency of photosynthesis as a solar energy converter"` (`10.1016/0013-7480(73)90074-0` and `10.1016/0013-7480(73)90071-5`), automatically reducing 12 raw sources to 11 independent sources.

## 2. Per-Question Synthesis Outputs

Every `ResearchQuestion` receives an `M72QuestionSynthesis` containing:
- `answer_status`: `ANSWERED` | `PARTIALLY_ANSWERED` | `UNANSWERED` | `CONTESTED`
- `distinct_independent_sources` vs `duplicated_or_derived_sources_excluded`
- `agreement_points[]`, `disagreement_points[]`, `uncertainties[]`, `evidence_gaps[]`
- `synthesis_origin`: `RETRIEVED_EVIDENCE_SYNTHESIS` | `INSUFFICIENT_RETRIEVED_EVIDENCE`
- Explicit uncertainty preservation whenever retrieved material is abstract-only rather than full-text.
