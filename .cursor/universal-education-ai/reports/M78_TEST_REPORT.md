# M7.8 Test Report

**Date:** 2026-12-10  
**Status:** **PASS (0 Newly Introduced Failures)**

---

## 1. Test Runs Executed

| Suite | Command | Pass | Fail | Notes |
|---|---|---:|---:|---|
| **M7.8 Unit + API + Adversarial** | `npx tsx --test src/m78/m78.test.ts` | 10 | 0 | Covers all 22 Section 21 adversarial scenarios + real offline SAPI E2E + API v1 RBAC |
| **Backend Regression (M6.9 + M7.1–M7.8 + Audio)** | `npx tsx --test src/m69/m69.test.ts src/m71..m78 src/audio/*.test.ts src/rendering/audioMix.test.ts` | 129 | 0 | Zero regressions in existing `audio`, `audioScore`, `audioMix`, M6.9, or M7.1–M7.7 |
| **TypeScript (`m78` + `m69`)** | `npx tsc --noEmit` (filtered `src/m78\|src/m69`) | 0 errors | 0 | Pre-existing unrelated TS error in `src/m71/m71.test.ts:280` untouched |
| **Dashboard Unit + Smoke** | `npm test` (`video/dashboard`) | ALL PASS | 0 | Includes new M7.8 Create UI smoke assertion |
| **Dashboard Production Build** | `npm run build` (`video/dashboard`) | PASS | 0 | Clean Next.js production compile |

---

## 2. Section 21 Adversarial & Regression Coverage Verified

- Missing TTS provider (`BLOCKED`), invalid voice ID (`INVALID_VOICE_ID`), unsupported language (`UNSUPPORTED_LANGUAGE`, no silent language switch)
- Provider timeout (`PROVIDER_TIMEOUT`) & cancellation via `AbortSignal` (`CANCELLED`)
- Pronunciation ambiguity (`lead` heteronym + raw math operators `^`, `>=`) & formula expansion (`NaCl`, `H₂O`, `sin(x)`, `O(n log n)`, `dΦ/dt`, `∂L/∂w`)
- Missing audio artifact, corrupted bytes, silent output (`anullsrc`), wrong sample rate (`22050Hz`), hard-clipped PCM (`+24dB` sine -> `0.0 dBFS`)
- Audio truncation, overlapping narration segments, subtitle drift (>3s), AV container drift (>1s), music overpowering speech (`-3dB`), `LICENSE_UNKNOWN` asset blocked before synthesis
- Duplicate concurrent request deduplication, timeline update invalidation detection, and bounded retry exhaustion returning honest `PARTIAL` (never bypassing QC)
