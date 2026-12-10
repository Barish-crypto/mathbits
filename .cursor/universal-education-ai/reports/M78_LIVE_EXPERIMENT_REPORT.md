# M7.8 Live Experiment Report

**Date:** 2026-12-10  
**Evidence File:** `C:/Project/video/server/data/m78_live_experiments_evidence.json`  
**Summary:** **8/8 COMPLETED**, **4/4 real muxed audio+video MP4s produced**, **0 clipping**, **8/8 timeline sync PASS**.

---

## Live Validation Matrix (Measured by FFprobe 9.1 & FFmpeg 9.1 EBU R128)

| Exp | Topic | Delivery / Mix | Provider & Voice | TTS Latency | Mixed Dur | Integrated LUFS | True Peak | Silence Ratio | Sync | Audio SHA256 (16ch) | Real MP4 Output (SHA256 / Bytes) |
|---|---|---|---|---:|---:|---:|---:|---:|---|---|---|
| **A** | Fourier Series | `mathematical_explanation` / `technical_lecture` | `edge_tts` / `en-US-JennyNeural` | 2020 ms | 14.7 s | -16.7 LUFS | -2.0 dBTP | 0.1468 | PASS (0.000s AV drift) | `ad4b5d04ddbbc6e8` | `A_fourier_series/final_with_audio.mp4` (`f8ab6e8183239825` · 404,568 B) |
| **B** | Spacetime Curvature | `scientific_documentary` / `documentary` | `edge_tts` / `en-US-JennyNeural` | 2229 ms | 14.5 s | -16.7 LUFS | -1.6 dBTP | 0.1394 | PASS | `298784a92ee4a85e` | Audio-only (no literal vacuum sound) |
| **C** | Photosynthesis | `neutral_educational` / `educational_standard` | `edge_tts` / `en-US-JennyNeural` | 2346 ms | 18.4 s | -16.5 LUFS | -2.7 dBTP | 0.1454 | PASS (0.000s AV drift) | `df0f3c8cb6aa95f3` | `C_photosynthesis/final_with_audio.mp4` (`fb3c14353ae7b0bf` · 511,043 B) |
| **D** | Neural Network Backpropagation | `technical_lecture` / `technical_lecture` | `edge_tts` / `en-US-JennyNeural` | 2271 ms | 14.7 s | -16.5 LUFS | -1.5 dBTP | 0.1825 | PASS | `abfa403a1c13039b` | Audio-only (3 computational sonification cues) |
| **E** | Molecular Orbitals | `calm_instructional` / `voice_only` (**NO_MUSIC**) | `edge_tts` / `en-US-JennyNeural` | 2283 ms | 18.2 s | -16.4 LUFS | -1.7 dBTP | 0.1465 | PASS | `dfb70304fd36beb8` | Audio-only (deliberate `NO_MUSIC`, Schrödinger/LCAO/Pauli) |
| **F** | Electromagnetic Induction | `experimental_guide` / `educational_standard` | `edge_tts` / `en-US-JennyNeural` | 2254 ms | 18.1 s | -16.3 LUFS | -2.4 dBTP | 0.1499 | PASS (0.000s AV drift) | `6be8d5b7f4a89dd0` | `F_electromagnetic_induction/final_with_audio.mp4` (`7fc9a8df71f964db` · 507,004 B) |
| **G** | Evolution by Natural Selection | `scientific_documentary` / `documentary` | `edge_tts` / `en-US-JennyNeural` | 2913 ms | 17.5 s | -16.7 LUFS | -1.5 dBTP | 0.1547 | PASS | `f34241e2ffdae049` | Audio-only (calm documentary pacing) |
| **H** | Merge Sort | `technical_lecture` / `educational_standard` (+AudioDesc) | `edge_tts` / `en-US-JennyNeural` | 2158 ms | 14.2 s | -16.3 LUFS | -2.1 dBTP | 0.1868 | PASS (0.000s AV drift) | `fffd63585d41a5d0` | `H_merge_sort/final_with_audio.mp4` (`909702e40c210f14` · 390,636 B) |

All 4 MP4 outputs reside under `C:/Project/video/server/data/m78_live_experiments/<code_slug>/final_with_audio.mp4` (`h264` 1280×720 + `aac` 48kHz stereo 192kbps).
