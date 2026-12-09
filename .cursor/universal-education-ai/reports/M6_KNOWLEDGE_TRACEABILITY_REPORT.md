# M6 Knowledge & Video Traceability Report (Phase F)

**Source:** `C:/Project/video/server/src/m6/traceabilityEngine.ts`  
**Tests:** `src/m6/m6.test.ts` ("Phase F, G & M4.4 Extensions")

## 1. End-to-End 10-Stage Lineage

`buildKnowledgeTraceabilityGraph(jobId, m5Run)` constructs and persists a complete 10-link provenance chain for every job:

`SOURCE → EVIDENCE → SCIENTIFIC_CLAIM → KNOWLEDGE_CONCEPT → EXPLANATION → SCRIPT → STORYBOARD → SCENE → VISUALIZATION → FINAL_VIDEO`

For each scene (`M6SceneTraceRecord`), the engine records:
- `sceneId`, `segmentIndex`, `title`
- `concepts` (grounded domain concepts)
- `claimIds` (linked verified scientific claims)
- `sourceIds` (strictly filtered to `consulted === true` sources)
- `explanationMethod` (e.g., `first_principles`)
- `visualRepresentation` (e.g., `3d_spatial_simulation` + scene visual focus)
- `validationStatus` (`VERIFIED` | `PARTIALLY_VERIFIED` | `UNSUPPORTED_CLAIM_FLAGGED`)
- `unsupportedReasons`

## 2. Unsupported Claim Flagging

Any scene lacking a verified scientific claim OR lacking at least one consulted evidence source is explicitly marked `UNSUPPORTED_CLAIM_FLAGGED`, increments `flaggedSceneCount`, and sets `allScenesGrounded = false`.

## 3. Verification Evidence

- Unit test verified: grounded runs yield `chainStages.length === 10` and `allScenesGrounded === true`; stripping sources/claims flips `allScenesGrounded === false` with `flaggedSceneCount > 0`.
- Phase N Live Multi-Job results:
  - Job A (`fourier_series`): `trace-1796824666425-8730` — **4/4 scenes grounded**, `0` flagged.
  - Job B (`electromagnetic_induction`): `trace-1796824718646-e40f` — **4/4 scenes grounded**, `0` flagged.
  - Job C (`neural_learning`): `trace-1796824745841-573e` — **4/4 scenes grounded**, `0` flagged.
