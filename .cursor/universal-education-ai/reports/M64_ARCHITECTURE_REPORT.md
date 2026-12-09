# M6.4 Architecture Report — Universal Artifact Registry

**Version:** M6.4  
**Date:** 2026-12-09  
**Source Package:** `C:/Project/video/server/src/m64/`

## 1. Non-Duplication & Integration Architecture

- **M6.1 Job Control Plane (`src/m6/jobControlPlane.ts`, `securityGuard.ts`)**: Reused directly for job ownership (`owner_id`), safe ID checks (`assertSafeId`), path containment (`assertPathWithinRoot`), and authorization (`authorizeM6JobAccess`). Zero duplicated job models.
- **M6.2 Universal Workflow Engine (`src/m62/`)**: Linked cleanly via `workflow_execution_id` and `workflow_node_id`; legacy `M6ArtifactRegistry` preserved intact for backward compatibility.
- **M6.0/M6.3 Resource Scheduler (`src/m6/resourceScheduler.ts`)**: Integrated honestly via `M6ResourceScheduler.getSnapshot()` (`scheduler_free_ram_mb` telemetry inside `getCacheStats()`); no fabricated M6.3 APIs.

## 2. Module Layout (`C:/Project/video/server/src/m64/`)

| File | Phase(s) | Responsibility |
|---|---|---|
| `types.ts` | Phase B | 19 `UniversalArtifactType`s, strict multi-axis status enums, typed media & extensible metadata contracts |
| `integrityAndMedia.ts` | Phases D, J | Streaming SHA256, magic-byte MIME detection, real `execFileSync` FFprobe probing, PNG/JPEG/GIF/BMP header parsing, SRT/VTT cue parsing |
| `storageAdapters.ts` | Phases G, L | `LocalFilesystemStorageAdapter` (atomic `.tmp`+`renameSync`, disk-space guard) & `ExistingProjectStorageAdapter` (read-only/protected project references) |
| `dbAdapter.ts` | Phases C, E, F, H, I, K | Additive SQLite schema (`m64_*` tables) + `SAVEPOINT`-safe nested `runInTransaction` |
| `dependencyGraph.ts` | Phase F | 3-color DFS cycle detection, missing-dependency check, BFS stale-downstream impact analysis |
| `registry.ts` | Phases C–L | `UniversalArtifactRegistry` core engine (CRUD, immutable versions, rollback, dedup refcount, 8-state lifecycle, 5-condition cache, RBAC download) |
| `index.ts` | Barrel | Public exports + `getSharedM64Registry()` singleton |
| `m64.test.ts` | Phase O | 7 comprehensive test cases covering all 26 required areas |
