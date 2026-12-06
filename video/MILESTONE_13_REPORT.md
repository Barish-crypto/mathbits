# MILESTONE 13 — Visual Intelligence Engine

**Updated:** 2026-12-06 ~08:45 Asia/Saigon (UTC+7)  
**Branch:** `cursor/wire-free-12-agent-pipeline-3cb0` — **commit local only, not pushed**  
**Cost:** `$0` · `COST_MODE=free_only` · `spentCents=0` · no TikTok publish / no deploy

## Verdict

**Visual Intelligence Engine landed and verified locally.** Scene visual planner → free media adapters (Pexels/Pixabay/FreeLLM/local SVG) → match/reject/cache/attribution → FFmpeg Ken Burns + transitions + safe zones → voice/sub sync retained → visual score gate (fail ≠ success). **3/3 real samples** produced and inspected.

## Delivered

| Area | Status | Notes |
|------|--------|-------|
| Scene visual planner | ✅ | Hook/visual/CTA intents, search queries, motion, transitions, overlays, safe zones |
| Pexels adapter | ✅ | Official API only; `PEXELS_API_KEY` optional; license + soft cap |
| Pixabay adapter | ✅ | Official API only; `PIXABAY_API_KEY` optional; license + soft cap |
| FreeLLM images | ✅ | Existing free chain retained |
| Local SVG | ✅ | Multi-shape gradients — **never solid-color-only primary** |
| Asset match/reject/cache/attribution | ✅ | `AssetCache` + matcher + sidecars |
| FFmpeg Ken Burns | ✅ | zoom_in/out, pan_*; drawtext optional (Fontconfig-safe) |
| Transitions | ✅ | xfade fade/dissolve/slide_left between scenes |
| Safe zones + typography | ✅ | Dim bars; SVG + burn-in subs for type |
| Voice/sub/transition sync | ✅ | TTS-first timing + voice-synced SRT retained |
| Visual score gate | ✅ | `<55` or all-solid → `qa_failed` / not production success |
| Dashboard `/visual` | ✅ | Providers, cache, scene plan preview, score threshold |
| API | ✅ | `GET /api/visual/status`, `POST /api/visual/plan` |
| Tests | ✅ | **184/184** + server `tsc` 0 |
| Preserve BE/FE/DB | ✅ | No DB wipe; daily target soft-raised 20→30 for samples |

## Sample videos (inspected)

| Category | Job | Visual | QA | MP4 |
|----------|-----|--------|----|-----|
| tech_explainer | `job-free-1796521032929` | **84** pass | success | 1080×1920 · ~29.1s · ~5.9MB |
| educational_facts | `job-free-1796521197503` | **81** pass | success | 1080×1920 |
| product_tool | `job-free-1796521260038` | **84** pass | success | 1080×1920 |

Paths under `server/outputs/free/<jobId>/final.mp4`. Full JSON: `server/outputs/free/m13-visual-report.json`.

**Image providers this run:** Pollinations + local SVG (FreeLLM image cooldown; **no Pexels/Pixabay keys** configured — adapters ready when keys set). Solid FFmpeg still was **not** the primary scene asset.

## Architecture (new)

```
server/src/visual/
  sceneVisualPlanner.ts · assetMatcher.ts · assetCache.ts
  visualScore.ts · visualEngine.ts · types.ts · visual.test.ts
server/src/providers/adapters/
  pexelsAdapter.ts · pixabayAdapter.ts · localSvgAdapter.ts
```

Pipeline: `freeLivePipeline` → `VisualIntelligenceEngine.resolveAll` → render scenes with Ken Burns/transitions → `QualityChecker` + visual gate → `completed` only if `productionSuccess`.

## Rules followed

- $0 / free_only · no scrape · no paid APIs  
- No push · no publish · no deploy  
- DB preserved  
- Solid color **not** default full-scene visual  

## Residual

- Set `PEXELS_API_KEY` / `PIXABAY_API_KEY` for stock photos + attribution  
- Windows Fontconfig missing → scene `drawtext` skipped; SVG + ASS burn-in still provide type  
- FreeLLM NovAI image daily limit / Pollinations 402 → SVG fallback (acceptable, scored)
