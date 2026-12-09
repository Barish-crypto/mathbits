# MathBits music beds

Free-produce default audio is **`music_only`** (no TTS / no voice burn-in).
Product spine: **visualize + animation + epic music**, with music aligned to motion accents.

## Resolve order

1. Local library under this folder (recursive; **Pixabay epic** names score highest).
2. Epidemic Sound MCP (optional; `EPIDEMIC_MUSIC_FIRST=1` to try Epidemic before local).
3. Generated `epic_trend` lavfi bed via FFmpeg.

## Pixabay (free license)

Source search: https://pixabay.com/vi/music/search/epic/

Pixabay has **no official music API** (API covers images/videos only). Tracks are downloaded from the CDN URL on each track page and stored here with attribution in `pixabay/ATTRIBUTION.json`.

Seeded free tracks (Content License — commercial OK):

| File | Title | Author |
|------|-------|--------|
| `pixabay_epic_distant_110409.mp3` | Distant | UNIVERSEHERO |
| `pixabay_epic_dramatic_645581.mp3` | Dramatic Action | AtlasAudio |
| `pixabay_epic_adventure_645072.mp3` | Adventure Epic | AtlasAudio |

Full copies also live under `pixabay/`.

## Project-owned fallback

- `epic_trend_mathbits.mp3` — 30s loopable epic pulse (FFmpeg lavfi)

Regenerate:

```powershell
cd C:\Project\video\server
npx tsx scripts/seed-epic-music.mts
```

Override directory with `FREE_MUSIC_DIR`.

## Motion sync

`musicMotionSync.ts` detects windowed RMS peaks and shifts the bed start so energy hits shot / teaching accents; soft volume punches mark motion hits. Artifact: `music_motion_sync.json` on free jobs.
