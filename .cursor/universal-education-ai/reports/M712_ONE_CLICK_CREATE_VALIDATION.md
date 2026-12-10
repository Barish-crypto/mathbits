# M7.12 — One-Click Create End-to-End Validation

**Date:** 2026-12-10  
**Entry Point:** `M671UnifiedCreateService` / `POST /api/v1/jobs`  
**Live Evidence:** `C:/Project/video/server/data/m712_acceptance/m712_live_evidence.json` + `src/m711/m711.test.ts` + `src/m671/m671.test.ts` + `src/m710/m710.test.ts`

## Verified Scenarios

| Scenario | Verified Through | Outcome |
|---|---|---|
| 1. Topic-only request (`Photosynthesis`) | Live M7.12 audit (`m712-h1`) | **PASS** — auto-detected `biology`, M7.10 plan persisted, M7.9 evaluated, 9 canonical Skills resolved (incl. Skill 16 & Skill 17) |
| 2. Explicit learning objectives (`Fourier Series`) | Live M7.12 audit (`m712-h2`) | **PASS** — objectives propagated into M7.10 & M7.9 coverage checks |
| 3. Specific audience (`undergraduate`) | Live M7.12 audit (`m712-h3`) | **PASS** — audience preserved in persisted job & explanation plan |
| 4. Custom duration & aspect ratio (`30s`, `16:9`, `720p`) | Live M7.12 audit (`m712-h4`) | **PASS** — parameters respected end-to-end |
| 5. Multi-domain topic (`Neural Network Backpropagation with Chain Rule Calculus`) | Live M7.12 audit (`m712-h5`) | **PASS** — cleanly routed to `computer_science` with math concepts |
| 6. Unsupported domain (`Macroeconomic Monetary Policy`) | Live M7.12 audit (`m712-h6`) | **PASS** — honestly `BLOCKED` (`ok: false`), zero fabricated scientific/video output |
| 7–11. Provider unavailable, contradiction, missing TTS, render failure, resource exhaustion | `m710.test.ts` (10 Section 21 scenarios), `m78.test.ts`, `m68.test.ts`, live Chemistry `edge-tts → SAPI` fallback | **PASS** — bounded retry/fallback or honest blocking, zero fake completions |
| 12. Browser refresh / reconnect during production | Live M7.12 audit (`m712-h1` reloaded on fresh service instance) | **PASS** — same persisted `m710_plan_id` & state recovered from SQLite |
| 13. Duplicate submission (`request_id: m712-h1`) | Live M7.12 audit (`13_duplicate_submission`) | **PASS** — `deduplicated: true`, identical `create_job_id` returned |
| 14–15. Cancellation & recoverable worker failure | `m43.test.ts`, `m62.test.ts`, `m66.test.ts`, `m671.test.ts`, `m68.test.ts` | **PASS** — cooperative cancellation + checkpoint resume verified |
| Security: Viewer RBAC 403, Cross-user IDOR 403, Prompt Injection 400 | Live M7.12 audit (`handleM69V1Request` on `/api/v1/jobs`) | **PASS** (`viewer_403: true`, `idor_403: true`, `prompt_injection_400: true`) |
