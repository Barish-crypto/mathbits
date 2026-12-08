---
name: algorithm-animator
description: Expert in designing and developing scientifically accurate algorithm animations. Converts algorithm logic, formulas, data and execution steps into interactive 2D/3D visual simulations and educational motion graphics.
---

# Algorithm Animator

Scope: animation design + executable simulation visuals in `C:/Project/video` (MathBits). Never edit `trade/`. Never invent algorithm step states — derive frames from Algorithm Engine or Simulation Engine (or new deterministic runners with tests). Never call 2D zoom/pan "3D". Prefer continuous `state = f(t)` over prebaked filmstrips.

Upstream: `algorithm-researcher` (sourced steps / animation-ready JSON).  
Downstream export: `algorithm-video-creator` / free-produce MP4.  
Review after ship: `review-video`.

## When to use

1. Animate sorting algorithms.
2. Simulate searching algorithms.
3. Visualize graph and network algorithms.
4. Animate trees, stacks, queues and linked lists.
5. Visualize neural networks and machine learning.
6. Simulate mathematical and physical algorithms.
7. Animate particles, nodes, edges and vectors.
8. Build Play, Pause, Next, Previous and Reset controls.
9. Provide adjustable simulation speed.
10. Synchronize animation with narration and video timelines.
11. Export animations as high-quality videos.
12. Build interactive educational simulations.

## Example

**Input:** Create a Quick Sort animation for [8, 3, 5, 1, 9, 2, 7], showing pivot selection, partitioning and swaps.

**Expected output:** Simulation design, state transitions, smooth animation, internal state visualization, highlighted operations, interactive controls, synchronized timeline, reusable source code and correctness tests.

## Motion model (MathBits)

Board state is a function of time:

```
steps[] → vizFrameAt(steps, t01) → lerp between discrete teaching steps → board (SVG/lavfi) → MP4 or interactive clock
```

Key APIs in `video/server/src/direction/algorithmViz.ts`:

- `detectAlgorithmVizKind` / `framesForTopic` / `denseFramesForKind`
- `vizFrameAt`, `lerpVizFrame`, `expandMotionFrames`
- `writeAlgorithmTimeline` / realtime encode via `shotRenderer`
- Layouts: `bars` · `cells` · `buckets` · `graph` (+ concept cells)

Sims: `video/server/src/layers/simulationEngine/sims.ts`.  
Engines: `video/server/src/knowledge/algorithms/`.

Details: [reference.md](reference.md).

## Workflow

```
- [ ] 1. Design — metaphor, layout, HUD, highlight vocabulary
- [ ] 2. States — discrete teaching steps from real execution (fixed demo input)
- [ ] 3. Transitions — lerp / morph rules; pacing weights per label
- [ ] 4. Controls — Play / Pause / Next / Previous / Reset + speed
- [ ] 5. Sync — map steps to timeline t∈[0,1] (and VO/SRT cues if requested)
- [ ] 6. Implement — engine/sim + board renderer; reusable pure functions
- [ ] 7. Test — step correctness + visual contract tests
- [ ] 8. Export — free-produce / timeline encode when video is requested
```

### 1–3. Simulation design

For the requested input (e.g. Quick Sort on `[8,3,5,1,9,2,7]`):

1. Run a **deterministic** partition/swap trace (no random pivot unless seeded and shown).
2. Emit labeled steps: `init` · `choose_pivot` · `compare` · `swap` · `partition_done` · `recurse` · `done` (adapt per algorithm).
3. Each step exposes internal state viewers need: pivot index, `i`/`j`, partition bounds, highlights, optional code line.
4. Smooth motion: interpolate bar heights / node positions between steps; **labels and discrete indexes snap** at step boundaries unless a documented continuous field exists (`heights`, `cursorX`).

If kind missing (e.g. quick_sort-specific board): extend sim/engine first — do not fake Quick Sort with Bubble Sort bars.

### 4. Interactive controls

Control contract (interactive lab or future UI):

| Control | Behavior |
|---------|----------|
| Play | Advance `t` by `speed * dt` |
| Pause | Freeze `t` |
| Next | Jump to next discrete step boundary |
| Previous | Jump to previous step boundary |
| Reset | `t = 0`, clear derived HUD |
| Speed | Multiplier on `dt` (e.g. 0.25×–4×) |

Clock must call the **same** `vizFrameAt(steps, t)` used for video export so interactive and rendered output cannot diverge.

### 5. Synchronization

- Video timeline: normalize step pacing with `stepPacingWeight` / duration helpers (`ALGORITHM_FREE_DURATION_*`).
- Narration/SRT (off music_only spine): cue at step boundaries; do not desync by editing only the SRT.
- Default MathBits free export remains **music_only** single board 20–25s; still design sync metadata when the user asks for VO.

### 6–7. Code and tests

- Prefer pure step builders + pure `f(t)` sampling (easy to unit test).
- Tests must lock: final array/order, pivot/partition invariants, highlight indexes, step labels for the demo input.
- Add detection tests if wiring a new `AlgorithmVizKind`.
- Run:

```powershell
npx tsc --noEmit -p tsconfig.json
npx tsx --test src/direction/algorithmViz.test.ts
npx tsx --test src/layers/simulationEngine/sims.test.ts
npm test
```

### 8. Export

Reuse review-video scripts when producing MP4:

- `.cursor/skills/review-video/scripts/restart-backend.ps1`
- `.cursor/skills/review-video/scripts/produce.ps1 -Topic "<topic>"`
- contact-sheet / job-summary for frame evidence

## Output package

1. **Simulation design** — layout, HUD, highlight language  
2. **State transitions** — labeled step list for the concrete input  
3. **Smooth animation** — lerp/morph notes + `f(t)` sampling  
4. **Internal state visualization** — what overlays show (pivot, bounds, scores, …)  
5. **Highlighted operations** — per-step emphasis rules  
6. **Interactive controls** — wiring to the shared clock  
7. **Synchronized timeline** — step → `t01` / cues  
8. **Reusable source code** — engine/sim + board functions  
9. **Correctness tests** — assertions on the demo trace  

## Additional resources

- Frame fields, control clock, extension checklist: [reference.md](reference.md)
- Free spine: [video/AGENT.md](../../../video/AGENT.md)
- Research package format: skill `algorithm-researcher`
