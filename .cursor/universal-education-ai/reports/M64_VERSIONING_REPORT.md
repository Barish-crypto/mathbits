# M6.4 Immutable Versioning Report (Phase E)

**Source:** `C:/Project/video/server/src/m64/registry.ts`, `dbAdapter.ts`  
**Tests:** `src/m64/m64.test.ts` + Live Experiment C

## Guarantees Enforced

- `UNIQUE(job_id, logical_key, version)` + `BEGIN IMMEDIATE` SQLite transaction prevents concurrent version collisions.
- Every new content registration increments `version` and records `parent_version`, `content_hash`, `size_bytes`, `producer`, `producer_version`, `config_hash`, `change_description`, `validation_status`, `integrity_status`, and `created_at` in immutable `m64_artifact_versions`.
- Prior versions are never overwritten; rollback (`rollbackArtifactVersion`) verifies the target version's live SHA256 and creates an explicit new version (`v3`) linked via `parent_artifact_ids`.

## Live Experiment C Evidence (`m64-exp-c / induction_plan`)

- `v1` (`uart-1796826939776-684d5201`): SHA256 `65aaf843c65a9e8bb2e33d8345c893e39e0ed7a17fa20cfe52d8c5b3507dd278` — remained `VERIFIED` & immutable after `v2`.
- `v2` (`uart-1796826939788-02e96426`): SHA256 `4a78d5fa9bc26c531aa4d65e949e86a65e308314e479cf3ae182f4bd39a123bd` (`size_delta_bytes: +20`, `content_changed: true`, `metadata_diff_keys: ["change_description"]`).
- Rollback created explicit `v3` (`uart-1796826939834-c9bfe25a`) matching `v1` SHA256 (`matchesV1Hash: true`).
