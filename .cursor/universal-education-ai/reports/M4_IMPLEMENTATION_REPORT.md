# M4 Implementation Report

## Architecture

UEAI (`src/video/`) = production control plane.  
MathBits (`C:/Project/video/server`) = media plane (FFmpeg, algorithm boards, TTS).

Free-produce defaults (**9:16, music_only, 20–25s**) are **unchanged**.

## Files added (UEAI)

| Path | Role |
|------|------|
| `src/video/types.ts` | VideoJob stages, script/storyboard/QC types |
| `src/video/orchestration/orchestrator.ts` | State machine, artifacts, logs |
| `src/video/concept/conceptEngine.ts` | Topic → concept |
| `src/video/research/researchPackage.ts` | M3 package loader |
| `src/video/script/scriptEngine.ts` | Narration segments |
| `src/video/storyboard/storyboardEngine.ts` | Scene timeline |
| `src/video/production/renderDelegate.ts` | Spawn real producer |
| `src/video/quality/qualityReport.ts` | QC aggregation / COMPLETED gate |
| `src/video/pipeline.ts` | End-to-end control pipeline |
| `src/video/index.ts` | Exports |
| `tests/m4.video.test.ts` | Unit/integration (control plane) |
| `reports/M4_*.md` | Audit / impl / test / live / quality |

## Files added/modified (video)

| Path | Role |
|------|------|
| `server/src/knowledge/algorithms/mergeSort.ts` | **Real** merge-sort engine |
| `server/src/knowledge/algorithms/mergeSort.test.ts` | Engine tests |
| `server/src/knowledge/algorithms/registry.ts` | Register merge sort |
| `server/src/direction/algorithmViz.ts` | `merge_sort` kind + VizFrames |
| `server/scripts/m4-educational-merge-sort.mts` | 16:9 + VN voice educational producer |
| `server/scripts/m4-resync-final.mts` | Optional duration resync helper |

## Modules reused

- `renderAlgorithmClipMp4`, lavfi bar boards  
- `AudioIntelligenceEngine` + edge-tts  
- `getFFmpegCommand` / `getFFprobeCommand`  
- M3 `KnowledgeStore` / merge-sort package  
- M1 registry (15 skills intact)

## Skills preserved

All 15 canonical Skills remain in `data/skills.registry.json`. Router / orchestrator unchanged in responsibility; M4 adds video job orchestration alongside.

## Scope held

- No LMS / learner profiles / curriculum  
- No publish / deploy / git push  
- No M5  
- No fake MP4 / fake TTS success  

## Version

UEAI `package.json` → **4.0.0**
