# M6.9 — API Backward Compatibility & Migration Report (Phase M)

## Compatibility Guarantee
- **0 Breaking Changes**: Every existing route from M1 through M6.8 (`/api/create/*`, `/api/m6/*`, `/api/m6/workflows/*`, `/api/m6/registry/*`, `/api/m6/traceability/*`, `/api/m6/multijob/*`, `/api/m6/templates/v2/*`, `/api/m6/observability/*`, `/api/m43/*`, `/api/m45/*`, `/api/m5/*`, `/api/jobs/*`, `/api/stats`, `/health`) continues to return its exact pre-M6.9 JSON contract without envelope wrapping.
- **Why Legacy Envelopes Were Preserved**: Existing dashboard panels (`/create`, `/m6`, `/m43`, `/m45`, `/m5`, `/jobs`, `/settings`) and 126 backend + 157 dashboard tests depend on existing response shapes. Introducing the standardized `{ success, data, meta }` / `{ success: false, error, meta }` envelope cleanly under `/api/v1/*` enables zero-downtime adoption without breaking any existing client.

## Migration Map (Also Published Dynamically by `GET /api/v1`)
| Legacy Prefix | Unified `/api/v1` Replacement | Compatibility Status |
|---|---|---|
| `/api/create/*` | `/api/v1/create/*`, `/api/v1/jobs/*` | `SUPPORTED_COMPATIBLE` |
| `/api/m6/workflows/*` | `/api/v1/workflows/*` | `SUPPORTED_COMPATIBLE` |
| `/api/m6/registry/*` | `/api/v1/artifacts/*` | `SUPPORTED_COMPATIBLE` |
| `/api/m6/traceability/*` | `/api/v1/knowledge/*` | `SUPPORTED_COMPATIBLE` |
| `/api/m6/multijob/*` | `/api/v1/batches/*` | `SUPPORTED_COMPATIBLE` |
| `/api/m6/templates/v2/*` | `/api/v1/templates/*` | `SUPPORTED_COMPATIBLE` |
| `/api/m6/observability/*` | `/api/v1/observability/*` | `SUPPORTED_COMPATIBLE` |

## Proof
- All 126 pre-existing backend M4.2–M6.8 regression tests pass without modification.
- All 157 pre-existing dashboard tests pass without modification (+1 new M6.9 smoke test = 158/158).
- Explicit compatibility test in `server/src/m69/m69.test.ts` asserts legacy `/api/create/capabilities` and `/api/m6/observability/health` remain functional alongside `/api/v1/*`.
