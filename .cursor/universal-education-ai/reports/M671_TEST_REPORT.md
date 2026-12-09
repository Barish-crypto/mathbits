# M6.7.1 — Regression & Integration Test Report

**Date:** 2026-12-10  
**Policy:** Zero weakened assertions; all existing M4, M5, M6, and dashboard smoke tests preserved and executed alongside new M6.7.1 suites.

## 1. Test & Build Execution Summary

| Suite / Check | Command | Result | Counts |
|---|---|---|---|
| **Backend TypeScript Check** | `cd video/server && npx tsc --noEmit` | **PASS** (exit 0) | 0 errors |
| **M6.7.1 Focused Integration Suite** | `npx tsx --test src/m671/m671.test.ts` | **PASS** | 4 / 4 |
| **Full M4 + M5 + M6 + M6.7.1 Backend Regression** | `npx tsx --test src/m671/m671.test.ts src/m67/m67.test.ts src/m66/m66.test.ts src/m65/m65.test.ts src/m64/m64.test.ts src/m62/m62.test.ts src/m6/m6.test.ts src/m5/m5.test.ts src/m45/m45.test.ts src/m44/m44.test.ts src/m43/m43.test.ts src/domains/domains.test.ts` | **PASS** | **114 / 114** (54 suites, 0 fail, 0 skipped) |
| **Dashboard Unit + Smoke Suite** | `cd video/dashboard && npm test` | **PASS** | **156 / 156** (25 suites, 0 fail) |
| **Dashboard Next.js Production Build** | `cd video/dashboard && npm run build` | **PASS** (exit 0) | 197 static/dynamic routes compiled cleanly |
| **Live Website & API Smoke** | `GET /health`, `GET /create`, `GET /api/create/capabilities`, `POST /api/create/plan`, `POST /api/create/jobs`, `GET /video`, `GET /download` | **PASS** | All HTTP `200`/`201`; 4/4 bit-exact 5-way SHA256 MP4 matches |

## 2. M6.7.1 Test Coverage Breakdown (`server/src/m671/m671.test.ts`)

1. `CreateVideoRequest` strict validation, sensible defaults, 12-domain honesty (`geography` = `UNSUPPORTED`), rejection of `4k`, out-of-range duration, GPU-required on CPU host, and missing manual template ID.
2. 23-node M6.7.1 workflow definition validation via M6.2 `validateWorkflowDefinition`.
3. Full orchestrated run (`M6.1 -> M6.7 -> M6.2 -> M6.3 -> M4 Adapter -> M6.4 -> M6.5`) verifying conditional domain branching (`MATH_FORMULA_CHECK: SUCCEEDED`, sibling branches `SKIPPED`), honest `PARTIAL` status for `plan_and_evidence_only`, idempotency deduplication, cross-user `403` isolation, viewer `403` RBAC, idempotent retry with zero duplicate M6.4 artifacts, Pause/Cancel controls, and SQLite reload recovery across service restart.
4. Unsupported domain hard block (`BLOCKED` / `UNSUPPORTED_DOMAIN`, no fake MP4, retry refused with HTTP `422`).
