# AI Reel Factory — Known Limitations

Updated: 2026-12-07 16:02 Asia/Saigon (UTC+7)

## External integrations (credentials)

- **Social publishing**: OAuth adapters + HTTP authorize/connect/callback + encrypted DB token persistence. Live publish still requires approved apps + real tokens. Without credentials, APIs return `activationRequired` (no fake success). Explicit `PUBLISH_PROVIDER=mock` only for local simulation.
- **AI providers**: LLM gateway fail-closed without keys; process-local `LLM_RATE_LIMIT_PER_MIN` (default 30) refuses further live calls. Missing keys throw unless `*_PROVIDER=mock`.
- **Storage**: Local `./outputs` in mock/local mode. Real S3/R2 uses **AWS SigV4** presigned PUT — **not live-verified** without credentials. Optional `STORAGE_LOCAL_FALLBACK=true` after real failure only.
- **YouTube upload**: Resumable session init exists; completing binary upload needs local video bytes — not claimed as published without that step.

## Platform

- **Windows**: Supported; use absolute `DATABASE_PATH`. FFmpeg via winget user-scope is auto-discovered.
- **Docker**: Optional Hybrid companion only — Native `MO-DASHBOARD.bat` stays first-class (do not force Native→Docker). Hardened multi-stage `server/Dockerfile` (`npm ci` fail-closed, `tsc` → `CMD node dist/index.js`, apt ffmpeg, `/data|/outputs|/uploads`) + root/`server` `.dockerignore` + compose `/health` healthcheck + `COST_MODE=free_only` default. Volumes: `server/data|outputs|uploads`. FE not containerized (Hybrid: Native Next → Docker BE). **GPU/NVENC / in-container `nvidia-smi`: unproven** — no nvidia device block; CPU `libx264` only. **Compose runtime validated only after `scripts/docker-smoke.ps1` (or checklist in `scripts/docker-smoke.md`) has been run on the host** — static file hardening alone is not a smoke pass. See `docs/HYBRID_RUNTIME.md`. SQLite: `scripts/backup-sqlite.ps1` / `scripts/restore-sqlite.ps1` (restore always writes `.bak` before replace).
- **AuthN**: `AUTH_REQUIRED` defaults **true**. HS256 JWT via `JWT_SECRET` (not shared-secret stub). Dashboard must set `BACKEND_API_TOKEN`. Set `AUTH_REQUIRED=false` only for open local debugging.
- **AuthZ**: Multi-tenant scoping by JWT `sub` on jobs / render / qa / publishing / stats / social accounts / analytics snapshots. Cross-tenant → **404**. Role `admin` bypasses tenant filter; demo mint cannot issue admin unless `DEMO_AUTH_ALLOW_ADMIN=true`. Open mode (`AUTH_REQUIRED=false`) remains global for local debug.
- **Secrets**: Startup `auditSecrets()` warns on placeholder JWT/ENCRYPTION, `DEMO_AUTH_ENABLED`, `DEMO_AUTH_ALLOW_ADMIN`, explicit `CORS_ORIGIN=*`. Providers API redacts ciphertext. Prefer 64-hex `ENCRYPTION_KEY`. Never commit `.env`.
- **CORS / headers**: Default origin `http://127.0.0.1:3002` when unset (MO-DASHBOARD FE); security headers always on. Wildcard only if explicitly set.
- **Rate limit**: In-memory / single-process (`RATE_LIMIT_ENABLED=true` default).

## Frontend

- **Dashboard**: Next.js 14 with 8+ pages; API routes proxy to backend `:3000` with Bearer when configured. Rendering page supports **Retry** for failed/cancelled jobs.
- **Legacy client**: Vite app removed in `47414cb`. `video/client` is an empty directory with no tracked files. The UI is the Next.js dashboard (`dashboard/`; see `SYSTEM_ARCHITECTURE.md`).
- Home dashboard stats are **live** from `GET /api/stats` (tenant-scoped when AuthN on).

## Pipeline completeness

- `executePipeline` runs the **full multi-agent chain** through analytics (PublisherAgent auto-run gated by `PIPELINE_AUTO_PUBLISH`, default off).
- Free Create path uses `executePipeline({ freeOnlyLive: true })` — creative agents call FreeLLM when available (template fallback).
- **Free image soft caps:** see `docs/FREE_IMAGE_SOFT_CAPS.md` (FreeLLM image soft daily default 10; Pollinations preferred near exhaustion; 402 → 120s cooldown; ffmpeg bright stills, never black).
- Daily scheduler pauses on quota/429/402/exhausted; resume via `POST /api/scheduler/daily/resume`. Background loop only when `DAILY_AUTO_PRODUCE=1`.

## Testing / performance

- Automated suite under `server/src`: **98** `*.test.ts` files, `npm test` reports **803** tests, all passing (2026-12-07). Coverage includes AuthZ / IDOR / demo-mint guard / FE smoke / provider NaN guards / secrets audit. Count drifts as later waves land; re-count with `rg -c '^\s*it\('` before release notes.
- Light local load scripts may exist under nightly notes — “100 videos/day” remains an architectural target.
- Live FreeLLMAPI / S3 / social OAuth calls are **not** exercised without secrets.
- 15s acceptance (2026-12-07) ran while FreeLLM was on cooldown (scripts from `content_intelligence`), all on the brand auto-picked topic; none of those scripts promised a numbered list, so live `list_coverage_gap` enforcement is covered by unit tests only.

## Remaining production blockers

1. Real credentials for LLM / image / voice / video / S3 / social apps
2. Distributed rate limit / HA (Postgres/Redis) not enabled
3. YouTube binary resumable upload completion
4. Live FreeLLM / S3 / social verification still outstanding on this machine
