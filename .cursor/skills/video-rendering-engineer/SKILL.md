---
name: video-rendering-engineer
description: Expert in designing, developing and optimizing automated video rendering systems. Converts storyboards, animations, images, audio, subtitles and media assets into finished videos. Specializes in FFmpeg, WebGL, WebGPU, Canvas, WebCodecs, compositing, encoding, frame scheduling and rendering pipelines.
---

# Video Rendering Engineer

Scope: automated render pipelines for `C:/Project/video` (MathBits). Never edit `trade/`. Never invent encoder capabilities — probe FFmpeg/`h264_nvenc` before claiming GPU encode. Never label Ken Burns / 2.5D as true 3D. Prefer deterministic frame clocks shared with animators. Do not weaken QA gates to “pass” a bad encode.

Upstream: `storyboard-architect`, domain animators, `3d-motion-designer`, `educational-scriptwriter`.  
Product path: `algorithm-video-creator` / free-produce.  
Inspect: `review-video`.

Core stack: FFmpeg (`getFFmpegCommand`), `direction/shotRenderer.ts`, `direction/algorithmViz.ts` (realtime board), `virtualProduction/renderTrue3d.ts` + `framesToMp4.ts`, audio mux (`musicLibrary`, VO when enabled), cinematic QA.

## When to use

1. Build automated video rendering pipelines.
2. Combine animated scenes into videos.
3. Manage timelines and frame synchronization.
4. Render 2D/3D videos.
5. Integrate FFmpeg for media processing.
6. Create transitions and post-processing effects.
7. Synchronize voice-over and subtitles.
8. Support 9:16, 16:9 and 1:1 formats.
9. Support multiple resolutions and frame rates.
10. Optimize encoding and file sizes.
11. Batch rendering and asynchronous jobs.
12. Recover failed rendering jobs.
13. Generate thumbnails and previews.
14. Validate final video quality.

## Example

**Input:** Render a 60-second A* educational video at 9:16, 1080x1920, 30 FPS, combining 3D animation, voice-over, subtitles and background music. Optimize for a GTX 1660 desktop.

**Expected output:** Render plan, timeline, scene composition, frame rate and resolution configuration, media pipeline, encoding settings, finished MP4, synchronized subtitles, thumbnails, render report and output quality validation.

## Pipeline (MathBits)

```
storyboard / beats → per-shot plates (algorithm_viz | procedural_3d | 2d/2.5d)
  → intermediate encode (libx264 | h264_nvenc)
  → concat / transitions / grade (skip harmful grades on algorithm_viz when required)
  → audio (music_only default | VO + bed)
  → burn/side-car subs if requested
  → final H.264 MP4 + AAC → QA → thumbnails
```

Defaults for free TikTok spine: **1080×1920**, **30 FPS**, ~**20–25s**, **`music_only`**. Longer VO lessons leave that spine explicitly.

## Hardware honesty (GTX 1660 class)

- **Offline true-3D raster** in MathBits VP is **CPU software** (`hardwareCaps`: `gpuOffline: "unimplemented"`). GTX 1660 helps **NVENC intermediate/final encode** when probe passes — not Magento-style GPU path tracing.
- Set `VP_GPU_NAME` / `VP_GPU_VRAM_MIB` when documenting the host; do not assume VRAM.
- `DIRECTED_INTERMEDIATE_ENCODER=auto|libx264|h264_nvenc` — auto falls back to libx264 if NVENC probe fails.
- For heavy procedural_3d: lower `renderScale`, preview caps from `probeVpHardware`, then final pass at target res.
- Shot encode: NVENC fail → retry libx264 (see `shotRenderer`).

Details: [reference.md](reference.md).

## Workflow

```
- [ ] 1. Render plan — aspect, res, fps, duration, audio mode, host caps
- [ ] 2. Timeline — shot/beat list with frame ranges (t × fps)
- [ ] 3. Compose — productionMode per shot; asset paths
- [ ] 4. Schedule frames — realtime f(t) vs prebaked PPM sequence
- [ ] 5. Encode settings — intermediate + final; pixel format yuv420p
- [ ] 6. Audio / subs — sync to timeline; music duck under VO if both
- [ ] 7. Job run — async free-produce or batch; idempotent workDirs
- [ ] 8. Recover — classify fail (missing asset, ffmpeg, QA); retry safely
- [ ] 9. Thumbs / preview — contact sheet + poster
- [ ] 10. Validate — ffprobe duration, A/V sync, cinematic QA, visual score
```

### Formats

| Aspect | Common res | Use |
|--------|------------|-----|
| 9:16 | 1080×1920 | TikTok / Shorts / MathBits default |
| 16:9 | 1920×1080 | Long-form / YT |
| 1:1 | 1080×1080 | Feed experiments |

Always set `-pix_fmt yuv420p` and `+faststart` for web MP4.

### Sync rules

- Video clock is master; VO trimmed/padded to picture, not the reverse without a duration plan.
- Subtitles: max 2 lines on 9:16; cues on beat boundaries (`educational-scriptwriter` / subtitle timing modules).
- `algorithm_viz`: sample `vizFrameAt` at encode time — do not desync by re-timing a filmstrip separately.

### Failure recovery

- Missing undecodable still: fail fast (avoid infinite `-loop 1`).
- NVENC error: fall back libx264.
- `qa_failed`: keep MP4 for inspection; report gates — do not delete silently.
- Resume: reuse cached shot hashes when inputs unchanged; new workDir on poisoned state.

## Output package

1. **Render plan**  
2. **Timeline** (shots/beats → frames)  
3. **Scene composition** notes  
4. **FPS / resolution configuration**  
5. **Media pipeline** diagram / steps  
6. **Encoding settings** (intermediate + final)  
7. **Finished MP4** path  
8. **Synchronized subtitles** (file or burned — declare which)  
9. **Thumbnails** / contact sheet  
10. **Render report** (times, encoder used, fallbacks)  
11. **Output quality validation** (ffprobe + QA JSON)  

## Tests

```powershell
npx tsx --test src/direction/shotRenderer.test.ts
npx tsx --test src/virtualProduction/framesToMp4.clamp.test.ts
npx tsx --test src/virtualProduction/virtualProduction.test.ts
npm test
```

## Additional resources

- Encoder args, GTX 1660 plan, QA checklist: [reference.md](reference.md)
- Free spine: [video/AGENT.md](../../../video/AGENT.md)
