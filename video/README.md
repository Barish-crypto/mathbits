# AI Knowledge Universe

> Evolved from **AI Reel Factory**. M30.1 foundation: knowledge taxonomy, contracts, Bubble Sort deterministic engine, `/knowledge` workflow. Educational video export remains via Create / free-produce.

# AI Reel Factory (legacy name)

Personal AI Video Studio for short-form vertical videos (TikTok / Instagram Reels / YouTube Shorts).

Pipeline concept:

`INPUT → RESEARCH → SCRIPT → STORYBOARD → CHARACTER → VISUAL → VIDEO → VOICE → EDIT → RENDER → QA → REPAIR → APPROVAL → PUBLISH → ANALYTICS`

## Stack

| Layer | Tech |
|-------|------|
| Backend | Node.js 22+ / TypeScript (`tsx`), native `node:http` + `node:sqlite` |
| DB | SQLite (dev) — 32 tables in `server/src/db/schema.sql` |
| Workflow | Durable-ish engine (pause / resume / cancel) + 12 agents |
| Rendering | FFmpeg / FFprobe (9:16, 1080×1920, 30fps, H.264) |
| AI | Pluggable LLM gateway (FreeLLMAPI / OpenAI / Gemini) + image/voice/video/storage adapters |
| Frontend | **dashboard/** Next.js 14 + Tailwind (only UI) |
| Deploy | `docker-compose.yml` + `server/Dockerfile` (optional) |

## Project structure

```
video/
  server/          # API, agents, workflow, render, publish, analytics
  dashboard/       # Next.js App Router UI
  docs/            # API + installation guides
  .env.example     # Placeholder secrets only — copy to .env
  PROJECT_STATUS.md
  DEPLOYMENT_GUIDE.md
```

## Quick start (Windows)

### Prerequisites

- Node.js 22+ (`C:\Program Files\nodejs` recommended)
- FFmpeg 4.4+ with ffprobe (`winget install --id Gyan.FFmpeg --scope user`)

### Configure

```powershell
cd C:\Project\video
Copy-Item .env.example .env
# Edit .env — never commit real keys
```

### Backend

```powershell
cd C:\Project\video\server
npm install --no-save tsx typescript @types/node   # package.json deps are minimal; tsx required at runtime
$env:DATABASE_PATH = "C:\Project\video\server\data\reel_factory.db"
$env:PORT = "3000"
npx tsx src/index.ts
# Health: http://127.0.0.1:3000/health
```

### Dashboard

```powershell
cd C:\Project\video\dashboard
npm install
$env:BACKEND_URL = "http://127.0.0.1:3000"
npm run dev -- -p 3001
# UI: http://127.0.0.1:3001
```

Dashboard `/api/*` routes **proxy** to the backend (`BACKEND_URL`).

### Tests

```powershell
cd C:\Project\video\server
$env:DATABASE_PATH = "C:\Project\video\server\data\reel_factory.db"
npm test
```

### Typecheck

```powershell
cd C:\Project\video\server
npx tsc --noEmit -p tsconfig.json
```

## Provider modes (mock vs real)

Providers default to **real**. They **do not pretend success** when credentials are missing/placeholders.

| Area | Explicit mock | Real requirement |
|------|---------------|------------------|
| LLM | `LLM_PROVIDER=mock` | `FREELLM_API_KEY` (preferred) and/or OpenAI/Gemini |
| Image | `IMAGE_PROVIDER=mock` | `IMAGE_API_KEY` |
| Voice | `VOICE_PROVIDER=mock` | `VOICE_API_KEY` |
| Video | `VIDEO_PROVIDER=mock` | `VIDEO_API_KEY` + `VIDEO_BASE_URL` |
| Storage | `STORAGE_PROVIDER=local\|mock` | S3 endpoint + keys |
| Publish | `PUBLISH_PROVIDER=mock` | Platform OAuth client credentials + completed OAuth |

See `.env.example` for full variable list (placeholders only).

## Docs

- [Installation](docs/INSTALLATION.md)
- [API](docs/API.md)
- [Deployment](DEPLOYMENT_GUIDE.md)
- [Project status](PROJECT_STATUS.md)
- [Known limitations](KNOWN_LIMITATIONS.md)
- [System architecture](SYSTEM_ARCHITECTURE.md)

## Milestone status (M7–M12)

| Milestone | Status |
|-----------|--------|
| M7 Dashboard | Done |
| M8 Tests ≥50 | Done |
| M9 Providers | Done |
| M10 OAuth adapters | Done (live publish needs real apps) |
| M11 Docs | Done |
| M12 Final validation | See `PROJECT_STATUS.md` |

## Security notes

- Never commit `.env`
- `.env.example` must contain **placeholders only**
- Rotate any key that was ever committed historically
