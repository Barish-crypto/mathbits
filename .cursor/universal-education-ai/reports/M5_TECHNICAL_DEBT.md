# M5 Inherited Technical Debt Register (Phase A)

**Date:** 2026-12-09

All inherited technical debt from M1–M4.5 is preserved transparently and NOT hidden:

1. **No Native Node→Cursor Task API:** Node.js cannot invoke live Cursor IDE subagent Tasks directly; host-mediated execution remains the honest boundary (`deterministic_rule_engine` / `host_mediated`).
2. **CPU Software Rendering (`gpuUsed: false`):** M4.4 renders RGBA 2D and Z-buffer 3D frames on CPU (~25–90s per 52s 1080×1920 clip); GPU hardware rendering is not wired and GPU telemetry remains `null`/`false`.
3. **2D Sparse-Canvas `freezedetect` Warnings:** High-contrast dark 2D math canvases (`derivative_tangent`) trigger FFmpeg `freezedetect` warnings (`segments=8`) despite smooth curve/point movement.
4. **Refinement Full-Clip Re-render:** M4.5 refinement re-renders the variant through M4.3+M4.4 rather than splicing partial segment clips.
5. **External Free Edge-TTS Flakiness:** `edge-tts` occasionally returns exit code 1 under subtitle mode and falls back automatically to local Windows SAPI Vietnamese TTS (`voice.mp3`).
6. **Domain Coverage Boundaries:** `engineering`, `geography`, and `economics` remain `UNSUPPORTED`; `chemistry`, `astronomy`, `computer_science`, `biology` (`protein_synthesis`, `cell_structure`), and `physics` (`spacetime_curvature`, `energy_conservation`) are `PARTIAL`.
7. **Unconnected Audience Analytics:** No YouTube/TikTok audience analytics API is connected; human pedagogical effectiveness, retention, and naturalness remain strictly `NOT_VERIFIED`.
8. **Pre-existing Unrelated Dirty Files:** Unrelated untracked scripts/reports and `trade/` files exist in the broader `C:/Project` repo; M5 never modifies `trade/` or unrelated modules.
