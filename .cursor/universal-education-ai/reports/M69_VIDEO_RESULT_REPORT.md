# M6.9 — Upgraded Video Result Experience Report (Phase K)

## Implementation
Integrated into Tab 1 of `dashboard/src/components/M69UnifiedJobDetail.tsx` backed by `videoResult` from `GET /api/v1/jobs/:id` and streamed binary endpoints `GET /api/v1/jobs/:id/video` & `GET /api/v1/jobs/:id/download`.

## Displayed Fields & Honesty Guarantees
- **Physical Integrity Gate**: `<video>` player and Download button ONLY unlock when `videoResult.available === true` (requiring physical MP4 file on disk + SHA256 integrity verified + user authorization).
- **Full Media Metadata**: Resolution (`1080x1920`), FPS (`30`), Duration (`30.00s`), Video Codec (`h264`), Audio Codec & Sample Rate (`aac`, `48000Hz`), Video/Audio Bitrates, Subtitle availability/format/cue count, FFprobe source, file size, and full SHA256 digest.
- **Strictly Separated 4-Axis Verification Matrix**:
  1. `REGISTERED` (M6.4 registry entry exists)
  2. `INTEGRITY_VERIFIED` (physical SHA256 matches content hash)
  3. `SCIENTIFICALLY_VALIDATED` (`VERIFIED | PARTIAL | BLOCKED | NOT_VERIFIED` — driven strictly by M6.5/M4 evidence engine)
  4. `HUMAN_APPROVED` (`APPROVED | REJECTED | NOT_REVIEWED` — explicitly stays `NOT_REVIEWED` until a human reviews!)
- **Honest QC Reporting**: In all 3 live E2E runs, Technical QC honestly displayed `PARTIAL` (with exact soft bitrate / freeze warnings) alongside `SCIENTIFICALLY_VERIFIED` and `NOT_REVIEWED` human status — zero fabricated `PASS` badges.
- **Provenance & History**: Displays source references, claim-to-scene timecode mappings, artifact versions, and production audit history.
