# M6.7 — Template Registry Report

**Date:** 2026-12-09
**Source:** `C:/Project/video/server/src/m67/dbAdapter.ts`, `C:/Project/video/server/src/m67/templateEngine.ts`

## 1. Persistent SQLite Schema (`migration: 2026-12-09-m67-universal-production-templates`)

| Table | Purpose |
|-------|---------|
| `m67_templates` | Stable template identity (`template_id`), `latest_version`, `active_version`, `category`, `capability_status`, `state` |
| `m67_template_versions` | Immutable `(template_id, version)` JSON snapshots, `content_hash` (SHA-256), `m64_artifact_id`, `change_reason`, `created_by`, `created_at` |
| `m67_template_executions` | Job-to-template lineage pinning exact `template_id` + `template_version` + `workflow_execution_id` + `artifact_ids` + QC + measured resources |
| `m67_template_recommendations` | Persisted bounded improvement proposals (`auto_applied = 0`) |

## 2. Registry Operations Implemented & Tested

- **Register template (`registerTemplate`)**: Validates via 6-layer engine before inserting; blocks invalid activation.
- **Validate template (`validateProductionTemplate`)**: Runs all 6 validation gates deterministically.
- **List & search templates (`listTemplates`)**: Filters by category, capability status, state, domain, and free-text query.
- **Get template (`getTemplate(templateId, version?)`)**: Retrieves exact pinned historical version or active version.
- **Create new version (`createNewVersion`)**: Enforces strictly ascending semver; freezes prior version; records diff reason and actor.
- **Version immutability (`attemptMutateActiveVersion`)**: Throws `M67_IMMUTABLE_ACTIVE_VERSION` on any in-place mutation attempt.
- **Deprecate & disable (`deprecateTemplate`, `disableTemplate`)**: Safe state transitions without deleting historical versions.
- **Compare versions (`compareVersions`)**: Computes added/removed components, changed fields, and compatibility delta.
- **Rollback (`rollbackToVersion`)**: Creates a *new* semver version cloned from the target historical snapshot, preserving full audit history.
- **M6.4 Artifact Registry integration**: Every registered template version stores a verified artifact snapshot (`m64_artifact_id`) in `UniversalArtifactRegistry`.

## 3. Historical Reproducibility Verification

Verified in `src/m67/m67.test.ts`:
1. Executed job against `tpl-math-fourier-signal@1.0.0`.
2. Published `tpl-math-fourier-signal@1.1.0` and activated it.
3. Confirmed historical execution record still resolves `template_version === "1.0.0"` and `getTemplate("tpl-math-fourier-signal", "1.0.0")` returns the unmodified original snapshot.
