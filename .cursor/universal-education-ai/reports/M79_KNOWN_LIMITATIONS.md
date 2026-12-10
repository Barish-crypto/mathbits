# M7.9 Known Limitations

**Date:** 2026-12-10

1. **No Fabricated Learner Comprehension (`learnerComprehensionClaimed = false`):** Automated rubric evaluation verifies structural, scientific, and technical criteria only; actual human learning outcomes, retention, and comprehension remain `NOT_VERIFIED` without empirical learner testing.
2. **Upstream M7.6 Simulation Engine (`PARTIAL`):** `video/server/src/m76/` currently provides numerical solvers (`types.ts`, `numericalMethods.ts`) without a full simulation orchestrator; M7.9 honestly marks simulation-linked reports `PARTIAL` / `APPROVED_WITH_WARNINGS` rather than hiding this gap.
3. **Burn-In Visual/Subtitle OCR (`NOT_CONNECTED`):** Visual label legibility and subtitle contrast are checked from scene/cue metadata and FFprobe container metrics rather than frame-level OCR.
4. **Human Listening & Domain Peer Review (`NOT_VERIFIED` / `PENDING`):** Voice naturalness, subtle pronunciation, and high-risk scientific claims require authentic human review via `/api/v1/educational-quality/reports/{id}/review` and are never auto-approved.
5. **Audio-Only / Spec-Only Live Experiments:** 4 of the 10 live experiments (`A`, `C`, `F`, `H`) were verified end-to-end against real FFprobe-checked MP4 containers; the remaining 6 without rendered MP4s are honestly classified `PARTIAL` because `technical_delivery_quality` is `NOT_VERIFIED`.
6. **Pre-existing Unrelated TypeScript Error:** `video/server/src/m71/m71.test.ts:280` pre-existed prior to M7.9 and was left untouched.
