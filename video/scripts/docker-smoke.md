# Docker smoke checklist (M16 — optional Hybrid companion)

Docker is **optional**. Native `MO-DASHBOARD.bat` remains the proven all-in-one path.
This checklist validates the backend container only (CPU / `libx264`). **Do not claim GPU**
unless `nvidia-smi` succeeds *inside* the running container (currently unproven — omitted).

## Prerequisites

- Docker Engine + Compose v2+
- Working directory: `C:\Project\video`
- No requirement for paid API keys (`COST_MODE=free_only` default)

## Commands

```powershell
cd C:\Project\video

# 1) Build (must fail closed on npm install / missing dist)
docker compose build

# 2) Start backend only
docker compose up -d app

# 3) Health
curl.exe -s http://127.0.0.1:3000/health
# expect HTTP 200 + healthy / build stamp JSON

# Compose healthcheck status
docker compose ps

# 4) Volume mounts (host paths under server/ — same trees Native uses)
Test-Path .\server\data
Test-Path .\server\outputs
Test-Path .\server\uploads
docker compose exec app ls -la /data /outputs /uploads

# 5) FFmpeg present (CPU encode path)
docker compose exec app ffmpeg -version
docker compose exec app ffprobe -version

# 6) GPU honesty (expect failure / missing — document as unproven)
docker compose exec app sh -c "command -v nvidia-smi && nvidia-smi || echo GPU_UNPROVEN"

# 7) Stop (does not delete host volumes / user data)
docker compose down
```

## Hybrid FE + Docker BE

```powershell
# Terminal A — Docker BE
cd C:\Project\video
docker compose up --build

# Terminal B — Native dashboard only (or use MO-DASHBOARD.bat with BE already healthy)
cd C:\Project\video\dashboard
$env:BACKEND_URL = "http://127.0.0.1:3000"
npm run dev -- -p 3002
```

Do **not** force Native → Docker. Keep `MO-DASHBOARD.bat` unchanged for full Native.

## SQLite backup / restore

```powershell
cd C:\Project\video
.\scripts\backup-sqlite.ps1
.\scripts\restore-sqlite.ps1 -BackupPath .\server\data\backups\<file>.db
```

Restore never overwrites the live DB without first renaming it to `*.bak`.

## Pass criteria

| Check | Pass when |
|-------|-----------|
| Build | Image builds; no `npm … \|\| true` |
| Health | `/health` → 200 |
| Volumes | `/data` `/outputs` `/uploads` exist in container + host dirs present |
| GPU | Not claimed; `nvidia-smi` absent or failing is OK |
| Native bat | `MO-DASHBOARD.bat` still starts Native path unchanged |
