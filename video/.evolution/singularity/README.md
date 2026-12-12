# Singularity Real (aggressive closed-loop) — Skill 15

**Honest label:** aggressive closed-loop / no soft brakes (user override) — **NOT** Skynet / **NOT** unbounded OS privilege.  
HARD rails + kill switch always remain.

## Engine

- `video/server/src/m811/singularityEngine.ts` — evidence → ranked multi-target wave plan
- `video/server/src/m811/singularityApply.ts` — apply patches + write reviewable `wave_diffs`
- CLI: `cd video/server && npx tsx src/m811/singularityCli.ts plan|apply|plan-apply|status`
- Loop: `pwsh C:/Project/video/.evolution/singularity/singularity-loop.ps1` (plan→apply each tick)
- API: `GET /api/v1/singularity/status`, `POST /api/v1/singularity/plan`, `POST /api/v1/singularity/apply`

## Aggressive defaults (không phanh)

| Knob | Value |
|------|-------|
| `armed` | `true` |
| `softBrakes` | `false` |
| `intervalSeconds` | `60` (plan→apply cadence) |
| `improvementsPerWave` | `4` |
| `closedLoop.scoreThreshold` | `15` |

## Files

| File | Role |
|------|------|
| `config.json` | profile `singularity_real`, soft/hard policy |
| `singularity-loop.ps1` | PID loop; stops when `armed=false` |
| `latest_plan.json` | last evidence-ranked plan (+ proposedFiles) |
| `latest_apply.json` | last apply result (`filesChanged`, paths) |
| `applied_patches.json` | consumed patch catalog ids |
| `wave_diffs/*.md` + `*.patch` | **review these** — code that actually changed |
| `wave_diffs/LATEST_REVIEW.md` | newest review summary |
| `plans.jsonl` | append-only plans |
| `waves.jsonl` | append-only wave log |
| `loop.json` | live PID (gitignored) |

## Apply + review

- CLI: `npx tsx src/m811/singularityCli.ts apply` (or `plan-apply`)
- Loop runs **plan → apply** (not plan-only)
- Review artifacts: `wave_diffs/<id>.md` + `.patch`, `latest_apply.json`
- `filesChanged` lists every source file touched — use that for code review
- Duplicate fingerprint → `SKIPPED` (no spam)

## Kill switch

`tạm dừng` · `pause` · `stop singularity` · `stop loop`  
→ set `config.json` `armed=false` (loop exits on next tick) or stop the PID in `loop.json`.
