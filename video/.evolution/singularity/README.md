# Singularity Real (aggressive closed-loop) — Skill 15

**Honest label:** aggressive closed-loop / no soft brakes (user override) — **NOT** Skynet / **NOT** unbounded OS privilege.  
HARD rails + kill switch always remain.

## Baseline (user intent)

**Recursive CREATE-suite agents self-improve code via Hermes + local models** — each wave advances a cursor across the 9 agents, asks the model for **bounded find/replace patches**, promotes sticky rails into `server/src/agents/selfImproveRails.ts`, bumps `RECURSIVE_INTELLIGENCE_GENERATION`, and writes `wave_diffs` so you can review exact code changes.

## Setup checklist (Hermes UI + Ollama + Singularity)

### 1) Hermes — where to set the **model** (NOT Tools & Keys)

| Hermes page | What it is | What to do |
|-------------|------------|------------|
| **Providers → Local Models** | llama.cpp CUDA / system-RAM models | Hermes chat UI can stay on **Qwen3.8 27B** (`Qwen3.8-27B-UD-Q4_K_M`); the Singularity loop uses Ollama 7b below |
| **Providers → Ollama** (`ollama-launch`) | Ollama at `http://127.0.0.1:11434/v1` | Keep available; Singularity loop uses this path |
| **Tools & Keys** | API keys only | **Wrong page for model setup** — skip for local Qwen |

Your Hermes `config.yaml` already shows:

- `model.provider: llamacpp`
- `model.base_url: http://127.0.0.1:18434/v1`
- `model.default: Qwen3.8-27B-UD-Q4_K_M`
- `providers.ollama-launch.default_model: qwen2.5-coder:7b`

### 2) Dual runtime (honest)

| Runtime | Endpoint | Model id | Who uses it |
|---------|----------|----------|-------------|
| **Cursor/Hermes Local Models** | `http://127.0.0.1:18434/v1` (llama.cpp) | `Qwen3.8-27B-UD-Q4_K_M` | Hermes chat UI |
| **Ollama (Singularity bridge)** | `http://127.0.0.1:11434` | `qwen2.5-coder:7b` | **90s Singularity loop** |

Singularity **cannot** call Cursor’s llama.cpp port directly (returns **401** to non-Cursor clients).  
So the loop uses Ollama `qwen2.5-coder:7b` (fast loop, VRAM-safe on GTX 1660). Opt in to `qwen3.8:27b` only when Hermes UI is idle / VRAM free. 7b is the fallback and default.

Fast opt-in quality: `qwen3.8:27b` (slower, 180s interval).

### 3) Ollama pull (once)

```bash
ollama pull qwen3.8:27b
ollama pull qwen2.5-coder:7b
```

Env override: `SINGULARITY_OLLAMA_MODEL=qwen2.5-coder:7b` (default loop) or `qwen3.8:27b` for opt-in quality.

### 4) Singularity `config.json` knobs (already set for 7B loop)

| Knob | Value | Why |
|------|--------|-----|
| `armed` | `true` | Loop runs |
| `softBrakes` | `false` | Aggressive closed-loop |
| `intervalSeconds` | **`90`** | 7b is fast; 60–180s is sane, 90 avoids pile-up |
| `improvementsPerWave` | `9` | Experimental: full 9-agent wave; runner caps at 9, plan targets max 5 |
| `ollamaModel` / `hermes.model` | **`qwen2.5-coder:7b`** | Loop bridge to 7b |
| `hermes.fallbackModel` | `qwen2.5-coder:7b` | Same fast model |
| `hermes.qualityLlamacppModel` | `Qwen3.8-27B-UD-Q4_K_M` | Documents optional Hermes UI 27B pick |
| `priorityTargets[0]` | `viral_visual_atoms_engage` | First |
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
| **Fast loop (now)** | Ollama `qwen2.5-coder:7b` | Fits 6GB VRAM — default; interval **90s** |
| Opt-in quality | Ollama `qwen3.8:27b` (+ Hermes UI llama.cpp 27B) | Best quality; slow — interval **180s**, only when VRAM idle |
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
