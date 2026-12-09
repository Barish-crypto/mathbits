# M6.7.1 — Live End-to-End Experiments Report

**Date:** 2026-12-10  
**Live Endpoints Tested:** Dashboard `http://127.0.0.1:3002/api/create/*` → Backend `http://127.0.0.1:3000/api/create/*`  
**Raw Machine-Readable Evidence:** `C:/Project/video/server/data/m671_live_e2e_evidence.json`  
**Runner Script:** `C:/Project/video/server/scripts/m671-live-e2e.mts`

All 4 experiments were executed fresh in `full_video` mode (`vertical_9x16`, `voice_and_music`, `srt_and_ass`, `duration: 24s`) through the live Next.js dashboard proxy into the live backend server. **Zero old MP4 files were reused.** Every MP4 was independently verified on disk with `ffprobe` and checked for **5-way bit-exact SHA256 equality** (`disk file === M6.4 SQLite registry === job.video.sha256 === HTTP /video stream === HTTP /download attachment`).

---

## Summary Table (All 4 Live Experiments)

| Exp | Topic | Domain / Concept | Create Job ID | M6.1 Job ID | M6.2 Workflow Exec ID | M6.7 Template | Status | Stages (S/Sk/F) | M6.4 Arts | M6.5 Links | Sci QC | Tech QC | Wall Time | 5-Way SHA256 Match |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| **A** | Fourier series | `mathematics` / `fourier_series` | `create-1796848887049-babf81` | `m6-1796848887043-6dc0c6` | `wfexec-1796848887057-e62eed` | `tpl-math-fourier-signal@1.0.0` | `COMPLETED` | 20 / 3 / 0 | 13 | 9 | `SCIENTIFICALLY_VERIFIED` (2/2) | `PARTIAL` (90/100) | 17.3s | **TRUE** |
| **B** | Electromagnetic induction | `physics` / `electromagnetic_induction` | `create-1796848904166-8dff24` | `m6-1796848904162-13eac7` | `wfexec-1796848904173-cbb2de` | `tpl-phys-electromagnetism@1.0.0` | `COMPLETED` | 20 / 3 / 0 | 13 | 9 | `SCIENTIFICALLY_VERIFIED` (2/2) | `PARTIAL` (95/100) | 16.6s | **TRUE** |
| **C** | Photosynthesis | `biology` / `photosynthesis` | `create-1796848920725-537a67` | `m6-1796848920720-f45355` | `wfexec-1796848920731-dca360` | `tpl-bio-photosynthesis@1.0.0` | `COMPLETED` | 20 / 3 / 0 | 13 | 9 | `SCIENTIFICALLY_VERIFIED` (2/2) | `PARTIAL` (90/100) | 18.8s | **TRUE** |
| **D** | Neural network backpropagation | `computer_science` / `neural_learning` | `create-1796848939804-e8e961` | `m6-1796848939571-ed842d` | `wfexec-1796848940188-a99fc8` | `tpl-cs-neural-networks@1.0.0` | `COMPLETED` | 20 / 3 / 0 | 13 | 9 | `SCIENTIFICALLY_VERIFIED` (2/2) | `PARTIAL` (90/100) | 16.2s | **TRUE** |

---

## Detailed Physical MP4, SHA256 & FFprobe Evidence

### Experiment A — Mathematics (`Fourier series`)
- **Create Request ID:** `m671-live-a_mathematics-1796848887004`
- **M6.4 Final MP4 Artifact ID:** `uart-1796848903641-d44e4d01`
- **Physical MP4 Path:** `C:\Project\video\server\outputs\m43\m43-1796848887238-cd3932\final.mp4`
- **File Size:** `922,490` bytes (disk = `/video` = `/download`)
- **SHA256:** `4857e6c45446ed0b7acc23f1b59abdb54c293a32260437edff684098f770d23e` (5-way verified)
- **FFprobe Metadata:** `24.000s`, `1080x1920`, `30/1 fps`, `h264 (yuv420p)`, `aac 48000 Hz (1 ch)`, `307,496 bps`
- **Conditional Branch Executed:** `MATH_FORMULA_CHECK: SUCCEEDED` (Physics/Biology/CS branches `SKIPPED`)
- **Content Produced:** 5 script segments, 5 storyboard scenes, 16 SRT cues, 2 consulted sources
- **HTTP Verification:** `/video` -> `200 video/mp4`, `/download` -> `200 attachment; filename="mathbits-create-1796848887049-babf81.mp4"`

### Experiment B — Physics (`Electromagnetic induction`)
- **Create Request ID:** `m671-live-b_physics-1796848904128`
- **M6.4 Final MP4 Artifact ID:** `uart-1796848920415-0c0ef736`
- **Physical MP4 Path:** `C:\Project\video\server\outputs\m43\m43-1796848904330-462777\final.mp4`
- **File Size:** `1,071,478` bytes (disk = `/video` = `/download`)
- **SHA256:** `c468f34e86534e893905a286593a26eb46625084bdf9149b8ece9886325cb5a5` (5-way verified)
- **FFprobe Metadata:** `24.000s`, `1080x1920`, `30/1 fps`, `h264 (yuv420p)`, `aac 48000 Hz (1 ch)`, `357,159 bps`
- **Conditional Branch Executed:** `PHYSICS_SIM_CHECK: SUCCEEDED` (Math/Biology/CS branches `SKIPPED`)
- **Content Produced:** 5 script segments, 5 storyboard scenes, 17 SRT cues, 2 consulted sources
- **HTTP Verification:** `/video` -> `200 video/mp4`, `/download` -> `200 attachment; filename="mathbits-create-1796848904166-8dff24.mp4"`

### Experiment C — Biology (`Photosynthesis`)
- **Create Request ID:** `m671-live-c_biology-1796848920689`
- **M6.4 Final MP4 Artifact ID:** `uart-1796848938110-5f86a8b1`
- **Physical MP4 Path:** `C:\Project\video\server\outputs\m43\m43-1796848920891-b76266\final.mp4`
- **File Size:** `992,731` bytes (disk = `/video` = `/download`)
- **SHA256:** `9da3c9992579fc10d2a869e20ffb867963230d379104ec1385b628e34ca9126f` (5-way verified)
- **FFprobe Metadata:** `24.000s`, `1080x1920`, `30/1 fps`, `h264 (yuv420p)`, `aac 48000 Hz (1 ch)`, `330,910 bps`
- **Conditional Branch Executed:** `BIOLOGY_PROCESS_CHECK: SUCCEEDED` (Math/Physics/CS branches `SKIPPED`)
- **Content Produced:** 5 script segments, 5 storyboard scenes, 20 SRT cues, 2 consulted sources
- **HTTP Verification:** `/video` -> `200 video/mp4`, `/download` -> `200 attachment; filename="mathbits-create-1796848920725-537a67.mp4"`

### Experiment D — Computer Science (`Neural network backpropagation`)
- **Create Request ID:** `m671-live-d_computer_science-1796848939540`
- **M6.4 Final MP4 Artifact ID:** `uart-1796848955473-191d874f`
- **Physical MP4 Path:** `C:\Project\video\server\outputs\m43\m43-1796848940357-e78653\final.mp4`
- **File Size:** `896,138` bytes (disk = `/video` = `/download`)
- **SHA256:** `b0631d6c3e1919e931acd81b51dcfe1615ac363179cde6945bb5907d50efd6db` (5-way verified)
- **FFprobe Metadata:** `24.000s`, `1080x1920`, `30/1 fps`, `h264 (yuv420p)`, `aac 48000 Hz (1 ch)`, `298,712 bps`
- **Conditional Branch Executed:** `CS_STATE_TRANSITION_CHECK: SUCCEEDED` (Math/Physics/Biology branches `SKIPPED`)
- **Content Produced:** 5 script segments, 5 storyboard scenes, 18 SRT cues, 2 consulted sources
- **HTTP Verification:** `/video` -> `200 video/mp4`, `/download` -> `200 attachment; filename="mathbits-create-1796848939804-e8e961.mp4"`

## Honest Technical QC Observation

All 4 experiments achieved `90–95/100` automated Technical QC (`PARTIAL` rather than `PASSED` solely because M4.3 keeps human-review visual aesthetics / subjective clarity items honestly marked `NOT_VERIFIED` unless reviewed by a human). Scientific verification (`2/2` claims verified, `0` disputed) is reported independently of Technical QC.
