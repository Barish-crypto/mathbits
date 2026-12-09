# Orchestrator — Pixabay epic music + music_only motion sync

**Date:** 2026-12-09  
**Scope:** `C:/Project/video` (MathBits). No `trade/`. No commit/push (user rule).

## Intent

- Source free epic music from https://pixabay.com/vi/music/search/epic/
- Future videos: **visualize + animation + music only** (no voice)
- Music must align with animation / shot motion

## Skills

| Skill | Role |
|-------|------|
| supreme-ai-orchestrator | Coordinate |
| audio-narration-engineer | Music library, music_only, motion sync |
| video-rendering-engineer | Pipeline mux path (freeLivePipeline) |

## Delivered

### Local Pixabay library

Downloaded under `server/data/music/` (+ `pixabay/` originals + `ATTRIBUTION.json`):

| Track | Author | Approx duration |
|-------|--------|-----------------|
| Distant | UNIVERSEHERO | ~79s |
| Dramatic Action | AtlasAudio | ~121s |
| Adventure Epic | AtlasAudio | ~115s |

**Honesty:** Pixabay API does **not** expose music (images/videos only). Files came from public CDN download URLs on track pages. License: Pixabay Content License (commercial OK).

### Product wiring

- Default remains `music_only` (`FREE_AUDIO_MODE`)
- Resolve order: **local Pixabay/epic → Epidemic MCP → lavfi** (`EPIDEMIC_MUSIC_FIRST=1` restores Epidemic-first)
- Recursive `listLocalMusicFiles` (skips `epidemic/` cache)
- Attribution provider `pixabay` with `commercialUse=true` when catalog/filename matches

### Music ↔ motion sync

`server/src/audio/musicMotionSync.ts`:

- Accents from shot durations (+ mid-shot / teaching pulse fallback)
- Windowed RMS peak detect via FFmpeg `astats`
- Best start offset so peaks land on accents
- Soft volume punches on accents
- Wired into `freeLivePipeline` for `music_only` → `bed_motion_synced.mp3` + `music_motion_sync.json`

### Docs / UI

- `data/music/README.md`, `KNOWN_LIMITATIONS.md`, `PROJECT_STATUS.md`
- Settings copy: Pixabay local first

## Verification

- `npx tsx --test src/audio/musicMotionSync.test.ts src/audio/audio.test.ts` → **43 pass**
- Dashboard `uiLocale` + `epidemicMusicUi` tests → **9 pass**
- Live resolve with `EPIDEMIC_MUSIC=0` picks Pixabay epic bed

## Limitations

- Not full DJ beat-grid / ML onset detection
- AtlasAudio tracks may be Content ID registered on YouTube (Pixabay page shows Shield) — license still free; claims risk is platform-side
- No new produce job run in this pass (library + sync unit-verified)

## real_vs_mock

| Item | Mode |
|------|------|
| Pixabay downloads | **real** CDN files on disk |
| Motion sync peaks | **real** FFmpeg RMS (falls back to accent grid if probe empty) |
| Cursor multi-agent Task fan-out | **not used** (sequential host) |
