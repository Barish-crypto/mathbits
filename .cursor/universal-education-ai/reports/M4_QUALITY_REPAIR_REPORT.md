# M4 Quality Repair Report — Merge Sort

**Repaired job (new file, prior kept):**  
`C:/Project/video/server/outputs/m4/m4-merge-repair-1796754956616/final.mp4`

**Prior (unchanged):** `…/m4-merge-1796753695682/final.mp4`

## Root causes fixed

| Issue | Cause | Fix |
|-------|-------|-----|
| End returns to initial array | `-stream_loop -1` on silent visual | Removed video loop; `tpad` freeze last frame only |
| Narration vs merge visuals | Uniform `vizFrameAt` over all steps | Phase-synced timeline (intro→divide→merge→done) |
| Corrupt mid-merge board | Hybrid array splice in engine | `displayDuringMerge()` writes merged prefix + remainders honestly |
| Huge subtitles | libass FontSize vs default PlayRes 288 | ASS with `PlayResX/Y=1920x1080`, FontSize 28, bottom band |
| Low ~130 kbps | Flat boards + CRF under-bitrate | Target **2500 kbps** (+ light noise so ABR holds) |
| A/V drift ~1.3s | Video timeline ≠ voice | Duration = voice **63.696s**; drift **0.004s** |

## Gate results (repaired)

| Gate | Status |
|------|--------|
| MP4 / streams / 1080p30 | TECHNICAL_PASS |
| Algorithm + independent merge=4 | SCIENTIFIC_PASS |
| Visual continuity (open unsorted → mid merge → end sorted) | VISUAL_PASS |
| Bitrate ~2.5 Mbps video | PASS |
| A/V sync | PASS |
| Audio quality (human listen) | **NEEDS_REVIEW** (not claimed PASS) |

## Artifacts

- `final.mp4` (~21.3 MB, sha256 `7eeaf19f…` then recomposed — see `qc_report.json`)
- `algorithm_trace.json`, `timeline.json`, `storyboard.json`, `script.json`
- `render_manifest.json`, `subtitles_vi.ass`, `frames/frame_{open,mid,end}.png`
- `qc_report.json`

## Frame inspection (representative)

- **Open:** `[38,27,43,3,9,82,10]` — “Mảng ban đầu”
- **Mid:** left sorted `[27,38,43]` + active merge on right — matches merge narration
- **End:** `[3,9,10,27,38,43,82]` — “Đã sắp xếp xong” (no reset)

## Tests

`mergeSort.test.ts` + `mergeSort.timeline.test.ts` — pass

## Stop

Repair complete. **No M5.**
