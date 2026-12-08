# Algorithm Video Creator — reference

## Implementation map

| Piece | Path |
|-------|------|
| Free pipeline | `video/server/src/workflows/freeLivePipeline.ts` |
| Kind detect + board encode | `video/server/src/direction/algorithmViz.ts` |
| Simulations | `video/server/src/layers/simulationEngine/sims.ts` |
| Algorithm Engine | `video/server/src/knowledge/algorithms/` (`bubbleSort`, `binarySearch`, `registry`) |
| Direction glue | `video/server/src/direction/pipelineIntegration.ts` |
| Shot encode | `video/server/src/direction/shotRenderer.ts` |
| Brand niches | `video/server/src/content/brands/xamNhungCoTam.ts` |
| Create / Jobs UI | `video/dashboard/src/app/create`, `video/dashboard/src/app/jobs` |
| Agent workflow doc | `video/AGENT.md` |

## AlgorithmVizKind → source

| Kind | Source | Layout |
|------|--------|--------|
| `bubble_sort` | Algorithm Engine | bars |
| `binary_search` | Algorithm Engine | cells |
| `linear_search` | Simulation | cells |
| `sorting` | Simulation | bars |
| `big_o` | Simulation | bars / concept |
| `stack_queue` | Simulation | concept / bars |
| `hash_map` | Simulation | buckets |
| `linked_list` | Simulation | concept / cells |
| `graph` | Simulation | graph (BFS/DFS teaching) |
| `gradient` | Simulation | bars + cursor |
| `recursion` | Simulation | concept |
| `array` | Simulation | bars / cells |
| `generic` | Simulation | concept cells |

Detection: `detectAlgorithmVizKind(topic, nicheId)` — **topic wins**; niche only when topic is empty/generic.

## VizFrame contract (animation source of truth)

Critical fields: `label`, `array`, `highlight`, `dim`, `markers`, `title`, `caption`, `layout`, `buckets`, `algoName`, `complexity`, `status`, `codeLine`, `heights`, `cursorX`, `lossValue`.

Sampling: `vizFrameAt(steps, t01)` + motion profile. Realtime timelines attach to shots; FFmpeg samples at encode time.

Duration helpers: `ALGORITHM_FREE_DURATION_*`, `clampAlgorithmDurationSec`, `preferredAlgorithmDurationSec`.

## Extending a new algorithm (e.g. A* vs Dijkstra)

1. **Engine** — add `knowledge/algorithms/<name>.ts` with deterministic step events (or a `simulate*` in `sims.ts` if discrete teaching demo).
2. **Registry** — wire id + execute in `knowledge/algorithms/registry.ts` when using Algorithm Engine.
3. **Kind** — extend `AlgorithmVizKind` / `SimKind` and `detectAlgorithmVizKind` topic patterns.
4. **Frames** — map steps → `VizFrame` / `SimFrame` (maze cells + G/H/F HUD for A*).
5. **Board** — reuse `graph` / `cells` lavfi/SVG builders or add a dedicated board; keep 9:16 safe margins.
6. **Pipeline** — `framesForTopic` / `denseFramesForKind` / `runSimulation` switch cases.
7. **Tests** — detection, step trace, terminal optimality claims, board layout smoke.
8. **Produce** — restart backend, `produce.ps1`, inspect with job-summary + contact-sheet.

Never claim A*/Dijkstra correctness on a BFS-only graph board.

## Comparison videos

- Prefer **sequential teaching beats** on one board (Algorithm A → Algorithm B → takeaway).
- Dual metrics in HUD (e.g. expansions, path cost) when both runs share the same instance.
- Topic strings that name both algorithms may already map to comparison kinds (e.g. Merge vs Bubble → `sorting`); follow that pattern.

## Audio / narration modes

| Mode | When |
|------|------|
| `music_only` (default) | Free spine TikTok export; epic bed from `server/data/music/` |
| VO + subtitles | Only when user explicitly requests; CharacterDesigner / VoiceEditor stay outside default 9-agent spine |

## QA signals

- Visual score treats `provider === "algorithm_viz"` as intentional single-board (not stock/Ken Burns).
- Rim-light grade / safe-zone skipped for `algorithm_viz` parity with improved boards.
- Inspect `outputs/free/<jobId>/` for manifest, duration trace, cinematic QA JSON, final MP4.
