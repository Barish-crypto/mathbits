# M6.4 Phase A — Storage & Prerequisite Audit Report

**Version:** M6.4  
**Date:** 2026-12-09  
**Audited Roots:** `C:/Project/video/server/`, `C:/Project/video/dashboard/`, `C:/Project/.cursor/universal-education-ai/`

## 1. Prerequisite Milestone Audit (M6.1 – M6.3)

| Milestone | Audited Source | Actual Capability State | Integration Verdict for M6.4 |
|---|---|---|---|
| **M6.1 Job Control Plane** | `video/server/src/m6/jobControlPlane.ts`, `securityGuard.ts` | **`IMPLEMENTED`** | Reuse `M6JobControlPlane` for job lookup, ownership (`ownerId`), and `authorizeM6JobAccess` — do NOT duplicate job models. |
| **M6.2 Universal Workflow Engine** | `video/server/src/m62/` (`workflowEngine.ts`, `executionStore.ts`, `handlers.ts`) | **`IMPLEMENTED`** | Reuse `workflow_execution_id` and `workflow_node_id` linkage and keep backward compatibility with `M6ArtifactRegistry`. |
| **M6.3 Intelligent Resource Scheduler** | `video/server/src/m6/resourceScheduler.ts` (M6.0 foundation; no separate `src/m63/` package yet) | **`PARTIAL`** | Integrate cleanly with real `M6ResourceScheduler.getSnapshot()` / `measureHostResources()` for storage/cache pressure awareness; implement M6.4 `CacheReuseManager` as a verified standalone component with an explicit `M6ResourceScheduler` hook rather than fabricating non-existent M6.3 APIs. |

## 2. Existing Storage & Artifact Infrastructure Audited

1. **`video/server/src/m6/artifactRegistry.ts` (`M6ArtifactRegistry`)**:
   - Persists flat JSON array in `outputs/m6/artifacts/registry.json` and raw blobs in `outputs/m6/artifacts/blobs/<sha256>.blob`.
   - Gaps vs M6.4 requirements: no SQLite transactional persistence, no magic-byte MIME detection, no FFprobe media metadata extraction, no distinct 5-axis verification state (`REGISTERED` / `PHYSICALLY_PRESENT` / `INTEGRITY_VERIFIED` / `SEMANTICALLY_VALIDATED` / `HUMAN_APPROVED`), no explicit version rollback/comparison, no DAG cycle & stale-downstream impact analysis, no reference-counted shared blob store with owner isolation, no 8-state lifecycle machine, no authorized streaming download route, and no cache key validation engine.
2. **`video/server/src/db/schema.sql` & `src/db/index.ts`**:
   - Uses Node built-in `node:sqlite` (`DatabaseSync`, WAL mode, `PRAGMA foreign_keys = ON`).
   - Legacy `media_assets` & `asset_provenance` tables exist for older `video_jobs` only — kept untouched for 100% backward compatibility.
   - M6.4 will add additive SQLite tables (`m64_artifacts`, `m64_artifact_versions`, `m64_artifact_dependencies`, `m64_artifact_blobs`, `m64_artifact_cache`, `m64_artifact_audit`) lazily via an idempotent migrator (`src/m64/dbAdapter.ts`) so existing DBs upgrade seamlessly without breaking any existing tests.
3. **Existing Security & Media Utilities Reused**:
   - `src/m6/securityGuard.ts`: `assertSafeId`, `assertPathWithinRoot`, `authorizeM6JobAccess`, `redactSecrets`.
   - `src/utils/platform.ts`: `getFFprobeCommand()` for real FFprobe binary execution.

## 3. Architectural Decision

Build `video/server/src/m64/` (`UniversalArtifactRegistry`) as an additive, SQLite + atomic local-filesystem content-addressed registry that:
- Preserves existing `M6ArtifactRegistry` and all existing files under `outputs/` untouched.
- Never duplicates `M6JobControlPlane` or `UniversalWorkflowEngine`.
- Enforces strict separation between registration, physical existence, cryptographic integrity, semantic/scientific validation, and human approval.
