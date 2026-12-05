# AI Reel Factory — Known Limitations

Updated: 2026-12-06 (Asia/Saigon)

## External integrations (credentials)

- **Social publishing**: OAuth adapters implemented (TikTok / Instagram / YouTube). Live publish requires approved apps + tokens. Without credentials, APIs return `activationRequired` (no fake success). Explicit `PUBLISH_PROVIDER=mock` only for local simulation.
- **AI providers**: LLM gateway + image/voice/video/storage adapters support real calls with retry/timeout/fallback. Missing keys throw / fail closed unless `*_PROVIDER=mock` (or storage `local`).
- **Storage**: Local `./outputs` in mock/local mode. Real S3 needs endpoint + keys; optional `STORAGE_LOCAL_FALLBACK=true` after real failure only.
- **YouTube upload**: Resumable session init is implemented; completing binary upload needs local video bytes — not claimed as published without that step.

## Platform

- **Windows**: Supported; use absolute `DATABASE_PATH`. Prefer system Node on PATH for npm. FFmpeg via winget user-scope works for render tests.
- **Docker**: Compose/Dockerfile present; treat as optional — validate secrets/volumes before prod.
- **Auth / rate limit**: Rate limiting is wired by default (`RATE_LIMIT_ENABLED=true`). Auth on mutating `/api/*` is **opt-in** via `AUTH_REQUIRED=true` (shared-secret / stub JWT — not production-grade). GET routes remain open unless you put the API behind a reverse proxy.

## Frontend

- **Dashboard**: Next.js 14 with 8 pages; API routes proxy to backend `:3000`.
- **Legacy client**: Vite app still present; not the primary UI.
- Home dashboard stats are static placeholders (not live aggregates yet).

## Pipeline completeness

- `executePipeline` currently runs **ManagerAgent** then advances to `research` — not the full multi-agent chain end-to-end.
- Agents under `server/src/agents/` remain available; several still return structured mock creative assets until providers are wired into each agent.

## Testing / performance

- Automated suite: **105** tests (agents, workflow, API, providers, OAuth activation, FFmpeg render when installed).
- No load test for “100 videos/day” claim — architectural target only.
- Live FreeLLMAPI / S3 / social OAuth calls are **not** exercised in CI without secrets.
- S3 adapter signing is **not** full AWS SigV4 — real uploads expected to fail until replaced/SDK’d.

## Planned improvements

1. Real JWT AuthN/AuthZ on all routes (not shared-secret stub)
2. Complete multi-agent `executePipeline` chain
3. Persist OAuth tokens encrypted; add callback routes
4. Replace S3 signer with AWS SDK / correct SigV4
5. Finish YouTube binary resumable upload
6. Live dashboard metrics from DB
7. Postgres path for production HA
8. Load testing
