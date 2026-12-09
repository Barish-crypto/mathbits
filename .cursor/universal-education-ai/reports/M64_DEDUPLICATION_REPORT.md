# M6.4 Content-Based Deduplication Report (Phase H)

**Source:** `C:/Project/video/server/src/m64/registry.ts`, `dbAdapter.ts` (`m64_artifact_blobs`)  
**Tests:** `src/m64/m64.test.ts` + Live Experiment E

## Rules & Guarantees Verified

- Content-hash (`SHA256`) based deduplication only — never deduplicates by filename.
- Identical bytes uploaded by different owners (`tenant-alice`, `tenant-bob`) share a single immutable blob in `m64_artifact_blobs` while preserving completely independent `m64_artifacts` metadata, `owner_id`, `job_id`, and access controls.
- Reference counting (`ref_count`) prevents deleting any physical blob while any active artifact still depends on it.

## Live Experiment E Evidence

- Shared SHA256: `d9259a401244ea593326044e94b057754474429564dbb84963fd9ca59b81b20d`.
- Both owners registered (`bobDeduplicated: true`, `ownersIsolated: true`, `refCountWithBoth: 2`).
- After deleting Alice's artifact: `blob_removed: false`, `remaining_blob_refs: 1`, `bobStillVerifiedAfterAliceDelete: true`.
- After deleting Bob's artifact: `blob_removed: true`, `remaining_blob_refs: 0` (unreferenced CAS blob safely cleaned).
