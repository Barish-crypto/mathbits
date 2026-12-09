# M7.2 Claim Extraction & Evidence Linking Report

- **Milestone:** M7.2 — Deep Research Intelligence Engine
- **Module:** `C:/Project/video/server/src/m72/evidenceAndQuality.ts` (`extractAndLinkClaims`, `validateCitationsAgainstSources`)
- **M6.5 Persistence:** Directly persisted into existing `m65_claims` via `UniversalKnowledgeTraceabilityEngine.registerClaim`.

## 1. Claim Taxonomy & Verification Rules

Supports all 10 `M72_CLAIM_CATEGORIES`: `ESTABLISHED_FACT`, `EMPIRICAL_CLAIM`, `MATHEMATICAL_CLAIM`, `CAUSAL_CLAIM`, `HISTORICAL_CLAIM`, `MODEL_ASSUMPTION`, `APPROXIMATION`, `INTERPRETATION`, `HYPOTHESIS`, `OPEN_QUESTION`.

- Every claim links explicitly to `related_question_id`, `source_ids[]`, `evidence_ids[]`, `relevant_concepts[]`, `domain`, `verification_status`, `independent_source_count`, `assumptions[]`, `limitations[]`, and `contradictory_claim_ids[]`.
- Interpretations, hypotheses, analogies, and single-source abstract claims are NEVER upgraded to `ESTABLISHED_FACT` or `VERIFIED`.
- Multi-source corroboration strictly excludes duplicate DOIs, duplicate titles, and copied-content fingerprints (`duplicate_of_source_id !== null`).

## 2. Live Claim & Citation Validation Results (Phase Q)

| Exp | Claims Extracted | `VERIFIED` | `PARTIALLY_VERIFIED` | Total Citations Checked | `citation_validation.valid` | M6.5 Claims Persisted |
|---|---|---|---|---|---|---|
| A (Math) | 22 | 6 | 16 | 37 | `true` (0 fabricated/invalid) | 14+ |
| B (Physics) | 18 | 3 | 15 | 28 | `true` (0 fabricated/invalid) | 15 |
| C (Biology) | 14 | 2 | 12 | 23 | `true` (0 fabricated/invalid) | 13 |
| D (Chemistry) | 15 | 0 | 15 | 19 | `true` (0 fabricated/invalid) | 15 |
| E (CS) | 20 | 5 | 15 | 62 | `true` (0 fabricated/invalid) | 15 |
| F (Interdisciplinary) | 19 | 4 | 15 | 32 | `true` (0 fabricated/invalid) | 15 |

## 3. Adversarial Citation Integrity Verification

`server/src/m72/m72.test.ts` Test 8 confirms `validateCitationsAgainstSources` rejects:
- Nonexistent `source_id` (`src-fabricated-999`)
- Nonexistent `evidence_id` (`ev-fabricated-999`)
- Malformed DOI (`not-a-valid-doi`)
- Citations pointing to unretrieved (`DISCOVERED` / `ACCESS_DENIED` / `UNAVAILABLE`) sources.
