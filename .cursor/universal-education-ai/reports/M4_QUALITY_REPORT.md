# M4 Quality Report — `m4-merge-1796753695682`

Source QC JSON: `C:/Project/video/server/outputs/m4/m4-merge-1796753695682/qc_report.json`

## Gate statuses

| Dimension | Status |
|-----------|--------|
| TECHNICAL | **TECHNICAL_PASS** |
| VISUAL | **VISUAL_PASS** |
| AUDIO | **AUDIO_PASS** |
| SCIENTIFIC | **SCIENTIFIC_PASS** |

## Technical (ffprobe)

- File exists, non-empty (2.48 MB)  
- Streams: video h264 1920×1080 + audio aac  
- Duration: 65.0 s video / 63.7 s audio  
- Not truncated; movflags +faststart used  

## Visual

- Frames extracted at open / mid / end  
- Content shows Merge Sort board with Vietnamese UI/subtitles  
- End frame shows correctly sorted array  
- blackdetect: no black_start segments  

## Audio

- Voice present (`edge_tts`, HoaiMyNeural)  
- Voice duration 63.7 s  
- Silence ratio ~0.20 (pass)  
- Clipping check max_volume ≈ −2.9 dB (pass)  
- Music bed mixed under voice  

## Scientific

- Real merge-sort engine states (divide / merge_compare / done)  
- Contested claim HUD=6 explicitly rejected (independent=4)  
- Complexity badge O(n log n) consistent with M3 SUPPORTED claim  

## Verdict

**Educational MP4 accepted for M4 live experiment** — technical, visual, audio, and scientific gates pass. A technically valid MP4 alone would not suffice; scientific + inspected frames + real audio were all verified.
