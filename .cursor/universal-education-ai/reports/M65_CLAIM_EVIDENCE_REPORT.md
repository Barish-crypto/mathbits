# M6.5 Claim & Evidence Provenance Report

**Version:** M6.5  
**Date:** 2026-12-09  
**Source:** `video/server/src/m65/traceabilityEngine.ts`, `video/server/src/m65/dbAdapter.ts`

## 1. Claim Contract (`m65_claims`)

Each claim record stores:
- `id`, `version` (starts at `1`, incremented immutably on revision)
- `claim_text`, `canonical_concept`, `claim_type`, `domain`, `critical` (boolean)
- `source_references` (array of verified `m65_sources.id`)
- `evidence_references` (array of verified `m65_evidence.id`)
- `verification_status` (`VERIFIED`, `PARTIALLY_VERIFIED`, `DISPUTED`, `UNVERIFIED`, `CONTRADICTED`, `NOT_APPLICABLE`, `NOT_VERIFIED`)
- `verification_method`
- `limitations` (string[])
- `contradictory_claim_ids` (string[])
- `last_verified_at` (`null` when never verified)

## 2. Evidence Contract (`m65_evidence`)

Each evidence record stores:
- `id`, `version`, `source_id`, `source_location`
- `excerpt_or_finding`, `evidence_type` (`MATHEMATICAL_DERIVATION` | `EMPIRICAL_DATA` | `SIMULATION_OUTPUT` | `TEXTUAL_CITATION` | `COMPUTATIONAL_BENCHMARK` | `UNVERIFIED_EXCERPT`)
- `supporting_claim_ids`, `contradicting_claim_ids`
- `verification_status`, `collected_at`

## 3. Many-to-Many Claim-to-Video Chain (`m65_trace_mappings`)

Supports all 11 traceability stages (`M65_TRACE_STAGES`):

`SOURCE → EVIDENCE → SCIENTIFIC_CLAIM → KNOWLEDGE_CONCEPT → EXPLANATION → SCRIPT_SEGMENT → STORYBOARD_PANEL → SCENE → VISUAL_ELEMENT → ANIMATION_EVENT → FINAL_VIDEO_TIMECODE`

- Many-to-many: one claim maps to multiple scenes (`m65.test.ts` proves `c1 → scene-1, scene-2`), one scene maps to multiple claims (`scene-1 ← c1, c2`), one source supports multiple claims.
- Artifact integrity: if `artifact_id` is supplied, `addTraceMapping` verifies it exists in M6.4 `UniversalArtifactRegistry` (`m64_artifacts`) and rejects broken references with `M65_BROKEN_ARTIFACT_REF`.
