# MathBits — free-produce agent workflow

## Product spine

MathBits exports **one algorithm board** to TikTok:

`TOPIC (+ brand niche) → M4.2 domain board (if IMPLEMENTED) else Algorithm/Simulation board → music_only epic bed → QA → Jobs`

Defaults:

- Duration **20–25s** (typical 22)
- Audio **`music_only`** — visualize + animation + music (no TTS / caption / Create hook). Epic bed chain: **Pixabay local** (`server/data/music/`, `pixabay/ATTRIBUTION.json`) → optional Epidemic Sound MCP (`EPIDEMIC_MUSIC_FIRST=1`) → FFmpeg lavfi; free path aligns bed to shot motion accents (`musicMotionSync`)
- Visual: **1 continuous board** (`algorithm_viz`, realtime encode) with compact ≤3-line code panel on Merge / Bubble / Binary / Graph / Gradient
- `qa_failed` means gates failed; MP4 may still exist for inspection

## Philosophy

Agents are modular workflow steps with typed I/O — not long-lived independent LLM processes. The free path uses **9 pipeline agents** (`AGENT_CATALOG` / `expectedAgentCount() === 9`). CharacterDesigner / VoiceEditor / Publisher stay **outside** the default spine (OAuth dry-run / unit tests only).

## Kind detection

`detectAlgorithmVizKind(topic, nicheId)`:

1. Match the **topic title** first (Merge Sort, Bubble, Binary, BFS/DFS, Hash map, Stack/Queue, …)
2. Use **niche** only when the topic is empty/generic  
   Niches (VI): Sắp xếp · Tìm kiếm · Độ phức tạp · Cấu trúc dữ liệu · Đồ thị & ML cơ bản

Board sources:

| Kind | Source |
|------|--------|
| `merge_sort`, `bubble_sort`, `binary_search` | Algorithm Engine (real execution steps) |
| `graph`, `hash_map`, `stack_queue`, `big_o`, … | Computational Simulation Engine |
| Cells that are not Binary/Linear Search | Concept cells board (never `binary_search.py`) |

## Free-produce stages (logical)

```
Manager / Trend → Prompt Intel → Research → Content/Script
  → Storyboard → Cinematic plan/assets (algorithm board)
  → Visual (algorithm_viz) → Video + music_only
  → QA (visual / audio / content / duration / cinematic)
  → Metadata → Analytics marker
```

Publish is **not** automatic on this spine (`POST /api/publish` dry-run / Settings).

## Agent interface (unchanged shape)

```typescript
export interface AgentInput {
  requestId: string;
  userId: string;
  timestamp: string;
}

export interface AgentOutput {
  success: boolean;
  data?: unknown;
  error?: string;
  durationMs: number;
}
```

## Persistent state

- `video_jobs` — `scripting` → `generating_*` → `completed` | `qa_failed`
- `workflow_events`, `qa_runs`, `cost_records`, duration/visual/audio reports under `outputs/free/<jobId>/`

## UI

Dashboard primary nav: Home · Create · Jobs · Knowledge · Settings  
UI language: VI/EN via `mathbits.uiLang` (`LangSwitch`). Content language on Create is separate.

## Implementation map

| Piece | Location |
|-------|----------|
| Free pipeline | `server/src/workflows/freeLivePipeline.ts` |
| Kind + board encode | `server/src/direction/algorithmViz.ts` |
| Sims | `server/src/layers/simulationEngine/sims.ts` |
| Brand niches | `server/src/content/brands/xamNhungCoTam.ts` |
| Agent catalog | `server/src/agents/` (`AGENT_CATALOG`) |
| Create / Jobs UI | `dashboard/src/app/create`, `dashboard/src/app/jobs` |

## Status

| Metric | Value |
|--------|-------|
| Free spine | 9 agents · music_only · 1 board |
| Topic vs niche | Topic first (graphs-ml no longer forces Gradient/Recursion → BFS) |
| Docs | This file = source of truth for MathBits agent workflow |
