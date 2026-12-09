# M6.5 Phase A — Traceability Gap Report

**Date:** 2026-12-09

| Gap # | Missing Capability Prior to M6.5 | M6.5 Resolution Module |
|---|---|---|
| 1 | No persistent 18-entity / 15-relation typed Knowledge Graph linking `MISCONCEPTION`, `ANALOGY`, `LIMITATION`, `MATHEMATICAL_FORMULA`, `ASSUMPTION` | `src/m65/types.ts`, `src/m65/dbAdapter.ts`, `src/m65/traceabilityEngine.ts` (Phase B) |
| 2 | No strict source-type classification (`PRIMARY_SOURCE`..`UNVERIFIED_MATERIAL`) separating source existence from claim verification | `src/m65/traceabilityEngine.ts` (Phase C) |
| 3 | Previous `m6/traceabilityEngine.ts` mapped 1 claim per scene via modulo; no true many-to-many 12-stage `SOURCE → ... → FINAL_VIDEO_TIMECODE` mapping table | `m65_trace_mappings` + many-to-many API (Phase D) |
| 4 | No script segment classification (`FACT`, `DERIVATION`, `MODEL`, `ASSUMPTION`, `ANALOGY`, `HYPOTHESIS`, `NARRATIVE_TRANSITION`, `OPINION`) or ungrounded numeric/equation detector | `src/m65/analyzers.ts` (Phase E) |
| 5 | No storyboard/scene visual contradiction, misleading scale, or assumption-visibility checks | `src/m65/analyzers.ts` (Phase F) |
| 6 | No structured M4.2/M4.4 visual model validation metadata (`model_id`, `units`, `assumptions`, `state_generator_version`) | `src/m65/analyzers.ts` (Phase G) |
| 7 | No temporal traceability binding claims & subtitle cues to real FFprobe MP4 durations and validating out-of-range timecodes | `src/m65/analyzers.ts` (Phase H) |
| 8 | No contradiction detector (conflicting claims, incompatible definitions/equations/units, unsupported causality) or M6.4-integrated stale impact analysis | `src/m65/analyzers.ts` + `traceabilityEngine.ts` (Phase I) |
| 9 | No immutable knowledge entity versioning or historical video knowledge-state reconstruction | `m65_knowledge_versions` + `m65_video_knowledge_snapshots` (Phase J) |
| 10 | No non-averageable scientific review gate blocking on critical contradictions while keeping human-only judgments `NOT_VERIFIED` | `src/m65/scientificGate.ts` (Phase K) |
| 11 | No interactive M6.5 Knowledge Traceability API & Dashboard explorer | `src/api/routes.ts` + `M65KnowledgeTraceabilityPanel.tsx` (Phase L) |
