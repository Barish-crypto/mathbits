# M4 Live Video Report — Merge Sort (Vietnamese)

**Job:** `m4-merge-1796753695682`  
**Produced:** 2026-12-08T18:20:40Z  
**Producer:** `C:/Project/video/server/scripts/m4-educational-merge-sort.mts`  
**Mode:** `real_local_render` (not mock)

## Output

| Field | Value |
|-------|-------|
| Path | `C:/Project/video/server/outputs/m4/m4-merge-1796753695682/final.mp4` |
| Size | 2,477,002 bytes |
| SHA-256 | `515bc6e044868e6880b227c03344c3797a34b2802b6ea77712265cec09a3263e` |
| Duration | **65.0 s** (target ~60s; narration-led) |
| Resolution | **1920×1080** (16:9) |
| Video | h264 |
| Audio | aac (narration + bed) |
| Language | vi |
| Subtitles | `subtitles_vi.srt` burned in |

## Production chain (actual)

1. **Research:** M3 package `knowledge.merge_sort.v1` (Wikipedia, MIT 6.006, Harvard CS125) — consulted sources retained.  
2. **Fact check:** Independent merge `[2,4,5]×[0,1,3]` → **4** comparisons (rejects HUD=6).  
3. **Script / storyboard:** Vietnamese narration segments + algorithm scenes.  
4. **Visualization:** `exec-merge-sort-v1` on demo `[38,27,43,3,9,82,10]` → 34 steps → `renderAlgorithmClipMp4` 1920×1080.  
5. **Audio:** edge-tts `vi-VN-HoaiMyNeural` → `voice.mp3` (63.7s) + music bed.  
6. **Compose:** FFmpeg mix + burn-in subtitles → `final.mp4`.  
7. **QC:** ffprobe + 3 frame extracts + blackdetect.

## Frame inspection

| Frame | Path | Observation |
|-------|------|-------------|
| Open | `frames/frame_open.png` | Initial array 38,27,43,3,9,82,10; subtitle VN; O(n log n) badge |
| Mid | `frames/frame_mid.png` | Merge-in-progress state; Vietnamese subtitle about comparing heads |
| End | `frames/frame_end.png` | Sorted `[3,9,10,27,38,43,82]`; complexity narration subtitle |

`black_frames_detected`: **false**

## Scientific

- Engine: `exec-merge-sort-v1`  
- Fixture sorted permutation: pass  
- Independent comparisons: **4** (not 6)  
- Kind detection: `merge_sort` (not selection-sort sim)

## Agents / Skills

- Local deterministic engines + edge-tts + FFmpeg on this host.  
- No fabricated Cursor Task launch claimed for this render.  
- Host-mediated specialist Skills remain available for future enrichment; not required for this acceptance encode.

## Known limitations

- Free MathBits path remains 9:16 `music_only`; this job uses the **additive** M4 educational producer.  
- Narration length drove ~65s (approx 60s target).  
- edge-tts requires network; SAPI is fallback.  
- Subtitle cues used proportional timing when phrase timestamps empty from provider.
