# MILESTONE 15 — Content Intelligence Engine

**Updated:** 2026-12-06 ~09:25 Asia/Saigon (UTC+7)  
**Branch:** `cursor/wire-free-12-agent-pipeline-3cb0` — **commit local only, not pushed**  
**Cost:** `$0` · `COST_MODE=free_only` · `spentCents=0` · no TikTok publish / no deploy

## Verdict

**Content Intelligence Engine landed and verified locally.** Topic ideas (VN) → 3 script styles → hooks → story beats → retention → fact flags → explainable quality gate → drives M13 visuals + M14 audio. **3/3 real samples** passed `contentPassed ∧ visualPassed ∧ audioPassed` with niche-specific spoken scripts (no writer-prompt leakage).

## Delivered

| Area | Status | Notes |
|------|--------|-------|
| Topic intelligence | ✅ | Niche, audience, interests, Jaccard duplicates, heuristic rank — **no fabricated trend %/views**; prefer specific seed |
| Multi-script A/B/C | ✅ | Curiosity · Storytelling · Educational + niche fact banks |
| Hook engine | ✅ | Multiple openings; short topic labels; anti-misleading |
| Story architect | ✅ | Hook → context → main → example → insight → conclusion → CTA |
| Retention engine | ✅ | Long sentences, filler, repetition, visual-change cues |
| Fact checking | ✅ | Fact / opinion / speculation; unsupported flagged; **no invented citations** |
| Content quality gate | ✅ | 8 explainable scores + disclaimer (not TikTok-view predictors) |
| Research sanitize | ✅ | Strips writer meta (`đưa 2–3 mẹo…`) so voiceover never reads prompt instructions |
| Pipeline integration | ✅ | `ContentIntelligenceEngine` in `freeLivePipeline`; beats → scenes; QA requires content gate |
| Dashboard `/content` | ✅ | Topic library, A/B/C scripts, hooks, scores, fact warnings, history |
| API | ✅ | `GET /api/content/status`, `POST /api/content/plan` |
| Tests | ✅ | **212/212** + server `tsc` 0 |
| Preserve BE/FE/DB | ✅ | No DB wipe · no push · no publish |

## Sample videos (final verified set)

| Category | Job | Content | Audio | Visual | Style | Success |
|----------|-----|---------|-------|--------|-------|---------|
| technology | `job-free-1796523622639` | **78** | 100 | 82 | curiosity | true |
| educational_facts | `job-free-1796523669806` | **79** | 100 | 80 | educational | true |
| product_tool_showcase | `job-free-1796523702211` | **78** | 100 | 80 | curiosity | true |

Paths: `server/outputs/free/<jobId>/final.mp4`  
JSON: `server/outputs/free/m15-content-report.json`  
Per-job: `content_report.json`, `visual_report.json`, `audio_report.json`, `manifest.json`

### Script quality check (inspected)

- **No** writer-prompt leakage (`đưa 2–3 mẹo` / `kết bằng lời kêu gọi` / `tách thành 1 ý chính`).
- Technology sample speaks WASM vs JS hot-loop guidance.
- Education sample explains sleep debt accumulation vs weekend catch-up.
- Product sample covers local agent review on small diffs.
- `spentCents`: **0**.

## Architecture (new)

```
server/src/content/
  types.ts · topicIntelligence.ts · multiScript.ts · hookEngine.ts
  storyArchitect.ts · retentionEngine.ts · factCheck.ts · nicheFacts.ts
  researchSanitize.ts · contentScore.ts · contentEngine.ts · content.test.ts
```

Production success = technical QA ∧ **visualPassed ∧ audioPassed ∧ contentPassed**.

## Rules followed

- $0 / free_only · no paid silent fallback  
- No fake trends / fabricated statistics / invented citations  
- Scores explicitly **not** TikTok view predictors  
- No push · no publish · no deploy  

## Residual

- Visuals still lean on SVG/local when Pollinations/FreeLLM image quota exhausted (M13 limitation).  
- FreeLLM TTS `alloy` is English-leaning; prefer edge `vi-VN-*` when edge-tts succeeds.  
- Niche banks are local heuristics — expand per niche as FreeLLM research improves.

## Reproduce

```bash
cd server
npx tsx --test src/**/*.test.ts
npx tsc --noEmit -p tsconfig.json
COST_MODE=free_only AGENT_LLM=off npx tsx scripts/m15-content-produce.ts
```
