# AI Reel Factory — Deployment Guide

## Prerequisites

- Node.js 22+
- FFmpeg 4.4+ (with ffprobe)
- SQLite 3 (Node `node:sqlite` built-in on supported Node builds)
- Optional: Docker Engine for compose-based deploy

## Local / VM deployment

### 1. Configure environment

```bash
cp .env.example .env
# Fill real secrets in .env only. Keep .env.example as placeholders.
```

Recommended production-ish settings:

- `PROVIDER_MODE=real` (or per-provider `*_PROVIDER=real`)
- `PUBLISH_PROVIDER=real` only after OAuth apps are approved
- `STORAGE_PROVIDER=real` + S3/R2 credentials, or `local` for single-node disk
- Strong `JWT_SECRET` / `ENCRYPTION_KEY`
- Absolute `DATABASE_PATH` on persistent volume

### 2. Install

```bash
cd server
npm install --no-save tsx typescript @types/node
cd ../dashboard
npm install
```

### 3. Run API

```bash
cd server
export DATABASE_PATH=./data/reel_factory.db   # or Windows $env:DATABASE_PATH
export PORT=3000
npx tsx src/index.ts
# Or: npm run build && npm start   (after tsc emits dist/)
```

### 4. Run Dashboard

```bash
cd dashboard
export BACKEND_URL=http://127.0.0.1:3000
npm run build
npm start   # default :3000 — use -p 3001 if API already owns 3000
# Dev alternative: npm run dev -- -p 3001
```

### 5. Health

```bash
curl http://127.0.0.1:3000/health
```

## Windows notes

```powershell
winget install --id Gyan.FFmpeg --scope user
$env:DATABASE_PATH = "C:\Project\video\server\data\reel_factory.db"
$env:PATH = "C:\Program Files\nodejs;" + $env:PATH
cd C:\Project\video\server
npx tsx src/index.ts
```

## Docker

`docker-compose.yml` and `server/Dockerfile` are available for Node 22-slim + FFmpeg images.

```bash
cd C:\Project\video
docker compose up --build
```

Validate compose against your secrets mount / volume mapping before production use. Prefer env files injected at runtime — do not bake secrets into images.

## OAuth activation (publish)

Live publishing requires:

1. Platform developer apps (TikTok Content Posting, Meta Instagram Graph, Google YouTube Data API v3)
2. Client IDs/secrets in `.env` (not placeholders)
3. Registered redirect URI (`OAUTH_REDIRECT_URI`)
4. Completed OAuth connect + stored access tokens
5. Instagram: `INSTAGRAM_BUSINESS_ACCOUNT_ID`
6. YouTube: binary upload after resumable session init

Without these, API returns `success: false` + `activationRequired` (never fakes publish).

## Security checklist

- [ ] `.env` not committed; `.env.example` placeholders only
- [ ] HTTPS termination in front of Node for non-local
- [ ] Set `CORS_ORIGIN` to your real dashboard origin (unset defaults to `http://127.0.0.1:3002` / MO-DASHBOARD FE; avoid `*` on public networks)
- [ ] Confirm multi-tenant AuthZ: non-admin JWT cannot list other users' jobs
- [ ] Set strong `ENCRYPTION_KEY` (64-hex) separate from `JWT_SECRET`
- [ ] Set `DEMO_AUTH_ENABLED=false` before any network exposure
- [ ] Keep `DEMO_AUTH_ALLOW_ADMIN` unset/false (never enable on shared hosts)
- [ ] Encrypt OAuth tokens at rest before multi-user prod
- [ ] Wire auth + rate limit middleware into the HTTP router for internet exposure
- [ ] Backup SQLite / migrate to Postgres for HA

## Troubleshooting

| Issue | Action |
|-------|--------|
| Database locked | Single writer; stop duplicate API processes |
| FFmpeg not found | Install binary; set `FFMPEG_PATH` / `FFPROBE_PATH` if needed |
| Dashboard 502 | Backend down or wrong `BACKEND_URL` |
| Publish activationRequired | Missing OAuth credentials or tokens — see `Publisher.getActivationReport()` |
