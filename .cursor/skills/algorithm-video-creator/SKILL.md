---
name: algorithm-video-creator
description: AI-powered expert for designing, simulating and producing scientifically accurate educational algorithm videos using 2D/3D animation, step-by-step visualization, narration and subtitles.
---

# Algorithm Video Creator

Scope: `C:/Project/video` (MathBits). Never edit `trade/`. No push, deploy, or paid APIs. Never invent algorithm step states — steps come from Algorithm Engine or Simulation Engine. Never call 2D zoom/pan "3D".

## When to use

1. Create educational videos about algorithms across computer science, mathematics, AI and science.
2. Simulate algorithms step by step.
3. Create 2D/3D animations.
4. Produce TikTok, YouTube Shorts and long-form lessons.
5. Design motion graphics for data, nodes, graphs and mathematical objects.
6. Generate scripts, storyboards, voice-over and subtitles.
7. Compare algorithms visually.
8. Validate simulation correctness before rendering.

## Product defaults (MathBits free spine)

| Default | Value |
|---------|--------|
| Format | 9:16 vertical MP4 (1080×1920, 30 FPS) |
| Duration | **20–25s** (typical **22**) |
| Visual | **1 continuous board** `f(t)` (`algorithm_viz`, realtime encode) |
| Audio | **`music_only`** epic bed: Epidemic MCP → local music → lavfi — no TTS / caption / Create hook UI |
| Kind detect | **Topic first**, niche only if topic empty/generic |
| QA | `qa_failed` = gates failed; MP4 may still exist for inspection |

Read [video/AGENT.md](../../../video/AGENT.md) before changing pipeline behaviour.

## Example

**Input:** Create an educational video explaining A* Pathfinding in a 2D maze, demonstrating G, H, F scores and comparing it with Dijkstra.

**Expected output:** Algorithm analysis, complete script, scene-by-scene storyboard, accurate executable animation source code, synchronized narration and subtitles, rendered video and validation report.

If the kind is not implemented yet (e.g. A* / Dijkstra), deliver analysis + script + storyboard, then **extend engines before render** (see [reference.md](reference.md)). Do not fake pathfinding with unrelated boards.

## Workflow

```
- [ ] 1. Analyze — complexity, invariants, teaching beats, comparison axes
- [ ] 2. Detect / extend kind — detectAlgorithmVizKind; add engine if missing
- [ ] 3. Simulate — real steps; assert correctness before any encode
- [ ] 4. Script + storyboard — beats mapped to board states (and VO/SRT if non-default)
- [ ] 5. Motion design — layout (bars|cells|buckets|graph), highlights, HUD, code line
- [ ] 6. Produce — free-produce API or review-video produce.ps1
- [ ] 7. Validate — tests + job QA + contact sheet; report
```

### 1. Algorithm analysis

Deliver a short analysis before coding:

- Goal, inputs/outputs, invariants
- Time / space complexity (honest; label approximations)
- Step vocabulary (compare, relax, open-set, swap, …)
- Visual metaphor (bars, cells, buckets, graph/maze, gradient)
- Comparison plan when requested (side-by-side or sequential beats)

### 2–3. Simulation correctness (hard gate)

```
Topic (+ niche) → detectAlgorithmVizKind → Algorithm Engine | Simulation → VizFrame[] / SimFrame[]
```

Rules:

- **Bubble Sort / Binary Search**: Algorithm Engine only (`knowledge/algorithms/`). Never invent swap / lo-mid-hi.
- **Other kinds**: `runSimulation` in `layers/simulationEngine/sims.ts` — deterministic `state = f(step)`.
- Add/extend unit tests that assert step labels, highlights, and terminal state **before** rendering.
- Prefer extending engines over conceptual fallback when the topic names a concrete algorithm.

Key files: see [reference.md](reference.md).

### 4. Script and storyboard

For each beat: `t` range · on-screen title/caption/HUD · board state · optional VO line · optional SRT.

Default MathBits export is **music_only** (no VO/SRT burned). Still produce script/storyboard artifacts when the user asks; wire narration/subtitles only when explicitly leaving the music_only spine.

Sanitize topic/duration claims via existing helpers (`sanitizeMathBitsTopic`, `sanitizeMathBitsDurationClaims`).

### 5. Motion graphics

Board layouts: `bars` · `cells` · `buckets` · `graph` (+ concept cells for non-search teaching).

Motion model: `vizFrameAt(steps, t)` — Manim-like continuous `f(t)`, packaged by FFmpeg. Do not prebake filmstrips as the primary path.

Comparisons: sequential beats on one board, or dual HUD — keep scientific accuracy over decorative flair.

### 6. Produce

From `C:/Project/video/server`, reuse review-video scripts:

| Script | Use |
|--------|-----|
| `.cursor/skills/review-video/scripts/restart-backend.ps1` | Restart API after code changes |
| `.cursor/skills/review-video/scripts/produce.ps1 -Topic "<topic>"` | Free-produce; prints jobId |
| `.cursor/skills/review-video/scripts/job-summary.ps1 -Job <id>` | Manifest / QA / duration |
| `.cursor/skills/review-video/scripts/contact-sheet.ps1 -Job <id>` | Frame evidence |

Create UI path: brand niche + topic → Jobs. Niches (VI): Sắp xếp · Tìm kiếm · Độ phức tạp · Cấu trúc dữ liệu · Đồ thị & ML cơ bản.

### 7. Validation report

Include:

- Kind detected + engine/sim id
- Step-correctness test results
- `tsc` + targeted tests + `npm test` counts
- Job id, duration, QA status (`completed` | `qa_failed`)
- Contact-sheet observations (readable labels, no frozen tail, board matches storyboard)

## Output package

When the user asks to create a video, deliver:

1. **Algorithm analysis**
2. **Script** (beat list)
3. **Scene-by-scene storyboard** (board state per beat)
4. **Executable animation source** (engine/sim + viz kind wiring, with tests)
5. **Narration + subtitles** (artifacts when music_only; implemented when requested off-spine)
6. **Rendered video** path under `outputs/free/<jobId>/`
7. **Validation report**

## Tests

```powershell
npx tsc --noEmit -p tsconfig.json
npx tsx --test src/direction/algorithmViz.test.ts
npx tsx --test src/layers/simulationEngine/sims.test.ts
npm test
```

New algorithm → regression tests for detection, steps, and board layout. Do not weaken existing tests.

## Additional resources

- Implementation map, kind table, extension checklist: [reference.md](reference.md)
- Free-produce spine: [video/AGENT.md](../../../video/AGENT.md)
- Architecture: [video/SYSTEM_ARCHITECTURE.md](../../../video/SYSTEM_ARCHITECTURE.md)
- Review/re-produce after ship: skill `review-video`
