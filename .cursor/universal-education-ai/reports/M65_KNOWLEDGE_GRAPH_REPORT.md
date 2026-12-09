# M6.5 Knowledge Graph Report

**Version:** M6.5  
**Date:** 2026-12-09  
**Source:** `video/server/src/m65/types.ts`, `video/server/src/m65/dbAdapter.ts`, `video/server/src/m65/traceabilityEngine.ts`

## 1. Typed Entity Model (18 Entity Types)

All 18 required entity types are strictly enumerated in `M65_ENTITY_TYPES` (`video/server/src/m65/types.ts`):

`TOPIC`, `DOMAIN`, `CONCEPT`, `SUBCONCEPT`, `DEFINITION`, `SCIENTIFIC_CLAIM`, `MATHEMATICAL_FORMULA`, `MODEL`, `ASSUMPTION`, `MECHANISM`, `PROCESS`, `EXPERIMENT`, `OBSERVATION`, `SOURCE`, `EVIDENCE`, `MISCONCEPTION`, `ANALOGY`, `LIMITATION`.

Every persisted row in `m65_entities` enforces:
- `id` (Entity ID)
- `entity_type` (validated against `M65_ENTITY_TYPES`)
- `canonical_name` (non-empty)
- `description`
- `domain`
- `version` (monotonic positive integer)
- `provenance_json` (`created_by`, `origin`, optional `source_ids`, `evidence_ids`, `notes`)
- `verification_status` (one of 7 `M65VerificationStatus` verdicts)
- `created_at`, `updated_at` (ISO-8601 UTC timestamps)

## 2. Typed Relation Model (15 Relation Types)

All 15 required relation types are strictly enumerated in `M65_RELATION_TYPES` (`video/server/src/m65/types.ts`):

`CONTAINS`, `DEPENDS_ON`, `DERIVED_FROM`, `SUPPORTS`, `CONTRADICTS`, `EXPLAINS`, `IMPLEMENTS`, `APPROXIMATES`, `MODELS`, `REQUIRES`, `CAUSES`, `PART_OF`, `RELATED_TO`, `VISUALIZES`, `REFERENCES`.

Every persisted row in `m65_relations` enforces:
- Foreign-key existence of both `source_entity_id` and `target_entity_id` in `m65_entities` (rejects dangling edges).
- Rejection of unsupported `CAUSES`, `SUPPORTS`, `DERIVED_FROM`, and `CONTRADICTS` relations unless at least one valid `evidence_references` entry is supplied or verification status remains explicitly `UNVERIFIED`/`NOT_VERIFIED` with `evidence_strength <= 0.5`.
- Every relation carries `id`, `source_entity_id`, `target_entity_id`, `relation_type`, `evidence_references`, `evidence_strength`, `verification_status`, `provenance`, `version`, `created_at`, `updated_at`.

## 3. Graph Integrity & Search

- `UniversalKnowledgeTraceabilityEngine.upsertEntity`, `addRelation`, `listEntities`, `listRelations`, and `search()` operate exclusively on stored SQLite rows (`m65_entities`, `m65_relations`) — zero synthetic or fabricated presentation edges.
- Verified in `video/server/src/m65/m65.test.ts` (positive + negative tests including invalid entity types, unknown relation types, dangling target IDs, and unsupported causal links).
