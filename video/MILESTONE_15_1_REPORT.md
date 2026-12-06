# MILESTONE 15.1 — Visual & Content Quality Repair

**Updated:** 2026-12-06 ~10:10 Asia/Saigon (UTC+7)  
**Branch:** `cursor/m15-1-visual-content-quality-5f7b` — **commit local only, not pushed**  
**Cost:** `$0` · `COST_MODE=free_only` · `spentCents=0` · no TikTok publish / no deploy

## Verdict

**Root-cause repair landed and verified.** Stock photos (Pixabay) now hydrate from gitignored key files; all-SVG band placeholders fail the visual + final MP4 gates; scripts reject list-coverage gaps / truncated hooks / duplicated CTA; transitions are fade-only; 3/3 real samples pass with **visual 100 · audio 100 · content 81–84 · productionSuccess**.

RCA: `internal/m15-1-rca.md` (Project store).

## Root causes fixed

| RC | Fix |
|----|-----|
| Pixabay key unused | `providerKeyFiles` hydrate `.pixabay_api_key` / `.pexels_api_key` like FreeLLM |
| FFmpeg SVG → band garbage | Windows uses rich lavfi multi-shape; SVG demux skipped |
| Soft matcher / gate | Low-complexity reject; all-SVG / near-identical / stock-unused fail |
| VN stock queries | English visual queries + per-scene salt + multi-query + unique photo IDs |
| Hook “tiết sai chỗ nào” | Safer `shortTopicLabel` / `hookTopicNoun` |
| FreeLLM “5 tools → 1” | `detectListCoverageGap` + enrich reject |
| CTA / subtitle repeat | `dedupeSpokenScript` + sanitize sentence dedupe |
| xfade black seams | Fade-only, shorter xfade |
| MP4 exists ≠ success | `evaluateFinalMp4Gate` wired into QA / productionSuccess |

## Samples (final verified set)

| Category | Job | Content | Audio | Visual | Stock | Success |
|----------|-----|---------|-------|--------|-------|---------|
| technology | `job-free-1796526261152` | **84** | 100 | **100** | 4× Pixabay | true |
| educational_facts | `job-free-1796526318715` | **81** | 100 | **100** | 4× Pixabay | true |
| product_tool_showcase | `job-free-1796526367313` | **84** | 100 | **100** | 4× Pixabay | true |

Paths: `server/outputs/free/<jobId>/final.mp4`  
JSON: `server/outputs/free/m15-1-quality-report.json`

Inspected product sample: **4 distinct real photos**, no abstract bands, no CTA subtitle duplication, fade crossfades.

## Delivered

| Area | Status |
|------|--------|
| Asset validation | ✅ low-complexity / band placeholder scoring |
| Semantic match | ✅ EN queries, multi-query, unique photo IDs |
| Scene coverage | ✅ list gap + hook truncation gates |
| Render safety | ✅ fade-only + lavfi SVG fallback |
| Subtitle sync | ✅ spoken/CTA dedupe |
| Final MP4 gate | ✅ `finalMp4Gate.ts` |
| Dashboard scores | ✅ `/visual` + `/content` qualityRepair panels |
| Tests | ✅ **221/221** + `tsc --noEmit` 0 |
| Preserve M13–M15 + security | ✅ no rebase; ancestors intact |

## Reproduce

```bash
cd server
npx tsx --test src/**/*.test.ts
npx tsc --noEmit -p tsconfig.json
COST_MODE=free_only AGENT_LLM=off npx tsx scripts/m15-1-quality-produce.ts
```

## Rules followed

- $0 / free_only · no push · no publish · no deploy  
- Pixabay key stays gitignored (`server/data/.pixabay_api_key`)  
- DB preserved  
