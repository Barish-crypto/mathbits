# Native + Docker + Hybrid runtime (M16)

## Modes

| Mode | How | When |
|------|-----|------|
| **Native (default)** | `MO-DASHBOARD.bat` — BE `:3000` + FE `:3002` | Daily local free produce |
| **Docker BE** | `docker compose up app` | Portable/isolated API + FFmpeg |
| **Hybrid** | Docker BE + Native Next (`npm run dev` in `dashboard`) with `BACKEND_URL=http://127.0.0.1:3000` | FE iterate without containerizing Next |

## Rules

- Never force Native → Docker migration without backup (`scripts/backup-sqlite.ps1`) + restore drill.
- Volumes: `./server/data`, `./server/outputs`, `./server/uploads` bind-mounted into the container.
- GPU/NVENC: **unproven / cpu-only** until host→container→encoder evidence exists. GTX 1660 must not be overclocked or forced.
- `COST_MODE=free_only` remains default.

## Smoke

See `scripts/docker-smoke.md`.
