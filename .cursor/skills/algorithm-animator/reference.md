# Algorithm Animator — reference

## Implementation map

| Piece | Path |
|-------|------|
| Motion + boards | `video/server/src/direction/algorithmViz.ts` |
| Discrete sims | `video/server/src/layers/simulationEngine/sims.ts` |
| Algorithm engines | `video/server/src/knowledge/algorithms/` |
| Realtime encode | `video/server/src/direction/shotRenderer.ts` |
| Pipeline glue | `video/server/src/direction/pipelineIntegration.ts` |

## VizFrame fields (visual contract)

| Field | Role |
|-------|------|
| `label` | Discrete teaching event id |
| `array` / `heights` | Values vs continuous bar morph |
| `highlight` / `dim` | Active vs inactive indexes |
| `markers` | Pointers (`lo`/`mid`/`hi`/`target`, or pivot/`i`/`j`) |
| `layout` | `bars` \| `cells` \| `buckets` \| `graph` |
| `buckets` | Hash-map table |
| `title` / `caption` / `status` | On-board copy |
| `algoName` / `complexity` | HUD chrome |
| `codeLine` | 1-based editor highlight |
| `cursorX` / `lossValue` | Continuous ML/math cursors |

Sampling: `vizFrameAt(steps, t01)` lerps continuous fields; discrete indexes follow step boundaries via motion profile.

## Shared animation clock

Interactive and export must share one sampler:

```text
steps = buildSteps(input)
frame(t) = vizFrameAt(steps, clamp01(t))

Play:  t += speed * dt / durationSec
Next:  t = boundaryAfter(t)
Prev:  t = boundaryBefore(t)
Reset: t = 0
```

Step boundaries = normalized cumulative weights from `stepPacingWeight` (or equal spacing if uniform).

## Sorting animation checklist (Quick Sort example)

Demo input: `[8, 3, 5, 1, 9, 2, 7]`

1. Seed/pivot policy visible in HUD (e.g. last element / median-of-three).
2. Steps include pivot select, partition compares/swaps, bound updates, recursive subarrays (or explicit stack), done.
3. Highlights: pivot one color; `i`/`j` another; out-of-bound dimmed.
4. Tests: final `[1,2,3,5,7,8,9]`; every swap matches partition rule; no invented mid-states.
5. Kind wiring: prefer dedicated quick-sort path under `sorting` or new kind — never silent bubble fallback.

## Graph / ML / physics notes

- **Graphs:** nodes/edges as first-class state; animate frontier, not only array bars.
- **Trees / lists / stacks / queues:** show structure pointers (head/tail/top/child links), not only flattened values.
- **Neural / ML:** use continuous fields (`cursorX`, `lossValue`) for gradients; label simplifications.
- **Particles / vectors:** keep deterministic seeds; document forces/integrators.

## Extending a new animation

1. Deterministic step builder (+ fixture input)
2. Map → `VizFrame` / `SimFrame`
3. Board draw path (reuse lavfi/SVG builders when possible)
4. `detectAlgorithmVizKind` + `runSimulation` / engine registry
5. Unit tests for trace + optional encode smoke
6. Optional interactive clock binding to `vizFrameAt`

## Export defaults

| Target | Notes |
|--------|------|
| TikTok free-produce | 9:16, 20–25s, `music_only`, single board realtime |
| Smooth scrub / lab | Prefer `ALGO_MOTION_FPS_SMOOTH` (24) mentally; encode uses pipeline FPS |
| Controls-only lab | No MP4 required; still ship tests + step JSON |

## Correctness test pattern

```typescript
it("quick sort demo trace partitions correctly", () => {
  const steps = quickSortSteps([8, 3, 5, 1, 9, 2, 7]);
  assert.deepEqual(steps.at(-1)?.array, [1, 2, 3, 5, 7, 8, 9]);
  // assert pivot/highlight invariants on key labels
});
```
