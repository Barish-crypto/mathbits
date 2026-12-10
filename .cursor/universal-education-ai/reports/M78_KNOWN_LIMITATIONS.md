# M7.8 Known Limitations

**Date:** 2026-12-10

1. **Human Listening & Naturalness Audit (`NOT_VERIFIED`):** Automated EBU R128 loudness, peak, clipping, silence, and codec checks verify technical audio integrity only. Voice naturalness, prosody, and subtle scientific pronunciation nuances remain `NOT_VERIFIED` until reviewed by a human listener.
2. **No Automated ASR Word-Error-Rate (`NOT_AVAILABLE`):** Local Whisper / ASR models are not installed on this host, so automated transcript-vs-audio word completeness checks are honestly reported as `NOT_AVAILABLE`.
3. **No Lip-Sync Validation (`UNSUPPORTED`):** Talking-head lip synchronization is unsupported and never claimed.
4. **Offline Language Coverage:** Offline Windows SAPI on this host only includes `en-US` voices (`David`, `Zira`). Vietnamese (`vi-VN`) relies on online `edge_tts`; if offline, M7.8 marks `vi` generation `BLOCKED` rather than silently switching languages.
5. **Procedural Music & SFX:** Local free/project-owned music beds and SFX cues use FFmpeg `lavfi` harmonic synthesis rather than studio recordings. All scientific cues are explicitly labeled `sonification` or `illustrative_non_literal`.
6. **Upstream M7.6 Prerequisite (`PARTIAL`):** `video/server/src/m76/` currently contains numerical solvers only (`types.ts`, `numericalMethods.ts`).
7. **Full Accessibility Compliance (`NOT_CLAIMED`):** Audio descriptions, speech-friendly ducking, and voice-only modes are implemented, but full WCAG/ADA compliance requires formal human accessibility audit.
8. **Pre-existing Unrelated TypeScript Error:** `video/server/src/m71/m71.test.ts:280` pre-existed before M7.8 and was left untouched.
