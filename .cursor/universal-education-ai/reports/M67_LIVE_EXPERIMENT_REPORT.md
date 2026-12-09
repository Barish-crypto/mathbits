# M6.7 — Live Experiment Report (4 Fresh Productions)

**Date:** 2026-12-09
**Script:** `C:/Project/video/server/scripts/m67-live-experiments.mts`
**Evidence JSON:** `C:/Project/video/server/outputs/m67_live/m67_live_experiments_summary.json`
**Environment:** Local CPU-only Windows host, free local Edge-TTS (`en-US-JennyNeural`), local FFmpeg H.264+AAC (`$0` paid APIs). Zero reuse of prior experiment MP4s.

## Summary of All 4 Live Experiments

| Exp | Discipline & Topic | Selected Template@Version | Match Tier / Capability | Job ID / M6.4 Artifact ID | MP4 Specs (FFprobe) | Sci QC / Tech QC | Duration / CPU / RAM |
|---|---|---|---|---|---|---|---|
| **A** | **Mathematics:** Fourier series harmonic decomposition | `tpl-math-fourier-signal@1.0.0` | `EXACT_MATCH` / `IMPLEMENTED` | `m6-1796830252073-39d288` / `uart-1796830288366-73aa69ca` | `1080×1920`, `30fps`, `h264+aac`, `48s`, `6,339,985 B` | `PASS` / `PASS` | `36.3s` / `21,219ms` / `114 MB` |
| **B** | **Physics:** Electromagnetic induction Faraday law & Lenz law | `tpl-phys-electromagnetism@1.0.0` | `EXACT_MATCH` / `IMPLEMENTED` | `m6-1796830288522-a3c835` / `uart-1796830327820-793d66d9` | `1080×1920`, `30fps`, `h264+aac`, `48s`, `4,942,547 B` | `PASS` / `PASS` | `39.3s` / `31,813ms` / `214 MB` |
| **C** | **Biology:** Photosynthesis light reactions & Calvin cycle | `tpl-bio-photosynthesis@1.0.0` | `EXACT_MATCH` / `IMPLEMENTED` | `m6-1796830327971-36cecd` / `uart-1796830353327-6a503c28` | `1080×1920`, `30fps`, `h264+aac`, `48s`, `4,299,379 B` | `PASS` / `PASS` | `25.4s` / `11,547ms` / `210 MB` |
| **D** | **Computer Science:** Neural network backpropagation chain rule gradients | `tpl-cs-neural-networks@1.0.0` | `EXACT_MATCH` / `IMPLEMENTED` | `m6-1796830353476-f0ee36` / `uart-1796830381555-d8817806` | `1080×1920`, `30fps`, `h264+aac`, `48s`, `3,492,207 B` | `PASS_WITH_WARNINGS` / `PASS` | `28.2s` / `11,359ms` / `205 MB` |

## Actual Fresh MP4 Paths & SHA-256 Checksums

- **Experiment A (Fourier series):**
  - Path: `C:\Project\video\server\outputs\m67_live\jobs\jobs\m6-1796830252109-6f46ea\work\m45\m43_jobs\m43-1796830252290-e18c3d\final.mp4`
  - SHA-256: `391665d82dcc37986f734656da9b10afd932a36f306bd3f3b7f5f11dff8cb906`
- **Experiment B (Electromagnetic induction):**
  - Path: `C:\Project\video\server\outputs\m67_live\jobs\jobs\m6-1796830288557-30a872\work\m45\m43_jobs\m43-1796830288732-231680\final.mp4`
  - SHA-256: `aeb69b874ae5ba86024b93ade2088f0744c19a83db4cd56ab361119f67db52c4`
- **Experiment C (Photosynthesis):**
  - Path: `C:\Project\video\server\outputs\m67_live\jobs\jobs\m6-1796830328008-c1159d\work\m45\m43_jobs\m43-1796830328186-81947c\final.mp4`
  - SHA-256: `fdeb3743c81782b426455a51e31fc71e5f500edc6956df407be3c7a5da221533`
- **Experiment D (Neural network backpropagation):**
  - Path: `C:\Project\video\server\outputs\m67_live\jobs\jobs\m6-1796830353509-d60faa\work\m45\m43_jobs\m43-1796830353678-37d1c3\final.mp4`
  - SHA-256: `4ef511e5f0189c0f0cbd7bb2a3ae6d16e36ad80849a39dc3abe91b068b12a748`

## Notes

- All 4 experiments selected the exact expected template (`4/4` `EXACT_MATCH`), adapted `scene_count=6`, `narration_wpm=145`, `subtitle_density=compact`, executed through M6.6 Multi-Job Dispatch and M6KnowledgeToVideoOS, registered verified artifacts in M6.4, and recorded `human_review_status: "NOT_VERIFIED"` and `audience_engagement_rate: "UNKNOWN"` honestly.
- Experiment D honestly surfaced `PASS_WITH_WARNINGS` from the independent QA gate rather than masking warnings.
