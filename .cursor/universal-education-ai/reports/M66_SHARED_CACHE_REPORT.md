# M6.6 Shared Knowledge & Safe Cache Reuse Report

**Version:** M6.6  
**Date:** 2026-12-09  
**Source:** `video/server/src/m66/multiJobEngine.ts` (`lookupSafeSharedCache`, `invalidateDerivedOutputsOnClaimChange`)

## 1. 7-Condition Safe Shared Cache Reuse Gate (`lookupSafeSharedCache`)

Reuse is granted **only** when all 7 checks pass simultaneously:
1. `compatible_version`: artifact version matches `expected_version`.
2. `valid_content_hash`: live M6.4 `verifyArtifact()` confirms SHA-256 integrity (`VERIFIED`).
3. `compatible_producer_version`: `art.producer_version` matches `expected_producer_version`.
4. `compatible_configuration`: artifact `config_hash` matches `expected_config_hash`.
5. `valid_authorization`: same owner OR (`!private_artifacts` AND same tenant) — **never leaks private job data**.
6. `no_stale_knowledge`: `lifecycle_status` is not `INVALID`/`DELETED` and `validation_status !== 'INVALID'`.
7. `scientific_validation_satisfied`: every referenced M6.5 claim exists and is neither `CONTRADICTED` nor `UNVERIFIED`.

## 2. Cross-Job Knowledge Invalidation (`invalidateDerivedOutputsOnClaimChange`)

When a scientific claim is revised in M6.5 (`updateClaimVersion`), M6.6 traverses all affected M6.4 artifacts across every job (`impact.stale_artifact_ids`), marks their `validation_status = 'INVALID'` so subsequent shared cache lookups automatically reject them, returns all `affected_job_ids`, and **never rewrites or deletes existing videos** (`auto_rewritten_videos: false`). Verified end-to-end in `video/server/src/m66/m66.test.ts`.
