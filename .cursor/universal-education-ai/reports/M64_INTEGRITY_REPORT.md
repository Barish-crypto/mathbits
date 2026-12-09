# M6.4 Content Integrity Report (Phase D)

**Source:** `C:/Project/video/server/src/m64/integrityAndMedia.ts`, `registry.ts`  
**Tests:** `src/m64/m64.test.ts` + Live Experiment B (`outputs/m64_live/m64_live_experiments_summary.json`)

## Capabilities Verified

- Streaming SHA256 hashing (`computeSha256File`, `computeSha256Buffer`) computed on registration and recomputed live on every `verifyArtifact()` call.
- Magic-byte MIME detection (`detectMimeFromBuffer`, `detectMimeFromFile`): recognizes PNG, JPEG, GIF, WEBP, BMP, MP4/ISO-BMFF, WebM, MP3, WAV, AAC, OGG, FLAC, PDF, SVG, JSON, SRT, VTT, ASS, and rejects PE/ELF executable binaries — verified catching PNG bytes disguised as `fake.txt` as `image/png`.
- All 6 integrity states modeled (`UNVERIFIED`, `VERIFIED`, `MISMATCH`, `MISSING`, `CORRUPTED`, `UNSUPPORTED`).

## Live Experiment B Evidence (`uart-1796826939703-11f28eaf`)

| Step | Observed `integrity_status` | Observed `physical_presence` | Evidence |
|---|---|---|---|
| Clean isolated copy | **`VERIFIED`** | `PRESENT` | SHA256 `82743d28600f97ad497dfc66297a6760936bf71d9ef10bd8024ebc4987e4c53e` matched |
| Tampered isolated copy | **`MISMATCH`** | `PRESENT` | `SHA256 mismatch: expected 82743d28600f, got e73b31d94367` |
| Deleted isolated copy | **`MISSING`** | `MISSING` | Physical file absence detected cleanly; zero original files touched |
