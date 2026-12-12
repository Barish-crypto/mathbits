# Singularity Real (aggressive closed-loop) — Skill 15

**Honest label:** aggressive closed-loop / no soft brakes (user override) — **NOT** Skynet / **NOT** unbounded OS privilege.  
HARD rails + kill switch always remain.

## Engine

- `video/server/src/m811/singularityEngine.ts` — evidence → ranked multi-target wave plan
- CLI: `cd video/server && npx tsx src/m811/singularityCli.ts plan|status`
- Loop: `pwsh C:/Project/video/.evolution/singularity/singularity-loop.ps1`
- API: `GET /api/v1/singularity/status`, `POST /api/v1/singularity/plan`

## Aggressive defaults (không phanh)

| Knob | Value |
|------|-------|
| `armed` | `true` |
| `softBrakes` | `false` |
| `intervalSeconds` | `0` (continuous) |
| `improvementsPerWave` | `4` |
| `closedLoop.scoreThreshold` | `15` |

## Files

| File | Role |
|------|------|
| `config.json` | profile `singularity_real`, soft/hard policy |
| `singularity-loop.ps1` | PID loop; stops when `armed=false` |
| `latest_plan.json` | last evidence-ranked plan |
| `plans.jsonl` | append-only plans |
| `waves.jsonl` | append-only wave log |
| `loop.json` | live PID (gitignored) |

## Kill switch

`tạm dừng` · `pause` · `stop singularity` · `stop loop`  
→ set `config.json` `armed=false` (loop exits on next tick) or stop the PID in `loop.json`.
