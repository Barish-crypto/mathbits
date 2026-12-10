# M7.10 — Known Limitations & Honest Boundaries
**Date:** 2026-12-10

1. **M7.6 Simulation Intelligence is `PARTIAL`:** Only `video/server/src/m76/types.ts` and `video/server/src/m76/numericalMethods.ts` exist on disk; a full `simulationEngine.ts` orchestrator, M6.9 `/api/v1/simulations/*` endpoints, and `m76.test.ts` are not yet implemented. M7.10 never mislabels M7.6 as `COMPLETE`.
2. **CPU-Only Rendering (No GPU 3D Raytracing):** Host verified as `CPU_ONLY_VERIFIED`. 3D raytraced/GPU-accelerated visual requests transparently fall back to verified 2D/diagram CPU FFmpeg visualization.
3. **No Whisper ASR, Burn-in OCR, or Lip-Sync Engine Installed:** Audio intelligibility and subtitle visual burn-in are validated deterministically via FFprobe, EBU R128 loudness, peak/clipping detection, and cue timing — human listening/visual sign-off remains required where flagged.
4. **No Real Audience Learning/Retention Telemetry:** M7.10 never fabricates learner comprehension, retention, or engagement metrics.
5. **Local Engine Execution (Not Autonomous Cursor Multi-Agent Receipts):** Live runs execute in-process Node/SQLite/FFmpeg engines and explicitly record `agentReceiptsNotice: "LOCAL_ENGINE_EXECUTION_NO_FABRICATED_CURSOR_AGENT_RECEIPTS"`.
6. **Pre-existing Unrelated TypeScript Errors Outside M7.10:** `video/server/src/m610/m610.test.ts` (14 errors) and `video/server/src/m71/m71.test.ts` (2 errors) existed prior to M7.10 and were intentionally left untouched. `src/m710/*` and `src/m69/*` have **0** TypeScript errors.
7. **Live MP4 Scope:** 6 of 10 live experiments rendered real MP4s (`A, C, D, F, H, I`); 4 (`B, E, G, J`) ran intelligence planning + M7.9 evaluation/repair with `renderRealMp4: false` and honestly reported `PARTIAL`.
