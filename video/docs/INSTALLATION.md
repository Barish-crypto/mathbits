# Installation Guide

Target: Windows local development (`C:\Project\video`). Linux/macOS is similar; adjust paths.

## 1. Prerequisites

| Tool | Version | Notes |
|------|---------|-------|
| Node.js | 22+ | Prefer `C:\Program Files\nodejs` on Windows |
| npm | comes with Node | |
| FFmpeg + ffprobe | 4.4+ | Required for render tests / encoding |
| Git | any | |

### Windows Node tip

If a worker shell finds Cursor’s bundled `node.exe` first and `npm` breaks, prepend system Node for that session only (do not change system PATH unless you intend to):

```powershell
$env:PATH = "C:\Program Files\nodejs;" + $env:PATH
where.exe node
node -v
npm -v
```

### Install FFmpeg (user scope)

```powershell
winget install --id Gyan.FFmpeg --scope user --accept-package-agreements --accept-source-agreements
# Restart shell, then:
ffmpeg -version
ffprobe -version
```

## 2. Get the code

```powershell
cd C:\Project\video
```

## 3. Environment file

```powershell
Copy-Item .env.example .env
```

Edit `.env`:

- Set `DATABASE_PATH` to an absolute Windows path, e.g. `C:\Project\video\server\data\reel_factory.db`
- Leave provider modes as `mock` / `local` until you have real keys
- **Never** put live secrets into `.env.example`

## 4. Backend dependencies

`server/package.json` keeps runtime deps empty (Node builtins). Install tooling locally:

```powershell
cd C:\Project\video\server
npm install --no-save tsx typescript @types/node
```

## 5. Dashboard dependencies

```powershell
cd C:\Project\video\dashboard
npm install
```

## 6. First run

Terminal A — API:

```powershell
cd C:\Project\video\server
$env:DATABASE_PATH = "C:\Project\video\server\data\reel_factory.db"
$env:PORT = "3000"
npx tsx src/index.ts
```

Terminal B — UI:

```powershell
cd C:\Project\video\dashboard
$env:BACKEND_URL = "http://127.0.0.1:3000"
npm run dev -- -p 3001
```

Checks:

```powershell
Invoke-WebRequest http://127.0.0.1:3000/health -UseBasicParsing
Invoke-WebRequest http://127.0.0.1:3001/ -UseBasicParsing
```

## 7. Verify tests

```powershell
cd C:\Project\video\server
$env:DATABASE_PATH = "C:\Project\video\server\data\reel_factory.db"
npm test
```

## 8. Optional: legacy client

```powershell
cd C:\Project\video\client
npm install
npm run dev
```

## Troubleshooting

| Symptom | Fix |
|---------|-----|
| `node.exe not found` via npm | Prepend `C:\Program Files\nodejs` to session PATH |
| `spawn ffmpeg.exe ENOENT` | Install FFmpeg; refresh shell PATH |
| Dashboard API 502 | Start backend on `:3000`; set `BACKEND_URL` |
| SQLite path issues | Use absolute `DATABASE_PATH` |
| Providers “not configured” | Expected in real mode without keys — set `*_PROVIDER=mock` or add secrets |
