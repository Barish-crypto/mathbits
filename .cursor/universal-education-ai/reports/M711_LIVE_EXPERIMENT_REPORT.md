# M7.11 — Live End-to-End One-Click Experiment Report (6 Topics -> 6 Real MP4s)
**Date:** 2026-12-10  
**Evidence JSON:** `C:\Project\video\server\data\m711_live_experiments_evidence.json`  
**Runner:** `C:\Project\video\server\scripts\m711-live-experiments.mts`  
**Entry Point Tested:** Canonical `POST /api/v1/jobs` (`production_mode: "full_video"`) -> M6.7.1 -> M7.10 -> M6.2 -> M4 -> M6.4 -> M6.5 -> M7.9.

## 1. Summary
- **Completed Real End-to-End MP4s:** **6 / 6** across **5 distinct domains** (`mathematics`, `physics`, `biology`, `computer_science`, `chemistry`) — exceeds the 3-domain acceptance target.
- **Real Audio & Subtitles:** Every video synthesized live `edge-tts` (`en-US-JennyNeural`, `231 KB`–`405 KB` voice tracks, AAC `48 kHz`) and generated `13`–`20` synchronized subtitle cues.
- **M6.4 Artifacts Registered:** `15` verified artifacts per job (including `final_video_mp4`, `m710_production_intelligence_plan`, `m79_educational_quality_report`).
- **M7.9 Live Bounded Repair:** On 5 of 6 live runs (`#2`–`#6`), M7.9 initially detected `MISSING_ESSENTIAL_LEARNING_OBJECTIVE` (`BLOCKED`), executed bounded repair, re-evaluated, and upgraded cleanly (`APPROVED` on `#3` & `#5`; `APPROVED_WITH_WARNINGS` on `#2`, `#4`, `#6`).

## 2. Complete 6-Topic Live Evidence Table (FFprobe + SHA256 + Inspected Frames)
| # | Topic | Domain / Concept | Template | MP4 Size / Duration / Codec / Res | SHA256 | Subtitles | M7.9 Before -> After | Elapsed |
|---|---|---|---|---|---|---|---|---|
| **1** | Fourier Series and Signal Reconstruction | `mathematics` / `fourier_series` | `tpl-math-fourier-signal` | `922,660 B` · `24s` · H.264+AAC 48kHz · `1080×1920` 30fps | `8a456886aa2426ad64379a7fafa09812b13d303e92baef1b1a5ca7a87054f14a` | `16` | `APPROVED_WITH_WARNINGS` -> `APPROVED_WITH_WARNINGS` | `20,176 ms` |
| **2** | Electromagnetic Induction | `physics` / `electromagnetic_induction` | `tpl-phys-electromagnetism` | `1,071,519 B` · `24s` · H.264+AAC 48kHz · `1080×1920` 30fps | `54ed4b4dccb59b4f2598578445728252c10b53cb1850ca7dfdf8831492ed1430` | `17` | `BLOCKED` -> `APPROVED_WITH_WARNINGS` | `19,597 ms` |
| **3** | Photosynthesis | `biology` / `photosynthesis` | `tpl-bio-photosynthesis` | `992,778 B` · `24s` · H.264+AAC 48kHz · `1080×1920` 30fps | `3be2a262b61dcf4acf01640f8a7290673c42b0d3d96fa0a4f9c5c069c3151203` | `20` | `BLOCKED` -> `APPROVED` | `18,098 ms` |
| **4** | Neural Network Backpropagation | `computer_science` / `neural_learning` | `tpl-cs-neural-networks` | `896,138 B` · `24s` · H.264+AAC 48kHz · `1080×1920` 30fps | `b0631d6c3e1919e931acd81b51dcfe1615ac363179cde6945bb5907d50efd6db` | `18` | `BLOCKED` -> `APPROVED_WITH_WARNINGS` | `17,739 ms` |
| **5** | Molecular Orbitals and Chemical Bonding | `chemistry` / `chemical_bond` | `tpl-chem-chemical-bonding` | `834,047 B` · `24s` · H.264+AAC 48kHz · `1080×1920` 30fps | `87bbd1893a7c66a19e2835ec03df5522b11f149fd8edce8b3b18ad7401a12595` | `14` | `BLOCKED` -> `APPROVED` | `18,829 ms` |
| **6** | Merge Sort Algorithm Visualization | `computer_science` / `algorithms_delegate` | `tpl-cs-sorting-algorithms` | `882,917 B` · `24s` · H.264+AAC 48kHz · `1080×1920` 30fps | `6ec71995d7b6e82c38fa4bc1efe1021284e1356b22faa7f0b4c957ba3a42f12c` | `13` | `BLOCKED` -> `APPROVED_WITH_WARNINGS` | `19,657 ms` |

## 3. Physical MP4 Paths
1. `C:\Project\video\server\outputs\m43\m43-1796866726620-d0d26f\final.mp4`
2. `C:\Project\video\server\outputs\m43\m43-1796866912702-083717\final.mp4`
3. `C:\Project\video\server\outputs\m43\m43-1796866932617-b7d774\final.mp4`
4. `C:\Project\video\server\outputs\m43\m43-1796848940357-e78653\final.mp4`
5. `C:\Project\video\server\outputs\m43\m43-1796866969240-c3728e\final.mp4`
6. `C:\Project\video\server\outputs\m43\m43-1796866988244-22caeb\final.mp4`

## 4. Direct Rendered-Frame Inspection Findings (Honest Reporting)
All 6 rendered MP4s had PNG frames extracted at `t = 2.0s` (`video/server/data/m711_live_experiments/frames/exp_*.png`, `125 KB`–`260 KB`) and inspected directly:
- **Verified Working:** Real `1080×1920` dark educational frames render cleanly with domain axes/equations, bottom progress bar, and synchronized captions.
- **Visual Polish Defects Observed Honestly (M4.2/M4.4 layer — not hidden):**
  1. In `exp_3_biology.png`, Unicode chemical subscripts (`₂`, `₆`, `₁₂`) rendered as missing-glyph boxes (`□`) in the default Windows FFmpeg font (`arial.ttf`).
  2. Bottom `@xnct.official` brand watermark slightly overlaps the burned-in subtitle line on vertical `9:16` output.
  3. In `exp_1_mathematics.png`, the M4.2 `fourier_series` board emitted Vietnamese labels (`Chuỗi Fourier...`) even on `language: "en"` and carries an explicit `EXPERIMENTAL` coordinate-board disclaimer rather than a bespoke Fourier harmonic simulation.
