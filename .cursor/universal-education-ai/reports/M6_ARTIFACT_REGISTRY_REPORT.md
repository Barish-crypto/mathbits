# M6 Universal Artifact Registry Report (Phase E)

**Source:** `C:/Project/video/server/src/m6/artifactRegistry.ts`  
**Storage Root:** `C:/Project/video/server/outputs/m6/artifacts/`  
**Tests:** `src/m6/m6.test.ts` ("Phase E — Artifact Registry")

## 1. Content-Addressed & Versioned Architecture

- Blobs are stored immutably by SHA256 digest under `outputs/m6/artifacts/blobs/<sha256>`.
- Metadata records are persisted in `outputs/m6/artifacts/registry.json` with:
  `artifactId`, `logicalKey`, `type`, `version`, `jobId`, `ownerId`, `producer`, `createdAt`, `sha256`, `sizeBytes`, `filePath`, `blobPath`, `dependencies`, `validationStatus`, `provenance`, `deduplicated`, `retentionClass`.
- Registering a new artifact under an existing `(jobId, logicalKey)` **never overwrites** prior records; it increments `version` (`v1 → v2 → ...`) and links `parentVersionId`.
- Identical content across jobs reuses the existing immutable SHA256 blob (`deduplicated: true`) without duplicating bytes.

## 2. Integrity, Provenance & Retention

- `verifyArtifact(artifactId)` and `verifyJobArtifacts(jobId)` recompute SHA256 from disk and flag missing or tampered blobs (`CORRUPTED`).
- `pruneEphemeral(maxAgeMs)` supports retention cleanup for `ephemeral` artifacts while protecting `standard` and `permanent` assets (such as `final_mp4`).

## 3. Verification Evidence

- Unit test verified: SHA256 deduplication across jobs (`deduplicated: true`), non-overwriting version increment (`v1` preserved when `v2` registered), and tamper detection when blob bytes are modified on disk.
- Live Phase N registered **18 content-addressed artifacts** across 3 jobs (6 per job: `research_package`, `explanation_plan`, `director_storyboard`, `final_mp4`, `traceability_graph`, `independent_qa_report`) with `artifactsIntegrityOk: true` for all 3 jobs.
