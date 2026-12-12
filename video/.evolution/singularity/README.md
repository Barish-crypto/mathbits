# Singularity Real (aggressive closed-loop) — Skill 15

**Honest label:** aggressive closed-loop / no soft brakes (user override) — **NOT** Skynet / **NOT** unbounded OS privilege.  
HARD rails + kill switch always remain.

## Baseline (user intent)

**Recursive CREATE-suite agents self-improve code via Hermes + local Ollama** — each wave advances a cursor across the 9 agents, asks the model for **bounded find/replace patches**, promotes sticky rails into `server/src/agents/selfImproveRails.ts`, bumps `RECURSIVE_INTELLIGENCE_GENERATION`, and writes `wave_diffs` so you can review exact code changes.

## Model defaults (GTX 1660 6GB / ~64GB RAM)

| Path | Model | When |
|------|--------|------|
| **Loop default (fast)** | Ollama `qwen2.5-coder:7b` | Fits 6GB VRAM — use for 60s Singularity waves |
| Opt-in Ollama quality | `qwen2.5-coder:14b` | `SINGULARITY_OLLAMA_MODEL=qwen2.5-coder:14b` (partial CPU offload, slower) |
| Opt-in agent quality | llama.cpp **Qwen3.8 27B** (Cursor Local Models / Hermes) | Best all-round agent UI pick; **uses system RAM** — much slower; **not** the continuous-loop default |
| Avoid for loop | Flash Next, 30GB+ MoE | Too big / too slow for 60s ticks |

```bash
ollama pull qwen2.5-coder:7b
# optional quality:
# ollama pull qwen2.5-coder:14b
```

Config knobs (`config.json`):

- `ollamaModel` / `hermes.model` — default `qwen2.5-coder:7b`
- Env override: `SINGULARITY_OLLAMA_MODEL`
- `hermes.preferCli=true` + `SINGULARITY_HERMES_CLI=1` — use `hermes chat --oneshot --provider ollama-launch`
- If Ollama down / model missing: honest `OLLAMA_UNAVAILABLE` / `OLLAMA_MODEL_MISSING` in `latest_apply.json` + review md (rails may still run labeled `NON_MODEL_RAILS_FALLBACK`)

**Honest limit:** Cursor/Grok **Local Models** (llama.cpp CUDA) is a **separate** runtime from Ollama. Singularity wires **Hermes provider `ollama-launch` → Ollama**. Qwen3.8 27B on llama.cpp is documented as quality opt-in, not auto-routed by the 60s loop.

## Engine

- `video/server/src/m811/hermesOllamaAssist.ts` — Hermes+Ollama resolve/chat
- `video/server/src/m811/recursiveAgentImprove.ts` — model patches + rails
- `video/server/src/m811/singularityApply.ts` — apply + `wave_diffs`
- CLI: `cd video/server && npx tsx src/m811/singularityCli.ts plan|apply|plan-apply|status`
- Loop: `pwsh C:/Project/video/.evolution/singularity/singularity-loop.ps1`

## Aggressive defaults

| Knob | Value |
|------|-------|
| `armed` | `true` |
| `softBrakes` | `false` |
| `intervalSeconds` | `60` |
| `improvementsPerWave` | `4` |
| `hermes.model` | `qwen2.5-coder:7b` |

## Review

- `wave_diffs/LATEST_REVIEW.md` + sibling `.patch`
- `latest_apply.json` → `filesChanged`, `modelAssist`, `intelligenceMode`

## Kill switch

`tạm dừng` · `pause` · `stop singularity` · `stop loop`  
→ `config.json` `armed=false` or stop PID in `loop.json`.
