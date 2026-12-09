# M7.1 — Intelligence Service API Report

**Date:** 2026-12-10  
**Implementation:** `C:/Project/video/server/src/m69/router.ts` (under Unified Platform API v1 `/api/v1/understanding/*`)

## 1. Implemented Endpoints (11 Typed Routes + Create Plan Enrichment)
All endpoints use the canonical M6.9 v1 envelope (`{ success, data, error, meta }`), `X-API-Version: v1`, `X-Request-Id`, `X-Correlation-Id`, and mandatory JWT authentication (`AUTH_REQUIRED=true`):

| Method | Endpoint | Function | Auth / RBAC |
|---|---|---|---|
| `GET` | `/api/v1/understanding/domains` | List all 17+ universal domains with live M4.2 capability status | Authenticated (`viewer`+) |
| `POST` | `/api/v1/understanding/normalize` | Normalize input & run M6.10 prompt-injection guard | Authenticated (`viewer`+) |
| `POST` | `/api/v1/understanding/classify-domains` | Multi-domain & cross-domain classification | Authenticated (`viewer`+) |
| `POST` | `/api/v1/understanding/decompose-concepts` | Concept decomposition, alias resolution & homonym guard | Authenticated (`viewer`+) |
| `POST` | `/api/v1/understanding/prerequisite-graph` | Prerequisite DAG, topological order & cycle detection | Authenticated (`viewer`+) |
| `POST` | `/api/v1/understanding/complexity` | Transparent 9-factor complexity & abstraction analysis | Authenticated (`viewer`+) |
| `POST` | `/api/v1/understanding/misconceptions-gaps` | Misconceptions & genuine vs unresearched knowledge gaps | Authenticated (`viewer`+) |
| `POST` | `/api/v1/understanding/representations` | Honest M4.2/M4.4 visual representation recommendations | Authenticated (`viewer`+) |
| `POST` | `/api/v1/understanding/interpret` | Full 16-section `TopicUnderstandingPlan` (+ M6.4/M6.5 persist) | `persist: true` requires `owner`/`admin` (403 for `viewer`) |
| `POST` | `/api/v1/understanding/plan` | Alias for full understanding plan generation | `persist: true` requires `owner`/`admin` |
| `GET` | `/api/v1/understanding` | Paginated list of persisted runs scoped to caller | Authenticated (owner-scoped; `admin` sees all) |
| `GET` | `/api/v1/understanding/:topicId` | Inspect persisted plan by `topic_id` | Owner or `admin` (`403` for other users, `404` if missing) |
| `POST` | `/api/v1/create/plan` | Enriched Create preview now attaches `topic_understanding` | Authenticated (`viewer`+) |

## 2. Persistence & Security Verification
- **M6.4 Persistence:** Every persisted run registers an immutable SHA256 `EXPLANATION_PLAN` artifact (`uart-*`) in the existing CAS Artifact Registry.
- **M6.5 Provenance:** Every persisted run writes `TOPIC` + `CONCEPT` entities and `REQUIRES`/`RELATED_TO` relations into the existing M6.5 Traceability Graph (zero duplicate graph).
- **Verified Live Security:** Unauthenticated → `401`; `viewer` attempting `persist: true` → `403`; cross-user `GET /api/v1/understanding/:topicId` → `403`; prompt injection → `400 VALIDATION_ERROR`.
