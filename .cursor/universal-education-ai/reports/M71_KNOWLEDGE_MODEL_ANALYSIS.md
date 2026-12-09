# M7.1 — Knowledge Model Analysis (Phase A)

## 1. Existing Models Compared (Zero-Duplication Strategy)
- **M3 (`src/knowledge/types.ts`)**: Defines conceptual ontology (`Domain`, `Discipline`, `Concept`, `Process`, `Law`, `Theory`, `Model`, `Algorithm`, `ScientificClaim`) and semantic edges (`IS_A`, `PART_OF`, `DEPENDS_ON`, `CAUSES`, `GENERALIZES`, `SPECIALIZES`, `MEASURED_BY`, `EXPLAINS`).
- **M6.5 (`server/src/m65/types.ts`)**: Implements persistent SQLite tables (`m65_entities`, `m65_relations`, `m65_sources`, `m65_evidence`, `m65_claims`) supporting `TOPIC`, `DOMAIN`, `CONCEPT`, `SUBCONCEPT`, `MISCONCEPTION`, `MODEL`, `ASSUMPTION`, `LIMITATION` and `CONTAINS`, `DEPENDS_ON`, `REQUIRES`, `CAUSES`, `PART_OF`, `RELATED_TO`, `CONTRADICTS`, `EXPLAINS`.

## 2. How M7.1 Extends Without Duplicating
1. **No duplicate knowledge graph database**: M7.1 persists interpreted topics, decomposed concepts, prerequisite edges, and misconceptions into **existing M6.5 SQLite tables** via `getSharedM65Engine({ db })` (`upsertEntity`, `upsertRelation`), mapping M7.1 relationship labels onto M6.5 canonical relation types while preserving full M7.1 relationship metadata in `metadata_json`.
2. **No duplicate claim verification system**: M7.1 marks all pre-research scientific expectations as `UNRESEARCHED` or `REQUIRES_M72_RESEARCH` — NEVER marking unverified statements as `VERIFIED` or bypassing M6.5/M4.2 scientific checks.
3. **Artifact persistence via M6.4**: Complete `TopicUnderstandingPlan` documents are registered as immutable M6.4 `EXPLANATION_PLAN` artifacts with SHA256 provenance linked to the requesting user (`owner_id`).
