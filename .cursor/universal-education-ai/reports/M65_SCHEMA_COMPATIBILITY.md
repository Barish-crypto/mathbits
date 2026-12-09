# M6.5 Phase A — Schema Compatibility Matrix

**Date:** 2026-12-09

| Subsystem | Existing Identifiers / Tables | M6.5 Compatibility Strategy |
|---|---|---|
| **M3 Knowledge Engine** | `ConceptKind`, `RelationshipType`, `SourceType`, `ClaimStatus` | M6.5 `types.ts` defines the exact 18 required `M65EntityType`s and 15 `M65RelationType`s plus clean mappers to M3 source classifications (`PRIMARY_SOURCE`, `REVIEW`, `TEXTBOOK`, `EDUCATIONAL_RESOURCE`, `SECONDARY_REPORTING`, `UNVERIFIED_MATERIAL`). |
| **SQLite `kg_*` (M30.3)** | `kg_nodes`, `kg_edges`, `kg_edge_evidence` | Kept 100% untouched. M6.5 adds strictly additive tables (`m65_entities`, `m65_relations`, `m65_sources`, `m65_evidence`, `m65_claims`, `m65_trace_mappings`, `m65_script_segments`, `m65_scene_traces`, `m65_visual_validations`, `m65_timeline_intervals`, `m65_knowledge_versions`, `m65_video_knowledge_snapshots`) under migration `2026-12-09-m65-universal-knowledge-traceability`. |
| **M6.4 Artifact Registry** | `m64_artifacts`, `m64_artifact_dependencies` | M6.5 links `artifact_id` directly in `m65_trace_mappings` and calls `UniversalArtifactRegistry.analyzeStaleDownstream()` during claim-change impact analysis without modifying `m64_*` schema. |
| **M4.2 Domain Plugins** | `DomainModel`, `DomainTimeline`, `DomainValidationResult` | Consumed directly via `getDomainPlugin()` to populate `M65VisualValidationRecord` (`model_id`, `input_parameters`, `assumptions`, `units`, `validation_rules`, `known_limitations`). |
