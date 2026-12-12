# Singularity Real (aggressive closed-loop) — Skill 15

**Honest label:** aggressive closed-loop / no soft brakes (user override) — **NOT** Skynet / **NOT** unbounded OS privilege.  
HARD rails + kill switch always remain.

## Baseline (user intent)

**Recursive CREATE-suite agents self-improve code via Hermes + local models** — each wave advances a cursor across the 9 agents, asks the model for **bounded find/replace patches**, promotes sticky rails into `server/src/agents/selfImproveRails.ts`, bumps `RECURSIVE_INTELLIGENCE_GENERATION`, and writes `wave_diffs` so you can review exact code changes.

## Setup checklist (Hermes UI + Ollama + Singularity)

### 1) Hermes — where to set the **model** (NOT Tools & Keys)

| Hermes page | What it is | What to do |
|-------------|------------|------------|
| **Providers → Local Models** | llama.cpp CUDA / system-RAM models | Pick **Qwen3.8 27B** (`Qwen3.8-27B-UD-Q4_K_M`) — this is your **active quality** UI model |
| **Providers → Ollama** (`ollama-launch`) | Ollama at `http://127.0.0.1:11434/v1` | Keep available; Singularity loop uses this path |
| **Tools & Keys** | API keys only | **Wrong page for model setup** — skip for local Qwen |

Your Hermes `config.yaml` already shows:

- `model.provider: llamacpp`
- `model.base_url: http://127.0.0.1:18434/v1`
- `model.default: Qwen3.8-27B-UD-Q4_K_M`
- `providers.ollama-launch.default_model: qwen3.8:27b`

### 2) Dual runtime (honest)

| Runtime | Endpoint | Model id | Who uses it |
|---------|----------|----------|-------------|
| **Cursor/Hermes Local Models** | `http://127.0.0.1:18434/v1` (llama.cpp) | `Qwen3.8-27B-UD-Q4_K_M` | Hermes chat UI |
| **Ollama (Singularity bridge)** | `http://127.0.0.1:11434` | `qwen3.8:27b` | **60–180s Singularity loop** |

Singularity **cannot** call Cursor’s llama.cpp port directly (returns **401** to non-Cursor clients).  
So the loop **bridges the same-family 27B** via the Ollama tag `qwen3.8:27b` (already pulled on this machine). Same quality tier; separate process/VRAM-vs-RAM scheduling.

Fast fallback if 27B Ollama tag missing: `qwen2.5-coder:7b` (fits GTX 1660 6GB).

### 3) Ollama pull (once)

```bash
ollama pull qwen3.8:27b
ollama pull qwen2.5-coder:7b
```

Env override: `SINGULARITY_OLLAMA_MODEL=qwen3.8:27b` (or `qwen2.5-coder:7b` for fast loop).

### 4) Singularity `config.json` knobs (already set for 27B)

| Knob | Value | Why |
|------|--------|-----|
| `armed` | `true` | Loop runs |
| `softBrakes` | `false` | Aggressive closed-loop |
| `intervalSeconds` | **`180`** | 27B is system-RAM slow — 60s would pile ticks; 120–180s is sane |
| `improvementsPerWave` | `4` | Bounded |
| `ollamaModel` / `hermes.model` | **`qwen3.8:27b`** | Loop bridge to 27B |
| `hermes.fallbackModel` | `qwen2.5-coder:7b` | If 27B tag missing |
| `hermes.qualityLlamacppModel` | `Qwen3.8-27B-UD-Q4_K_M` | Documents Hermes UI pick |
| `priorityTargets[0]` | `agent_suite_reliability` | First |
| `costPolicy.paidGrokXaiDefault` | `off` | No paid Grok |
| `forbidden` | includes `C:/Project/trade` | Never touch trade/ |
| Kill switch | `tạm dừng` / `pause` / `stop singularity` / `stop loop` | Kept |

### 5) Start / review

```powershell
pwsh C:/Project/video/.evolution/singularity/singularity-loop.ps1
```

Review: `wave_diffs/LATEST_REVIEW.md` + sibling `.patch` · `latest_apply.json` → `modelAssist`

## Model paths (GTX 1660 6GB / ~64GB RAM)

| Path | Model | When |
|------|--------|------|
| **User active quality (now)** | Ollama `qwen3.8:27b` (+ Hermes UI llama.cpp 27B) | Best quality; **slow** — interval **180s** |
| Fast loop | Ollama `qwen2.5-coder:7b` | Fits 6GB VRAM — set `SINGULARITY_OLLAMA_MODEL=qwen2.5-coder:7b` + `intervalSeconds: 60` |
| Opt-in mid | `qwen2.5-coder:14b` | Partial CPU offload |
| Avoid for loop | Flash Next, 30GB+ MoE | Too big / too slow |

## Engine

- `video/server/src/m811/hermesOllamaAssist.ts` — Hermes+Ollama resolve/chat
- `video/server/src/m811/recursiveAgentImprove.ts` — model patches + rails
- `video/server/src/m811/singularityApply.ts` — apply + `wave_diffs`
- CLI: `cd video/server && npx tsx src/m811/singularityCli.ts plan|apply|plan-apply|status`
- Loop: `pwsh C:/Project/video/.evolution/singularity/singularity-loop.ps1`

## Kill switch

`tạm dừng` · `pause` · `stop singularity` · `stop loop`  
→ `config.json` `armed=false` or stop PID in `loop.json`.
