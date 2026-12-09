# M7.1 — Concept Decomposition Engine Report

**Date:** 2026-12-10  
**Implementation:** `C:/Project/video/server/src/m71/conceptAndPrereq.ts`

## 1. Typed Concept & Relationship Model
Each decomposed concept carries all Phase E fields:
- `concept_id`, `canonical_name`, `aliases`, `definition`, `domain`, `subdomain`
- `abstraction_level`, `complexity`, `prerequisite_concepts`, `related_concepts`, `parent_concepts`, `child_concepts`
- `misconceptions`, `examples`, `non_examples`, `notation`, `validation_requirements`, `evidence_references`
- `requires_formal_derivation`, `can_explain_independently`

All 12 relationship types are supported: `IS_A`, `PART_OF`, `DEPENDS_ON`, `CAUSES`, `PRODUCES`, `TRANSFORMS_INTO`, `CONTRASTS_WITH`, `GENERALIZES`, `SPECIALIZES`, `REPRESENTS`, `MEASURED_BY`, `GOVERNED_BY`.

## 2. Canonical Identity, Alias Resolution & Homonym Protection
- `decomposeTopicConcepts()` matches canonical concepts and explicit aliases (e.g., `"backprop"` resolves to `ai.backpropagation` with `ALIAS_MATCH` logged in `alias_resolution_log`).
- **Homonym protection:** Concepts with overlapping surface names are NEVER merged solely by string similarity. For `"Information Theory, Entropy, and Biological Systems"`, `info.shannon_entropy` (units: bits) and `phys.thermodynamic_entropy` (units: J/K) remain strictly separate nodes linked by `CONTRASTS_WITH`, with an explicit `KEPT_DISTINCT_HOMONYM` audit entry in `alias_resolution_log`.
- **Novel / Unknown Topic Fallback:** Topics outside seeded canonical knowledge emit an explicit structural concept skeleton flagged `UNRESEARCHED_REQUIRES_M72` rather than fabricating definitions or evidence.
- **Extensibility:** Additional concept seeds can be added at runtime via `registerCanonicalConceptSeed()`.

## 3. Zero Duplicate Knowledge Graph
Persisted topics and decomposed concepts are written directly into existing **M6.5 Traceability Graph** tables (`TOPIC`, `CONCEPT`, `REQUIRES`, `RELATED_TO`) via `UniversalKnowledgeTraceabilityEngine` — zero duplicate graph databases or claim models were created.
