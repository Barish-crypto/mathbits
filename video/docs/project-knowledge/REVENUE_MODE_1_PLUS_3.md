# Revenue Mode 1+3 (Funnel + SaaS)

**Status:** Implemented as local ledger + caption packaging.  
**Honesty:** No invented TikTok Creator Fund / AdSense revenue. Stripe live charges are **disabled**.

## Path 1 — Funnel (digital product)

- Every completed M8.11 job packs a funnel CTA into `post_ready.txt` + Growth metadata.
- Set product link: env `M811_FUNNEL_PRODUCT_URL` or `POST /api/v1/revenue/config` with `{ "funnel": { "productUrl": "https://..." } }`.
- Paste that URL into TikTok / YouTube bio.
- Record a real sale: `POST /api/v1/revenue/funnel/sale` `{ "amountUsd": 9 }`.

## Path 3 — SaaS (sell the factory)

| Plan | Price (list) | Credits / month |
|------|--------------|-----------------|
| Free | $0 | 30 |
| Starter | $19 | 120 |
| Pro | $49 | 500 |

- Each Create consumes 1 credit (soft by default).
- Hard block at 0 credits: `M811_SAAS_ENFORCE_CREDITS=1` or `POST /api/v1/revenue/config` `{ "saas": { "enforceCredits": true } }`.
- Change plan (local ledger only): `POST /api/v1/revenue/saas/plan` `{ "planId": "starter" }`.
- Stripe checkout is **not** wired yet (`liveChargesEnabled: false`).

## APIs

- `GET /api/v1/revenue/status`
- `POST /api/v1/revenue/config`
- `POST /api/v1/revenue/funnel/sale`
- `POST /api/v1/revenue/saas/plan`

## Data

`server/data/m811_revenue/` (gitignored): `config.json`, `tenants.json`, `ledger.jsonl`.
