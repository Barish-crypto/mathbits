# M6.5 Provenance Report

**Version:** M6.5  
**Date:** 2026-12-09  
**Source:** `video/server/src/m65/traceabilityEngine.ts`, `video/server/src/m65/types.ts`

## 1. Source Registry Contract

Table: `m65_sources` (`video/server/src/m65/dbAdapter.ts`).

Fields preserved without fabricating missing metadata:
- `id` (Source ID)
- `title`
- `author_or_org` (`null` when unknown — never fabricated)
- `publication_date` (`null` when unknown — never fabricated)
- `url_or_local_ref` (URL or real local file path)
- `source_type` — strictly classified across the 6 canonical tiers:
  - `PRIMARY_SOURCE`
  - `REVIEW`
  - `TEXTBOOK`
  - `EDUCATIONAL_RESOURCE`
  - `SECONDARY_REPORTING`
  - `UNVERIFIED_MATERIAL`
- `accessed_at` (ISO-8601 timestamp)
- `relevant_location` (section/page/line reference)
- `reliability_assessment` (`HIGH` | `MEDIUM` | `LOW` | `UNASSESSED`)
- `content_hash` (real SHA-256 computed or null when unhashed — never invented)

## 2. Anti-Fabrication & Honesty Invariants

1. **Missing source rejection:** `registerEvidence` verifies `source_id` exists in `m65_sources` and throws `M65_MISSING_SOURCE` on unknown references.
2. **Source existence ≠ claim verification:** `registerClaim` rejects marking a claim `VERIFIED` if `evidence_references` is empty (`M65_UNSUPPORTED_VERIFIED_CLAIM`) or if every referenced source is `UNVERIFIED_MATERIAL` (`M65_UNVERIFIED_SOURCE_CANNOT_VERIFY_CLAIM`).
3. **Human review honesty:** Automated validators never fabricate human approval; `human_review_status` remains `"NOT_VERIFIED"` across all automated runs and live experiments.
4. **M3 Knowledge preservation:** Existing M3 JSON stores and sources under `C:/Project/.cursor/universal-education-ai/` remain untouched and readable.
