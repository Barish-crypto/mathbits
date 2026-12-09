# M6.9 — Unified Knowledge API Report (Phase F)

## Implemented `/api/v1/knowledge*` Routes
All routes delegate directly to `getSharedM65Engine({ db })` (zero duplicate knowledge engine):
- `GET /api/v1/knowledge/overview` — Entities, relations, sources, evidence, claims, trace mappings, and detected contradictions (supports `?q=` and `?domain=` filters).
- `GET /api/v1/knowledge/sources` — Paginated source registry.
- `GET /api/v1/knowledge/evidence` — Paginated scientific evidence items.
- `GET /api/v1/knowledge/claims` — Paginated scientific claims with `?domain=`, `?status=`, and `?q=` filters.
- `GET /api/v1/knowledge/contradictions` — Real-time contradiction detection across stored claims/evidence/relations.
- `GET /api/v1/knowledge/jobs/:id` — Owner-authorized (`engine.authorizeJobRead`) job traceability report + historical video knowledge snapshot (script-to-claim, scene-to-claim, video timecode provenance).

## Verification
- Verified in `server/src/m69/m69.test.ts` (pagination, schema, contradiction count, ownership) and in all 3 live E2E runs (`traceabilityGrounded: true`, `2/2 claims traced SOURCE→TIMELINE` for Mathematics, Physics, and Biology).
