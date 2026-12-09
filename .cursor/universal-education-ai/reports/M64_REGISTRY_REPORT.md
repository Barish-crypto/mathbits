# M6.4 Artifact Registry Report (Phase C)

**Source:** `C:/Project/video/server/src/m64/registry.ts`, `dbAdapter.ts`

## Implemented Operations

- `registerArtifact` (atomic SQLite + CAS or safe project reference)
- `getArtifact` (live disk presence check separated from DB registration)
- `listArtifacts` & `searchArtifacts` (indexed filtering by `job_id`, `owner_id`, `tenant_id`, `type`, `lifecycle_status`, `integrity_status`, `validation_status`, `approval_status`, `logical_key`, full-text search, pagination `limit`/`offset`, total count)
- `updateArtifactMetadata` (schema-validated + audited)
- `attachArtifactToJob` & `detachArtifactFromJob` (forbids detaching `final_deliverable` or referenced artifacts without policy override)
- `getArtifactVersions`, `compareArtifactVersions`, `rollbackArtifactVersion`
- `getArtifactDependencies`, `getArtifactDependents`, `validateDependencyGraph`, `analyzeStaleDownstream`
- `verifyArtifact`, `markArtifactInvalid`, `archiveArtifact`, `deleteArtifactSafely`
- `getAuditEvents` (immutable `m64_artifact_audit` ledger)

## Additive SQLite Schema (`m64_*`)

6 additive tables registered under migration `2026-12-09-m64-universal-artifact-registry`: `m64_artifact_blobs`, `m64_artifacts`, `m64_artifact_versions`, `m64_artifact_dependencies`, `m64_artifact_cache`, `m64_artifact_audit`. Existing tables in `reel_factory.db` are untouched.
