# M4 Audit Report — Universal Video Production Engine

**Date:** 2026-12-09 (Asia/Saigon)  
**Projects audited:**
- `C:/Project/.cursor/universal-education-ai/` (M1–M3 control plane)
- `C:/Project/video/` (MathBits media backend)

## Verdict

Safest architecture: **UEAI owns the M4 production control plane** (`src/video/`); **MathBits owns real encode / algorithm boards / FFmpeg / TTS**. Do not duplicate the free-produce spine inside UEAI. Do not claim MathBits free-produce already meets M4 acceptance (16:9 · ~60s · VN narration · true Merge Sort).

## A. Universal Education AI (control plane)

| Layer | Status | Path |
|-------|--------|------|
| M1 Skill Registry (15) | Intact | `data/skills.registry.json`, `src/registry.ts` |
| M1 Router | Intact | `src/router.ts` |
| M2 Orchestrator / Supervisor / Recovery / Artifacts | Intact | `src/orchestrator/` |
| M2.1 Execution Bridge | Intact; Node `canLaunchTask: false` | `src/bridge/` |
| M2.2 Host-mediated Tasks | Intact; chat launches only | `src/host/` |
| M3 Knowledge Engine | Intact + Merge Sort package | `src/knowledge/`, `data/knowledge/merge-sort-package/` |
| `src/video/` | **Missing** | — |

**Reusable for M4:** KnowledgeService research packages; orchestrator state/recovery patterns; skill routing; honesty rules (COMPLETED ≠ SUPPORTED; no fake Task launch).

**Must not break:** Registry of 15 skills; bridge capabilities; M3 claim statuses (incl. CONTESTED HUD=6 vs independent=4).

## B. MathBits video project (media plane)

| Capability | Actual today | M4 need |
|------------|--------------|---------|
| Real MP4 via FFmpeg | Yes (`freeLivePipeline`, `algorithmViz`, `shotRenderer`) | Required |
| Free-produce entry | `FreeProductionPipeline` → 9:16 1080×1920, `music_only`, algo 20–25s | Educational path needed |
| Algorithm boards | Real engines: **bubble_sort**, **binary_search** only | True **merge_sort** required |
| Topic “merge sort” | Maps to kind `sorting` → **selection-sort sim labeled Merge Sort** | Must not ship as acceptance viz |
| TTS / VN narration | Code exists (`edge-tts`, SAPI); free path hardcodes `music_only` | Must enable voice for M4 job |
| Subtitles | Voice path only | Required for M4 |
| 16:9 1920×1080 | Not on free path; `finalMp4Gate` `minHeight: 1280` | Landscape educational gate |
| ~60s | Algo clamp 20–25s; free window 15–120s | Educational duration |
| Research provenance | Free spine = ResearchAgent template/LLM; M30.2 not wired | Use M3 package |
| FFmpeg on this host | WinGet Gyan.FFmpeg 9.1 (discovered via `platform.ts`) | Available |
| edge-tts | Python package importable | Available (network) |
| Music bed | `server/data/music/epic_trend_mathbits.mp3` | Available |

### Exact MP4 entry points today

1. `POST /api/pipeline/free-produce` (+ JWT) — product path  
2. `FreeProductionPipeline.produce()` / `scripts/produce-free-video.ts`  
3. Low-level: `renderAlgorithmClipMp4` + `AudioIntelligenceEngine`

## C. Gaps blocking naive reuse

1. **False Merge Sort viz** (selection-sort under Merge Sort label).  
2. **No landscape educational product path** on free-produce.  
3. **No default VN narration** on free-produce.  
4. **Algo duration clamp** conflicts with ~60s explainer.  
5. **QC gate** assumes vertical (`minHeight: 1280`).  
6. **UEAI has no video modules** yet.  
7. Node cannot launch Cursor Tasks — specialist Skills need host or local deterministic engines.

## D. Integration architecture (chosen)

```
Topic
  → UEAI VideoProductionOrchestrator (stages, artifacts, provenance)
      → Research: M3 KnowledgeService (merge-sort-package)
      → Concept / Script / Storyboard: local deterministic engines + Skill briefs
      → Visualization / Audio / Render: delegate to C:/Project/video
           - NEW: merge_sort execution frames (honest)
           - NEW: M4 educational producer (16:9, voice, ~60s)
           - REUSE: algorithmViz PNG/MP4, edge-tts, FFmpeg, ffprobe
      → Quality: ffprobe + frame extract + audio probe + scientific refs
  → Reports under UEAI reports/ + job artifact dir
```

**Boundary rules**

| Own in UEAI | Delegate to video/ |
|-------------|--------------------|
| VideoJob state machine | FFmpeg encode |
| Concept / script / storyboard schemas | Algorithm board raster |
| M3 research packaging | TTS synthesize |
| QC report aggregation | Music bed / mix |
| Skill selection / host briefs | Existing free spine (unchanged defaults) |

**Do not:** rewrite MathBits Create UX; change free-produce defaults to landscape/voice; invent Node Task launch; fabricate MP4/TTS success.

## E. Risks

| Risk | Mitigation |
|------|------------|
| Breaking TikTok free spine | M4 educational path is additive; free path stays 9:16 music_only |
| Fake merge sort | New `merge_sort` engine with independent state validation |
| edge-tts network / IP block | Try edge → SAPI fallback; report real blocker |
| Landscape fails vertical gate | Separate M4 QC profile (1920×1080) |
| Importing video as library from UEAI cwd | Spawn/call scripts with `cwd=video/server` or absolute path imports |

## F. Implementation order (post-audit)

1. Orchestration types + state machine in UEAI `src/video/`  
2. Concept / research / script / storyboard modules  
3. True merge_sort visualization in video  
4. Educational render+audio+QC producer  
5. Live Merge Sort VN experiment → real MP4  
6. Tests + M4 reports  

**STOP after M4.** No LMS / learner profiles / curriculum / M5 / push / deploy.
