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

# 4) Volume mounts (host paths under server/ — same trees Native uses; SQLite on named volume dbdata)
Test-Path .\server\data
Test-Path .\server\outputs
Test-Path .\server\uploads
docker compose exec app ls -la /data /outputs /uploads /dbdata

# 5) FFmpeg present (CPU encode path)
docker compose exec app ffmpeg -version
docker compose exec app ffprobe -version

# 6) GPU honesty (expect failure / missing — document as unproven)
docker compose exec app sh -c "command -v nvidia-smi && nvidia-smi || echo GPU_UNPROVEN"

# 7) Stop (does not delete host volumes / user data)
docker compose down
```

## SQLite location (Docker)

The container DB is `/dbdata/reel_factory.db` on the named volume `dbdata`
(override with `DOCKER_DATABASE_PATH`). It is **not** the Native
`server\data\reel_factory.db`: that file runs in WAL mode, and WAL shared memory
(`-shm` mmap) fails over the Docker Desktop Windows bind mount
(`disk I/O error`, errcode 4618 = `SQLITE_IOERR_SHMOPEN`, container crash loop).
Sharing one live WAL DB between Native and the container is unsafe anyway.
Consequences: Docker BE jobs/stats/brand settings are separate from Native;
`backup-sqlite.ps1` covers the Native DB only. `docker compose down` keeps
`dbdata`; `docker compose down -v` deletes it.

If host port 3000 is taken (e.g. Native BE), remap without editing compose:

```powershell
# override.yml:  services: { app: { ports: !override ["127.0.0.1:3100:3000"] } }
$env:COMPOSE_FILE = "docker-compose.yml;C:\path\to\override.yml"
```

## Last verified run (2026-12-07, Docker Engine 29.10.1, Compose v5.8.1, Windows 10)

Port remapped to `127.0.0.1:3100` (3000 busy); throwaway `JWT_SECRET` /
`ENCRYPTION_KEY` passed via process env only (no `.env`).

- Build: PASS (`npm ci` + `tsc -p tsconfig.build.json` chained with `&&`, no `|| true`)
- First `up`: FAIL — crash loop on `SQLITE_IOERR_SHMOPEN` with DB on `/data` bind mount → fixed as above
- `up -d app` after fix: PASS, compose healthcheck `healthy`
- `GET /health`: PASS, 200 `{"status":"healthy","database":"ok",...}`
- Volumes: PASS, `/data` `/outputs` `/uploads` `/dbdata` present; host `server\data|outputs|uploads` present
- FFmpeg: PASS, `ffmpeg` / `ffprobe` 5.1.9 (Debian bookworm) in container
- Auth read: PASS, `GET /api/stats` → 401 without token, 200 with an in-container HS256 JWT
- GPU: NOT CLAIMED — `nvidia-smi` absent (`GPU_UNPROVEN_cpu-only`)

Still unproven: GPU/NVENC, an actual render job inside the container,
Hybrid dashboard → Docker BE UI flow, `docker-smoke.ps1` end-to-end (it hardcodes
port 3000), and Linux/macOS hosts.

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
