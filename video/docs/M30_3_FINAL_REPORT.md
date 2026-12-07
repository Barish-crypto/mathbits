# M30.3 Final Report — Knowledge Graph & Concept Relationship Engine

Date: 2026-12-08 · Local only · Spend: $0 · M30.4 not started

## Audit findings

See `M30_3_AUDIT.md`. M30.1/M30.2 contracts verified in code. No prior graph engine existed.

## Architecture decisions

- **SQLite adjacency tables** (`kg_nodes`, `kg_aliases`, `kg_edges`, `kg_edge_evidence`) — not a separate graph DB.
- Relationship **registry** validates types; acyclic checks only for hierarchy/prerequisite/causal-typed relations.
- **VERIFIED** requires `allowVerifiedWrite` + evidence; proposals stay `PROPOSED`/`UNVERIFIED`.
- Seed Gradient Descent subgraph uses **STRONGLY_SUPPORTED / PARTIALLY_SUPPORTED / UNVERIFIED** honestly — **verified count stays 0** on seed.

## Files changed (primary)

- `server/src/knowledgeGraph/**`
- `server/src/db/schema.sql` (+ kg tables)
- `server/src/api/routes.ts` (`/api/graph/*`)
- `dashboard/src/app/graph/**`, `dashboard/src/app/api/graph/**`, nav
- Docs: `M30_3_AUDIT.md`, `M30_3_ARCHITECTURE.md`, `M30_3_IMPLEMENTATION_PLAN.md`, this report

## APIs

| Endpoint | Role |
|----------|------|
| GET `/api/graph/status` | Stats + seed ensure |
| GET `/api/graph/resolve?q=` | Concept resolution |
| GET `/api/graph/nodes`, `/api/graph/nodes/:id` | List / detail + neighbors + teacher |
| GET `/api/graph/subgraph`, `/api/graph/path` | Bounded expand / shortest path |
| GET `/api/graph/validate` | Consistency issues |
| POST `/api/graph/propose`, `/api/graph/review` | Propose / approve-reject (no auto-VERIFIED) |

## UI

`/graph` Graph Explorer — resolve, open node, filter by evidence status, explain path, show teacher markdown + uncertainty.

## Evidence / M30.2

`attachResearchEvidenceToMatchingEdges` appends research claim/source refs without escalating verification.

## Security

- Input validation on propose
- Traversal depth/node caps
- No client VERIFIED write without privilege flag
- XSS: UI renders text as React text / pre, not `dangerouslySetInnerHTML`
- MCP not required

## Tests

`server/src/knowledgeGraph/knowledgeGraph.test.ts` — 12 tests (seed, registry, resolve, path, VERIFIED guard, propose/review, cycle, validate, duplicates, subgraph, teacher, research bridge).

Full suite re-run at commit time.

## Status legend

| Capability | Status |
|------------|--------|
| Node/edge persistence | Implemented + tested |
| Relationship registry | Implemented + tested |
| Neighbors / BFS / shortest path / explain | Implemented + tested |
| Propose ≠ VERIFIED | Implemented + tested |
| Graph Explorer real API | Implemented (manual UI; nav tested) |
| Research → evidence attach | Implemented + tested |
| Teacher graph contract | Implemented + tested |
| Full multi-tenant graph ACL | Partial (workspaceId field; relies on existing API auth) |
| Graph visualization canvas library | Not implemented — list/explorer fallback |
| Auto semantic merge | Designed only (duplicates flagged, no silent merge) |
| M30.4 AI Teacher product | Not implemented |

## Known limitations

- Seed is educational, not exhaustive science.
- Claim→edge matching is heuristic.
- No dedicated force-directed canvas (list UI by design for M30.3).
- Partial unique index prevents duplicate ACTIVE/PROPOSED edges; archived history limited.

## Next

**M30.4 — AI Teacher & Pedagogical Reasoning** only when explicitly requested.
