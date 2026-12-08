# Video Rendering Engineer — reference

## Implementation map

| Stage | Path |
|-------|------|
| Shot compose / encode | `video/server/src/direction/shotRenderer.ts` |
| Algorithm realtime board | `video/server/src/direction/algorithmViz.ts` |
| True-3D frames | `video/server/src/virtualProduction/renderTrue3d.ts` |
| PPM → MP4 | `video/server/src/virtualProduction/framesToMp4.ts` |
| Hardware probe | `video/server/src/virtualProduction/hardwareCaps.ts` |
| Pipeline glue | `video/server/src/direction/pipelineIntegration.ts` |
| Free-produce jobs | `video/server/src/workflows/freeLivePipeline.ts` |
| Music bed | `video/server/src/audio/musicLibrary.ts` |
| Duration / VO integrity | `video/server/src/pipeline/durationIntegrity.ts` |
| QA | `video/server/src/direction/cinematicQa.ts`, `visual/visualScore.ts` |
| FFmpeg binary | `video/server/src/utils/platform.ts` → `getFFmpegCommand` |

## Intermediate encode (shotRenderer)

```text
libx264:  -c:v libx264 -preset veryfast -crf 18 …
h264_nvenc: -c:v h264_nvenc -preset p4 -tune hq -rc vbr -cq 19 -b:v 0 …
```

`resolveIntermediateEncoder`: `DIRECTED_INTERMEDIATE_ENCODER=auto|libx264|h264_nvenc`. Probe NVENC with a tiny lavfi encode before trusting it.

Final delivery: H.264 + AAC, `yuv420p`, `+faststart`.

## GTX 1660 — example render plan (60s A* 9:16)

```yaml
target:
  aspect: "9:16"
  size: [1080, 1920]
  fps: 30
  durationSec: 60
  audio: [vo, music_bed, subs_sidecar_or_burn]
host:
  gpu: "GTX 1660"
  note: "NVENC for encode; true-3D offline raster remains CPU unless upgraded"
strategy:
  preview: { renderScale: 0.5, size: [540, 960], fps: 24, durationCap: 8 }
  finals:
    plates: procedural_3d_or_hybrid + algorithm overlays if any
    intermediateEncoder: h264_nvenc  # fallback libx264
    finalEncoder: libx264_or_nvenc
    crf_or_cq: ~18–20
  sync:
    master: video_timeline
    vo: align to beat sheet; validate duration_trace
    subs: cue on beat boundaries; ≤2 lines burned
thumbs:
  - contact_sheet via review-video contact-sheet.ps1
  - poster at t=1.0s and payoff beat
validate:
  - ffprobe: w/h/fps/duration/audio streams
  - cinematic_qa.json gates
  - no frozen tail / A-V drift
```

VP `probeVpHardware` conservative offline caps (CPU raster) may be **below** 1080×1920 / 60s — plan multi-pass: chunk shots, or board-first 2D for science + short true_3d inserts.

## Frame scheduling

| Source | Scheduler |
|--------|-----------|
| `algorithm_viz` | `vizFrameAt(steps, t01)` at encode fps |
| `procedural_3d` | `worldAt(scene, timeSec, camera)` → PPM/buffer → encode |
| Still 2D/2.5D | virtualCamera path over duration |
| Concat | shot `startSec`/`durationSec`; transition filters |

Never pass NaN fps (`clampVpEncodeFps`).

## Aspect / filter tips

- Scale + pad/crop to exact WxH before concat.
- Safe-zone drawboxes exist for social UI; MathBits may skip rim/safe on `algorithm_viz` for parity — do not reintroduce blindly.
- Transitions: prefer hard cuts between sim-critical frames.

## Audio graph (conceptual)

```text
[VO]───volume──┐
               ├─amix/sidechain──► aout
[music]─loudnorm/vol─┘
```

`music_only`: epic bed only (`filter_complex` bed path). Declare mode in the render report.

## Batch / async jobs

- Free-produce: API job → `outputs/free/<jobId>/`.
- One workDir per job; cache keys on shot content hash.
- Daily quota 409: stop; do not silently raise limits.
- Restart backend after code changes before re-render.

## Recovery matrix

| Symptom | Action |
|---------|--------|
| NVENC init fail | libx264 fallback |
| Undecodable asset | skip loop; fix asset; rebuild plate |
| Duration mismatch | durationIntegrity / VO trim plan |
| qa_failed | keep MP4; read findings; fix cause; re-encode |
| OOM on 3D | lower renderScale / mesh count / chunk duration |

## Quality validation checklist

- [ ] ffprobe: 1080x1920 (or declared), fps, duration ≈ plan  
- [ ] Audio stream present when required; VO not clipped mid-word  
- [ ] Subs readable / not colliding with HUD  
- [ ] motionClass matches productionMode  
- [ ] cinematic QA + visual score  
- [ ] Thumbnail/contact sheet reviewed  

## WebGL / WebGPU / WebCodecs

In-browser preview (Canvas/WebGL) is allowed for interactive labs; **offline finals** in this repo go through FFmpeg (+ CPU true3d). Do not claim WebGPU finals unless a measured path exists. WebCodecs = future/preview only until wired and tested.
