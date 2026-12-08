# MathBits music beds

Free-produce default audio is **`music_only`** (no TTS).

1. Prefer any `.mp3` / `.wav` / `.m4a` / `.ogg` in this folder (names with `epic` / `trend` / `cinematic` score higher).
2. Else generate an `epic_trend` lavfi bed via FFmpeg.

Seeded project-owned bed:

- `epic_trend_mathbits.mp3` — 30s loopable epic pulse (FFmpeg lavfi, commercial-safe for this product)

Regenerate:

```powershell
cd C:\Project\video\server
npx tsx scripts/seed-epic-music.mts
```

Override directory with `FREE_MUSIC_DIR`.
