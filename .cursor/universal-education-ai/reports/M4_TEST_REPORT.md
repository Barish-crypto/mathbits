# M4 Test Report

## Distinction of test kinds

| Kind | What ran | Result |
|------|----------|--------|
| Unit (UEAI control plane) | `tests/m4.video.test.ts` | 8/8 pass |
| Unit (merge sort engine) | `video/server/.../mergeSort.test.ts` | 4/4 pass |
| Integration (no render) | pipeline `runRender: false` | NEEDS_REVIEW honest (no fake COMPLETED) |
| Actual local render | `m4-educational-merge-sort.mts` | Real MP4 + QC PASS |
| Host Agent execution | Not required for this encode | N/A (not claimed) |
| Regression M3 | `tests/m3.knowledge.test.ts` + acceptance | run with suite |
| Typecheck | `npm run typecheck` (UEAI) | pass |

## Counts (UEAI M4 suite)

- Suites: 5  
- Tests: 8  
- Failures: 0  

## Merge sort engine

- Fixture permutation + sorted output  
- Independent merge comparisons = 4  
- Topic → `merge_sort` kind  
- VizFrame emission  

## Live render acceptance evidence

See `M4_LIVE_VIDEO_REPORT.md` and `M4_QUALITY_REPORT.md`  
MP4: `outputs/m4/m4-merge-1796753695682/final.mp4`
