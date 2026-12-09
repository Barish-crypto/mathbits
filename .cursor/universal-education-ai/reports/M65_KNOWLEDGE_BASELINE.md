# M6.5 Phase A — Knowledge & Regression Baseline Report

**Date:** 2026-12-09  
**Baseline Commit:** `d553fe9` (post-M6.4)

## 1. Pre-M6.5 Test Baseline

| Package | Command | Baseline Count | Status |
|---|---|---|---|
| `video/server` | `npx tsc --noEmit` | `0` errors | PASS |
| `video/server` | `npm test` | `1,375` tests (`1,374` pass, `0` fail, `1` skip) | PASS |
| `video/dashboard` | `npx tsc --noEmit` | `0` errors | PASS |
| `video/dashboard` | `npm test` | `147` tests (`147` pass, `0` fail) | PASS |
| `video/dashboard` | `npm run build` | `188` routes compiled | PASS |
| `universal-education-ai` | `npm run audit-fs` + `npm test` | `15/15` skills, `135/135` pass | PASS |

## 2. Existing Knowledge & Provenance Assets

- **M3 Package (`.cursor/universal-education-ai/src/knowledge/`)**: 17 `ConceptKind`s, 16 `RelationshipType`s, 11 `SourceType`s, 9 `EvidenceType`s, 8 `ClaimStatus`es, immutable revision log.
- **SQLite `kg_*` tables (`data/reel_factory.db`)**: `kg_nodes`, `kg_aliases`, `kg_edges`, `kg_edge_evidence`.
- **M5 Research Engine (`src/m5/researchEngine.ts`)**: Produces `M5ResearchPackage` with verified domain seeds, `consulted` source flags, epistemic labels, limitations, and misconceptions.
- **M6.4 Universal Artifact Registry (`src/m64/`)**: SQLite `m64_*` tables with SHA256 verification, immutable versions, and dependency DAG stale impact analysis.
