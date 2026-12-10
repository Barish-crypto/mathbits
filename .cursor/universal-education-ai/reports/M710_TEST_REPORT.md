# M7.10 — Test Report
**Date:** 2026-12-10

## 1. Test Execution Summary
| Suite | Command | Result | Pass / Fail |
|---|---|---|---|
| M7.10 Core, 10 Failure/Recovery Scenarios, Security & API v1 | `npx tsx --test src/m710/m710.test.ts` | **PASS** | **6 / 0** |
| Combined Backend Regression (`m69` + `m71`–`m75` + `m77`–`m710`) | `npx tsx --test src/m710/m710.test.ts src/m79/m79.test.ts ... src/m69/m69.test.ts` | **PASS** | **90 / 0** |
| Dashboard Unit & UI Smoke Suite | `npm test` (`video/dashboard`) | **PASS** | **167 / 0** |
| Dashboard Next.js Production Build | `npm run build` (`video/dashboard`) | **PASS** | **206/206 routes compiled** |
| Backend Typecheck (`tsc --noEmit`) | `npx tsc --noEmit` (`video/server`) | **0 NEW ERRORS** | `src/m710/*` = 0, `src/m69/*` = 0 |

## 2. Failure Taxonomy Separation (Required by Section 22)
- **Newly introduced failures:** **0**
- **Skipped tests:** **0**
- **Environment-blocked tests:** **0**
- **Pre-existing unrelated TypeScript errors (NOT modified by M7.10):**
  - `video/server/src/m610/m610.test.ts` (14 pre-existing strict type mismatches in older test fixtures)
  - `video/server/src/m71/m71.test.ts:280,302` (2 pre-existing `"FORMAL_AXIOMATIC"` literal mismatches)

## 3. M7.10 Test Coverage Matrix (`src/m710/m710.test.ts`)
1. **Live Host Capability Probing:** Verifies real CPU count (`MEASURED`), `CPU_ONLY_VERIFIED`, `NOT_CLAIMED_WITHOUT_BENCHMARK`, M7.6 `PARTIAL`, and `gpu_3d_raytracing_render` `UNSUPPORTED`.
2. **Adaptive Strategy Selection:** Verifies distinct templates across Fourier Series, Spacetime Curvature, Photosynthesis, Molecular Orbitals (`no_music`), and Merge Sort across all 6 modes (`FAST`, `STANDARD`, `DEEP_RESEARCH`, `SCIENTIFIC_DOCUMENTARY`, `VISUAL_EXPLORATION`, `FULL_AUTONOMOUS`).
3. **M6.10 Prompt-Injection Defense:** Rejects adversarial instruction override with `SECURITY_REJECTED`.
4. **Idempotent Plan & Integrated Execution:** Verifies plan idempotency, M7.1–M7.9 coordination, honest `PARTIAL` status when `renderRealMp4=false`, non-fabricated agent receipts notice, and non-mutating `VERIFIED_OBSERVATION` memory persistence.
5. **All 10 Section 21 Failure & Recovery Scenarios:** Research unavailable (`BLOCKED`), Scientific contradiction (`BLOCKED`), TTS unavailable (`BLOCKED`), Simulation validation failure (`BLOCKED`), Render worker failure (`FAILED`, `mp4Output=null`), Temporary resource shortage (`FAILED`), Corrupted intermediate artifact (`FAILED`), Educational quality blocker (`BLOCKED`), Mid-run cancellation (`CANCELLED`), and Simulated service restart + fresh-engine `recoverRun()` SQLite checkpoint resume (`RECOVERED` from `stage_m73_scientific_reasoning`).
6. **M6.9 API v1 Security & OpenAPI Sync:** Verifies JWT owner isolation (`403`), viewer mutator RBAC (`403`), idempotency, and OpenAPI catalog parity.
