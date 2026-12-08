# Supreme AI Orchestrator — Algorithm video quality (change markers)

Date: 2026-12-09  
Objective: Improve MathBits **algorithm** reel quality by marking **where state changes** on the board.  
`real_vs_mock`: real code + tests + PNG probe; no parallel Cursor Task claim.

## PHASE 0

| Field | Value |
|-------|--------|
| Topic | Algorithm boards (Merge / Bubble / Binary) |
| Deliverable | Clear on-video Δ markers at changed indexes |
| Constraint | Markers from engine evidence only |

## M1 selection

`02 → 03 → 08 → 09 → 10 → 12 → 01 → 15` — lead specialist **03 algorithm-animator**.

## What changed (on the video board)

| Marker | Meaning | Evidence source |
|--------|---------|-----------------|
| Cyan ring around bar/cell | This index changed vs previous frame | `array[i]` diff **or** new highlight focus |
| Label `DOI` above element | Same | Drawn in lavfi |
| Banner `thay doi @ i,j` | Summary of changed indexes | Same |

Applies to:
- Bubble / Merge bar boards (`buildArrayBarsLavfi`)
- Binary / Linear search cells (`buildSearchBoardLavfi`)
- Morph frames carry `changed` via `lerpVizFrame`

## Tasks

| id | skill | status | validation |
|----|-------|--------|------------|
| T-03-annotate | 03 | COMPLETED | `annotateArrayChanges` + engine step wiring |
| T-03-draw | 03 | COMPLETED | DOI ring + label + banner in lavfi |
| T-12-honesty | 12 | COMPLETED | No invented indexes — value/highlight evidence only |
| T-10-probe | 10 | COMPLETED | `data/_viz_probe/change_markers/*.png` |
| T-01-tests | 01 | COMPLETED | algorithmViz.test 24/24 |

## Gates

| Gate | Result |
|------|--------|
| G2 Science | PASS — markers track real engine states |
| G4 Visual | PASS — unit + lavfi contract |
| G6 Media | PARTIAL — PNG probe done; full free-produce MP4 not re-run this wave |

## Files

- `video/server/src/direction/algorithmViz.ts` — `changed`, annotate, draw
- `video/server/src/direction/algorithmViz.test.ts`
- `video/server/scripts/probe-change-markers.mts`
- Probe PNG under `video/server/data/_viz_probe/change_markers/`
