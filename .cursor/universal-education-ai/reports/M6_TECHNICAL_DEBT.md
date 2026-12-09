# M6 — Preserved Technical Debt & Constraints (Phase A)

**Date:** 2026-12-09

1. **CPU-Only Rendering (`gpuUsed: false`):** Software 2D RGBA + CPU 3D Z-buffer + FFmpeg `libx264` execute purely on CPU. Running 3 simultaneous 52s 1080×1920@30fps renders saturates CPU; M6 Resource Scheduler must enforce bounded render concurrency (`maxConcurrentRenders` measured from host cores/RAM) with fair queueing rather than exhausting the machine.
2. **No Native Node-to-Cursor Task API:** Node processes cannot launch Cursor chat subagents directly. Agent execution receipts remain honestly marked `local_deterministic` (`realHostSubagent: false`).
3. **Transient `edge-tts` Rate Limits:** Free `edge-tts` intermittently returns exit code 1; M4.3/M5 local Windows SAPI TTS fallback guarantees `$0.00` completion and must be preserved.
4. **2D Canvas Freeze Warning:** Low pixel delta intervals on static 2D math canvases occasionally trigger FFmpeg `freezedetect` warnings (`PASS_WITH_WARNINGS`). Preserved honestly without weakening QC thresholds.
5. **Domain Support Coverage:** Engineering, Geography, and Economics plugins remain `UNSUPPORTED` (`domains/plugins/unsupported.ts`). M6 Templates for those 3 categories MUST honestly declare `domainSupportStatus: "UNSUPPORTED"` and never claim full execution support.
6. **Pre-existing Unrelated Dirty Files:** `trade/` and earlier orchestrator wave reports remain completely untouched by M6.
