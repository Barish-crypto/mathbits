# Free image soft caps (local $0 path)

Updated: 2026-12-06 (Asia/Saigon)

## Chain (COST_MODE=free_only)

1. **Pollinations** (anonymous) — preferred when FreeLLM image near exhaustion / after 429  
2. **FreeLLM / NovAI image** — when configured and under local soft cap  
3. **ffmpeg_local** — bright labeled still (never pure black)

Never falls through to paid OpenAI/etc.

## Soft caps

| Provider | Soft cap / behavior | Env |
|----------|---------------------|-----|
| FreeLLM image | Local daily counter default **10** (matches typical NovAI verified-free) | `FREELLM_IMAGE_DAILY_LIMIT` |
| Prefer Pollinations when remaining ≤ | **5** | `FREELLM_IMAGE_NEAR_REMAINING` |
| Pollinations HTTP 402 | Short cooldown **120s** (not 12h) so later scenes can retry | — |
| FreeLLM image 429 / daily limit | Long cooldown via quota store | — |

## Notes

- Exhausted AI images → bright FFmpeg stills (colored bands + short label), not black frames.  
- Daily video scheduler **pauses** on quota/429/exhausted signals so it does not burn loops.  
- Background auto: `DAILY_AUTO_PRODUCE=1` starts a loop on API boot (`DAILY_AUTO_INTERVAL_MS`, default 30m). Ticks skip when paused / target reached.  
- spentCents must stay **0**.
