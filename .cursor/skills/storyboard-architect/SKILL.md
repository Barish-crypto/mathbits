---
name: storyboard-architect
description: Expert in storyboard architecture and visual scene planning for educational, scientific, algorithm and technology videos. Converts scripts into production-ready scene structures with composition, camera angles, camera movement, objects, effects, transitions, timing and synchronized narration. Ensures every scene has a clear educational purpose and continuity.
---

# Storyboard Architect

Scope: script → production-ready scenes for `C:/Project/video` (MathBits). Never edit `trade/`. Every scene needs a clear `narrativePurpose`. Never label 2D zoom/pan or 2.5D parallax as 3D. Continuity beats scientific spectacle — board state, props, and notation must carry across scenes. Align anim instructions with real engine/sim state.

Upstream: `educational-scriptwriter` (script/VO).  
Visual exec: `algorithm-animator`, `3d-motion-designer`, domain visualizers.  
Downstream: `algorithm-video-creator` / direction pipeline (`ShotSpec`).  
QA: `review-video`.

Contracts live in `video/server/src/direction/types.ts` (`ShotSpec`, `NarrativePurpose`, `ShotType`, `CameraMovement`, `ProductionMode`, `MotionClass`, `TransitionKind`).

## When to use

1. Convert scripts into scene-by-scene storyboards.
2. Design 2D/3D visual compositions.
3. Specify camera angles and movements.
4. Plan transitions and visual pacing.
5. Allocate scene durations.
6. Synchronize voice-over and visuals.
7. Design algorithm simulation scenes.
8. Create science video storyboards.
9. Generate shot lists and production notes.
10. Design visual hierarchy.
11. Check continuity between scenes.
12. Produce storyboards for automated video production.

## Example

**Input:** Create an 8-scene storyboard for a 60-second Binary Search video, vertical 9:16, minimalist 3D style, with camera movement, step-by-step animation and synchronized narration.

**Expected output:** Visual concept, scene-by-scene storyboard, composition and objects, camera directions, scene durations, animation instructions, corresponding narration, text overlays, transitions, shot list and production instructions.

## Architecture rules

- One educational job per scene (`hook` | `context` | `problem` | `explanation` | `example` | `evidence` | `emphasis` | `transition` | `payoff` | `cta`).
- Sum of `durationSec` = target runtime (±0.5s). Prefer fewer longer sim holds over choppy cuts during compare/swap.
- Visual hierarchy: subject → evidence/HUD → chrome. On 9:16, keep labels in safe margins.
- Production mode honesty:

| Ask | Prefer |
|-----|--------|
| Minimalist “3D” look | `procedural_3d` only if true perspective world; else styled **2D board** + say so |
| MathBits free default | Often **1 continuous `algorithm_viz` board** — storyboard may be beat regions on one shot |
| Multi-shot lesson | Explicit `ShotSpec[]` with transitions |

- Continuity checklist each cut: same demo data, marker colors, topic title treatment, left/right geography of the board.
- Sync: VO line boundaries land on scene or beat boundaries; never mid-compare unless intentional.

## Workflow

```
- [ ] 1. Ingest script — objectives, duration, aspect, language, style
- [ ] 2. Visual concept — look, mode (2D / 2.5D / true_3d), hierarchy
- [ ] 3. Beat → scenes — map spine to narrativePurpose list
- [ ] 4. Duration budget — allocate seconds; protect demo core
- [ ] 5. Per-scene sheet — composition, objects, camera, anim, VO, overlays
- [ ] 6. Transitions — cut types + continuity notes
- [ ] 7. Shot list — production table for automation
- [ ] 8. Continuity pass — fix mismatches before handoff
```

### Binary Search 8-scene / 60s (canonical)

Vertical 9:16. If “minimalist 3D” cannot be true_3d under budget, use clean 2D cells board + subtle camera and **label motionClass honestly**.

Typical purpose arc: `hook` → `context` → `problem` → `explanation` → `example` ×3 (steps) → `payoff`/`cta`.  
Demo must keep lo/mid/hi consistent with Algorithm Engine. Full table: [reference.md](reference.md).

### Automated production mapping

Emit fields the direction layer understands:

- `shotType`, `cameraMovement`, `composition`, `durationSec`, `startSec`
- `narrativePurpose`, `productionMode`, `visualConcept`
- optional `continuityReferences`, transition to next

MathBits single-board path: encode beats as timeline regions / captions on one `algorithm_viz` shot rather than fake 8 unrelated stock clips.

## Output package

1. **Visual concept**  
2. **Scene-by-scene storyboard**  
3. **Composition and objects**  
4. **Camera directions**  
5. **Scene durations**  
6. **Animation instructions**  
7. **Corresponding narration**  
8. **Text overlays**  
9. **Transitions**  
10. **Shot list**  
11. **Production instructions**  

## Additional resources

- Scene card schema, 60s Binary Search board, continuity & pacing: [reference.md](reference.md)
- Types: `video/server/src/direction/types.ts`
- Shot render: `video/server/src/direction/shotRenderer.ts`
