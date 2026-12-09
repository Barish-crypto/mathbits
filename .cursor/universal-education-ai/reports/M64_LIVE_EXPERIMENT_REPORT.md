# M6.4 Live Isolated Artifact Experiments Report (Phase N)

**Runner Script:** `C:/Project/video/server/scripts/m64-live-experiments.mts`  
**Summary Artifact:** `C:/Project/video/server/outputs/m64_live/m64_live_experiments_summary.json`  
**Isolation:** Strictly isolated under `outputs/m64_live/` — zero original user or production files modified.

| Experiment | Verification Goal | Measured Live Result |
|---|---|---|
| **A — Registration** | Register 8 artifact types (`RESEARCH_DOCUMENT`, `SCRIPT`, `STORYBOARD`, `IMAGE_FRAME`, `AUDIO`, `SUBTITLE`, `FINAL_VIDEO`, `QC_REPORT`) | **8/8 REGISTERED & `VERIFIED`** with real magic-byte MIME, sizes, and SHA256 hashes |
| **B — Integrity** | Match → Tamper isolated copy → Delete isolated copy (`uart-1796826939703-11f28eaf`) | `VERIFIED` (`82743d28600f...`) → `MISMATCH` (`got e73b31d94367`) → `MISSING` (`physical_presence: MISSING`) |
| **C — Versioning** | `v1` → `v2` → `v1` intact → compare → explicit rollback `v3` | `v1RemainedVerified: true`, `content_changed: true` (`+20 B`), rollback `v3` SHA256 matches `v1` (`65aaf843c65a...`) |
| **D — Dependency Graph** | Cycle rejection, missing dep detection, upstream `v2` stale downstream analysis | `cycleRejected: true`, `missingDepDetected: true`, **7/7** downstream dependents flagged stale (`SCRIPT`, `STORYBOARD`, `AUDIO`, `IMAGE_FRAME`, `SUBTITLE`, `FINAL_VIDEO`, `QC_REPORT`) |
| **E — Deduplication** | Identical bytes across `tenant-alice` & `tenant-bob`, refcount, safe cleanup | Shared SHA256 `d9259a401244...`, `refCountWithBoth: 2`, Alice delete left `remaining_blob_refs: 1` (`bobStillVerifiedAfterAliceDelete: true`), Bob delete cleaned blob (`blob_removed: true`, `remaining_blob_refs: 0`) |
| **F — Media Probing** | Real FFprobe + header/subtitle probing on isolated copies of MP4, WAV, PNG, SRT | MP4: `h264`+`aac`, `1080×1920`, `30 fps`, `52 s`, `6,766,748 B`, SHA256 `c3d4b25cea72...`; WAV: `pcm_s16le`, `5 s`, `48,000 Hz`, `480,078 B`; PNG: `1×1 rgba`; SRT: `2` cues, `9 s` |
