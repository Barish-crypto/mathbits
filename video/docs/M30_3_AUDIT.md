# M30.3 Audit Baseline

Date: 2026-12-08 · Tip: `9483b5a` (pre-M30.3)

## Verified working

| Module | Evidence |
|--------|----------|
| M30.1 knowledge taxonomy + KO + bubble-sort engine | `server/src/knowledge/`, tests pass |
| M30.1 `/knowledge` + APIs | `routes.ts` knowledge block |
| M30.2 research planner/adapters/claims/verify | `server/src/research/`, offline tests pass |
| M30.2 `/research` UI | dashboard research page |
| SQLite + `schema_migrations` | `server/src/db/index.ts` |
| AuthN/AuthZ middleware | existing security stack |
| 9 pipeline agents + free-produce | catalog reduced (no CharacterDesigner / VoiceEditor / Publisher on spine) |

## Gaps for M30.3

| Gap | Plan |
|-----|------|
| No knowledge graph tables/API/UI | Implement SQLite adjacency + `/api/graph/*` + `/graph` explorer |
| KO relations are in-memory fields only | Bridge seed nodes from KO ids; do not duplicate citation system |
| M30.2 claims not linked as graph edges | `researchBridge` attaches claim/source ids as evidence refs |
| No concept resolution / path explain | Implement in `query.ts` / `resolve.ts` |
| Scientific sim / M30.4 teacher full product | Out of scope — teacher **contract** only |

## Compatibility

- Do not invent VERIFIED edges.
- Reuse M30.2 `ClaimVerificationStatus`.
- Preserve free-produce / direction / research modules.
- MCP remains optional; graph core offline.
