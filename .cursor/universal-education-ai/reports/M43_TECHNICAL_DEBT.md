# M4.3 Technical Debt & Known Limitations (Baseline)

Date: 2026-12-09

All pre-existing debt from M4.1.1 and M4.2 is preserved transparently here and must NOT be hidden or papered over during M4.3:

## 1. M4.1.1 Inherited Debt (Still Active)
- **Low actual video bitrate despite high target bitrate**: Procedural / lavfi educational boards compress heavily under H.264, frequently landing at ~200–600 kbps even with higher target bitrates. QC must continue measuring and reporting real `ffprobe` bitrate honestly (never inflating or hiding warnings).
- **Freeze detection warnings**: Educational boards with deliberate reading holds between transitions can trigger `freezedetect` intervals. `freezedetect` must remain active and report real freeze intervals as `WARNING` / `FAILED` according to threshold.
- **Audio/video synchronization warnings**: TTS narration length may differ from visual target duration unless explicitly synchronized or padded; skew warnings must remain surfaced honestly.
- **Human pronunciation & voice quality**: Automated TTS (`sapi_tts` / `edge_tts`) pronunciation naturalness, prosody, and Vietnamese mathematical phrasing are **`NOT_VERIFIED`** until human review.

## 2. M4.2 Inherited Limitations (Still Active)
- **KnowledgeService gap**: M3 `KnowledgeService` was not previously wired into MathBits rendering (M4.3 wires it directly for M4.3 jobs while keeping legacy free-produce intact).
- **Partial domain coverage**:
  - `engineering`, `geography`, `economics` are explicitly **`UNSUPPORTED`** (zero fake visuals).
  - `mathematics`, `physics`, `chemistry`, `biology`, `astronomy`, `computer_science` are **`PARTIAL`** overall — only specific implemented concepts are supported, never claiming universal coverage of an entire discipline.
  - Several concepts (e.g., `dna_replication`, `h2o_structure`) are **conceptual/schematic models**, not full molecular dynamics; `projectile_motion` is a **vacuum idealization**; `circular_orbit` is a **circular teaching orbit**.
- **Dedicated live MP4 validation**: Several domain concepts lack dedicated live MP4 runs; M4.3 adds live 45–65s end-to-end experiments for Mathematics (`quadratic`), Physics (`projectile`), and Biology (`dna_replication`), while other concepts remain clearly labeled.
- **Visual inspection**: Automated frame checks / mid-frame sampling are insufficient for full visual & pedagogical acceptance; aesthetic and educational effectiveness remain **`NOT_VERIFIED`**.

## 3. Structural Constraints Preserved
- No paid APIs; free/local tools only (`ffmpeg`, `ffprobe`, `sapi_tts` / `edge_tts`, local music beds).
- Single SQLite database (`data/reel_factory.db`) — no second DB.
- Do not modify `trade/`.
- Do not start M4.4 or M5, do not deploy, do not publish, do not push Git.
