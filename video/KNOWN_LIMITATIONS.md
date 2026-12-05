# AI Reel Factory — Known Limitations

Updated: 2026-12-06 ~02:35 Asia/Saigon (UTC+7)

## External integrations (credentials)

- **Social publishing**: OAuth adapters + HTTP authorize/connect/callback + encrypted DB token persistence. Live publish still requires approved apps + real tokens. Without credentials, APIs return `activationRequired` (no fake success). Explicit `PUBLISH_PROVIDER=mock` only for local simulation.
- **AI providers**: LLM gateway fail-closed without keys; process-local `LLM_RATE_LIMIT_PER_MIN` (default 30) refuses further live calls. Missing keys throw unless `*_PROVIDER=mock`.
- **Storage**: Local `./outputs` in mock/local mode. Real S3/R2 uses **AWS SigV4** presigned PUT — **not live-verified** without credentials. Optional `STORAGE_LOCAL_FALLBACK=true` after real failure only.
- **YouTube upload**: Resumable session init exists; completing binary upload needs local video bytes — not claimed as published without that step.

## Platform

- **Windows**: Supported; use absolute `DATABASE_PATH`. FFmpeg via winget user-scope is auto-discovered.
- **Docker**: Compose/Dockerfile present; treat as optional — validate secrets/volumes before prod.
- **Auth**: `AUTH_REQUIRED` defaults **true**. HS256 JWT via `JWT_SECRET` (not shared-secret stub). Dashboard must set `BACKEND_API_TOKEN`. Set `AUTH_REQUIRED=false` only for open local debugging.
- **Rate limit**: In-memory / single-process (`RATE_LIMIT_ENABLED=true` default).

## Frontend

- **Dashboard**: Next.js 14 with 8+ pages; API routes proxy to backend `:3000` with Bearer when configured.
- **Legacy client**: Vite app still present; not the primary UI.
- Home dashboard stats are **live** from `GET /api/stats` (no longer placeholders).

## Pipeline completeness

- `executePipeline` runs the **full multi-agent chain** through analytics (PublisherAgent auto-run gated by `PIPELINE_AUTO_PUBLISH`, default off).
- Creative agents may still return structured mock assets until each agent wires live providers.

## Testing / performance

- Automated suite: **112** tests.
- Light local load scripts may exist under nightly notes — “100 videos/day” remains an architectural target.
- Live FreeLLMAPI / S3 / social OAuth calls are **not** exercised without secrets.

## Remaining production blockers

1. Real credentials for LLM / image / voice / video / S3 / social apps
2. Multi-user AuthZ (per-user job isolation) still thin — JWT identifies user but list endpoints are not yet scoped
3. Distributed rate limit / HA (Postgres/Redis) not enabled
4. YouTube binary resumable upload completion
