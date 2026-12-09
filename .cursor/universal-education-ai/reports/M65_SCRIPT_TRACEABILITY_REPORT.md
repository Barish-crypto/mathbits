# M6.5 Script Traceability Report

**Version:** M6.5  
**Date:** 2026-12-09  
**Source:** `video/server/src/m65/analyzers.ts` (`analyzeScriptSegments`), `video/server/src/m65/dbAdapter.ts` (`m65_script_segments`)

## 1. Script Segment Model

Every persisted script segment in `m65_script_segments` supports:
- `segment_id`, `job_id`, `spoken_text`
- `content_class`: `FACT` | `DERIVATION` | `MODEL` | `ASSUMPTION` | `ANALOGY` | `HYPOTHESIS` | `NARRATIVE_TRANSITION` | `OPINION`
- `start_sec`, `end_sec` (narration timing)
- `concept_ids`, `claim_ids`, `evidence_ids`
- `explanation_strategy`, `verification_status`
- `required_visual_support`, `uncertainty_markers`

## 2. Automated Detection Rules (`analyzeScriptSegments`)

1. **Factual/derivation/model statements without claim references** (`UNTRACED_FACTUAL_SEGMENT`) — error when material `FACT`, `DERIVATION`, or `MODEL` lacks `claim_ids` (while `NARRATIVE_TRANSITION` and `OPINION` are allowed without scientific citations).
2. **Missing/dangling claim references** (`MISSING_CLAIM_REF`) and **claims without evidence** (`CLAIM_WITHOUT_EVIDENCE`).
3. **Unsupported numerical assertions** (`UNSUPPORTED_NUMERICAL_STATEMENT`) — flags numeric figures/units/percentages in spoken text without linked evidence.
4. **Unsupported equations** (`UNSUPPORTED_EQUATION`) — flags `=` / formula expressions lacking linked claim & evidence.
5. **Contradictory script statements** (`CONTRADICTORY_SCRIPT_STATEMENTS`) — flags segments referencing claims marked contradictory to each other or `CONTRADICTED`.
6. **Missing limitations / model assumptions** (`MISSING_MODEL_LIMITATION`) — warns when `MODEL` / `HYPOTHESIS` omits uncertainty markers or limitation notes.
7. **Analogies presented as literal scientific facts** (`ANALOGY_PRESENTED_AS_FACT`) — flags `like a / acts like / metaphor / analogy` wording misclassified as `FACT`, and requires explicit analogy framing.

## 3. Verification

- Tested in `video/server/src/m65/m65.test.ts` (catches unsupported equation, analogy misclassified as `FACT`, and clean traced segments).
- Live verified across all 3 experiments (A: Fourier series, B: Electromagnetic induction, C: Photosynthesis): `0` script traceability issues.
