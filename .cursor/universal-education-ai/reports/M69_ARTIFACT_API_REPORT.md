# M6.9 — Unified Artifact API Report (Phase F)

## Implemented `/api/v1/artifacts*` Routes
All routes delegate directly to `getSharedM64Registry({ db })` (zero duplicate registry):
- `GET /api/v1/artifacts` — Paginated, owner-scoped search & filter (`jobId`, `type`, `lifecycle_status`, `integrity_status`, `q`, `limit <= 100`, `offset`).
- `GET /api/v1/artifacts/:id` — Sanitized metadata (absolute server paths stripped), media metadata, versions, dependencies, dependents, stale impact, audit events, and 4-axis verification matrix.
- `GET /api/v1/artifacts/:id/versions` — Immutable version history.
- `POST /api/v1/artifacts/:id/verify` — Re-verifies physical SHA256 bytes on disk, publishes `ARTIFACT_VERIFIED`, returns `422 ARTIFACT_INTEGRITY_FAILURE` on mismatch, and NEVER auto-marks scientific validation or human approval.
- `GET /api/v1/artifacts/:id/lineage` — Direct dependencies, edges, dependents, stale downstream impact, and DAG validation.
- `GET /api/v1/artifacts/:id/download` — Owner-authorized streamed file download (`fs.createReadStream` with safe `Content-Disposition`).

## Strict 4-Axis Separation Verified
Every artifact response attaches `verification`:
- `registered: true`
- `integrity_verified: boolean`
- `scientifically_validated: "VERIFIED" | "PARTIAL" | "BLOCKED" | "NOT_VERIFIED"`
- `human_approved: "APPROVED" | "REJECTED" | "NOT_REVIEWED"`
Verified by automated tests (`server/src/m69/m69.test.ts`) and 39 live registered artifacts (13 per experiment) across Experiments A, B, and C.
