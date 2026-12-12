# Singularity Real (braked closed-loop) — Skill 15

**Honest label:** braked closed-loop auto-improve — **NOT** unbounded technological singularity.

## Engine

- `video/server/src/m811/singularityEngine.ts` — evidence → ranked wave plan
- CLI: `cd video/server && npx tsx src/m811/singularityCli.ts plan|status`
- API: `GET /api/v1/singularity/status`, `POST /api/v1/singularity/plan`

## Files

| File | Role |
|------|------|
| `config.json` | profile `singularity_real`, brakes, cost/revenue policy |
| `latest_plan.json` | last evidence-ranked plan |
| `plans.jsonl` | append-only plans |
| `waves.jsonl` | append-only wave log |
| `loop.json` | live PID (gitignored) |

## Kill switch

`tạm dừng` · `pause` · `stop singularity` · `stop loop`
