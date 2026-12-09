# M6.5 Knowledge Versioning & Historical Reconstruction Report

**Version:** M6.5  
**Date:** 2026-12-09  
**Source:** `video/server/src/m65/dbAdapter.ts` (`m65_knowledge_versions`, `m65_video_knowledge_snapshots`), `video/server/src/m65/traceabilityEngine.ts`

## 1. Immutable Version Audit Log (`m65_knowledge_versions`)

Verified historical knowledge records are **never silently rewritten**. Every revision to a claim, entity, evidence, relation, or source appends an immutable record to `m65_knowledge_versions`:
- `version_record_id`, `target_kind`, `target_id`
- `previous_version`, `new_version`
- `reason` (mandatory non-empty justification)
- `supporting_evidence_ids`
- `actor` (reviewer or system actor)
- `previous_snapshot_json`, `new_snapshot_json`
- `affected_artifact_ids`
- `recorded_at` (ISO-8601 UTC)

## 2. Historical Video Knowledge Reconstruction (`m65_video_knowledge_snapshots`)

`captureVideoKnowledgeSnapshot(jobId, videoArtifactId)` freezes the exact versions of all claims, entities, sources, evidence, and relations used to render a specific video artifact.

`reconstructVideoKnowledgeState(jobId, videoArtifactId?)` replays the frozen snapshot + immutable version history so that even after claims evolve to `v2`, `v3`, etc., the exact `v1` knowledge state used to produce an archived video is deterministically reconstructed.

## 3. Verification Results

- **Unit test (`m65.test.ts`):** Claim updated `v1 → v2`; `listVersionHistory` returns `[1, 2]`; `reconstructVideoKnowledgeState("m65-job-bio").claim_versions[claim.id] === 1`.
- **Live Experiments A, B, C:**
  - Exp A (`ksnap-1796827866531-988957`): reconstructed `v1` while live claim is `v2`.
  - Exp B (`ksnap-1796827907807-abca46`): reconstructed `v1` while live claim is `v2`.
  - Exp C (`ksnap-1796827938184-eb8275`): reconstructed `v1` while live claim is `v2`.
