# Singularity Mode (braked) — Skill 15

Owned by `supreme-ai-orchestrator`. This is **singularity-lite / Safe Fast**, not technological singularity.

## Files

- `config.json` — armed profile, brakes, cost/revenue policy, kill phrases
- `loop.json` — live loop PID / status (gitignored)
- `waves.jsonl` — append-only wave log

## Current policy (2026-12-12)

| Area | Policy |
|------|--------|
| Profile | Safe Fast — 2 min / 1 improvement |
| Paid Grok/xAI | **OFF** unless user sets `M811_XAI_VISION_PAID=1` |
| Vision QA | Free local `layout_qa` + optional Ollama (`LOCAL_VISION_FALLBACK=1`) |
| Revenue | Funnel + SaaS credits (`m811/revenueMode.ts`); Stripe live **off** |
| Scope | `video/` + Skill 15 + universal-education-ai registry only |
| Forbidden | `trade/`, push, deploy, unpaid publish, paid spend, remove kill switch |

## Kill switch

Say `tạm dừng`, `pause`, `stop singularity`, or `stop loop`.
