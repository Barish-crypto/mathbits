# Maintenance Regression & Production Smoke Test Report

- **Date:** 2026-12-10
- **Mode:** `STRICT MAINTENANCE MODE`
- **Verification Authority:** Independent test execution (`node:test`, `tsc`, `next build`, real `ffmpeg` / `ffprobe` MP4 decode, independent SHA-256 verification).

---

## 1. Maintenance Regression Matrix

| Area | Validation Executed | Result | Status |
|---|---|---|---|
| M1–M30 Core & Extended | `video/server`: 25 core test files (`263/263` PASS) + 37 extended M6–M8/domain files (`329/329` PASS post-fix) + post-fix targeted regression (`42/42` PASS) | **0 failures** | `VERIFIED` |
| Skills (All 17) | `.cursor/universal-education-ai` (`npm test`): 17/17 canonical Skills discovered, loaded, and routed | **150/150 PASS** (27 suites) | `VERIFIED` |
| Agents | Multi-agent orchestrator, M2.1/M2.2 bridge, M27 9-agent invariant (`creatorStudio.test.ts`), pipeline catalog (`freePipeline.test.ts`) | **PASS** | `VERIFIED` |
| Orchestrator | `supreme-ai-orchestrator` routing, dependency graph, supervisor quality gates (`universal-education-ai` + `m43`, `m61`–`m610`) | **PASS** | `VERIFIED` |
| M8.11 One-Click Creator | `m811.test.ts` (8/8 PASS) + `m811OneButtonUi.test.ts` (4/4 PASS) + standalone real smoke test | **PASS** | `VERIFIED` |
| M13 Visual Engine | `visual.test.ts` + `direction/shotRenderer.test.ts` + `pipelineIntegration.test.ts` | **PASS** | `VERIFIED` |
| M14 Audio Engine | `audio.test.ts` | **PASS** | `VERIFIED` |
| M15 Analysis Engine | `analysis.test.ts` + dashboard `analysisEvidence.test.ts` (evidence-based honesty) | **PASS** | `VERIFIED` |
| M28 Distribution | `distribution.test.ts` + dashboard `publisherDryRun.test.ts` (no live publishing) | **PASS** | `VERIFIED` |
| M29 Business Intelligence | `bi.test.ts` (zero fabricated metrics) | **PASS** | `VERIFIED` |
| M30 Autopilot | `autopilot.test.ts` | **PASS** | `VERIFIED` |
| Database Integrity | `database.test.ts` + live `PRAGMA integrity_check` (`ok`) + `PRAGMA foreign_key_check` (`0` rows) | **PASS** | `VERIFIED` |
| Security & Tenant Isolation | `security.test.ts` + `tenants.test.ts` + `m811.test.ts` RBAC/cross-tenant 403 + `logger.test.ts` + `svgSafeDataUrl.test.ts` | **PASS** | `VERIFIED` |
| Dashboard UI & BFF Proxies | `video/dashboard` `npm test` (29 suites) + `npx tsc --noEmit` + `npm run build` (`Next.js 14.2.35`, 143/143 routes) | **185/185 PASS**, build exit `0` | `VERIFIED` |
| Backend Typecheck & Build | `video/server`: `npm run typecheck` + `npm run build` | Exit `0` | `VERIFIED` |
| Real MP4 Decode & SHA-256 | Real M8.11 smoke MP4 decoded via `ffprobe` + SHA-256 matched independently | **PASS** | `VERIFIED` |

---

## 2. Phase 7 — Real Production Smoke Test (M8.11) (`VERIFIED`)

Executed `M811AutonomousCreatorService.triggerAutonomousCreate({ tenantId: "maint-smoke-tenant", ownerId: "maint-smoke-owner", async: false, produceVideo: true })` using local/free providers only (`externalPaidApiCalls: 0`, `publishedLive: false`, isolated temp output directory):

| Checklist Item | Observed Evidence | Status |
|---|---|---|
| 1. CREATE starts job | Job created & transitioned cleanly through 15-state machine to `COMPLETED` in `20.0s` | `VERIFIED` |
| 2. Topic selection | Selected `"Bitcoin Proof of Work"` (`domain: cryptography`) | `VERIFIED` |
| 3. Semantic planning | Semantic plan generated (`true`) with 5 structured scenes | `VERIFIED` |
| 4. Skills & agents execute | 12 canonical Skills routed (`skillFileExists: true` for all 12) + real `sim_bitcoin_pow` double SHA-256 simulation executed | `VERIFIED` |
| 5. Visuals generated | Deterministic visual frames rendered via FFmpeg pipeline | `VERIFIED` |
| 6. Audio generated | `audioMode: music_only` ("Adventure Epic" local track) muxed as AAC stream | `VERIFIED` |
| 7. Subtitles generated | `subtitle_srt` generated (`1,804 bytes`) | `VERIFIED` |
| 8. Composition succeeds | FFmpeg assembled final vertical video without errors | `VERIFIED` |
| 9. Quality validation completes | M8.8 quality gate returned `APPROVED` (`criticalFailures: 0`) | `VERIFIED` |
| 10. MP4 renders & decodes | Independent `ffprobe`: `7,193,859 bytes`, `h264` `720x1280` `30 fps` + `aac`, `30.000000s`, `1,918,362 bps` | `VERIFIED` |
| 11. Artifacts saved | MP4, SRT, interactive experience, and manifest saved to disk | `VERIFIED` |
| 12. SHA-256 verified | Independent SHA-256 `1d2ac7bd4be66aaf9d17a8e1e412911444706adbb6e47bf8bc8a2f4dbe7271de` matched (`sha256Matches: true`) | `VERIFIED` |
| 13. History records job | Verified in `m811.test.ts` (`svc.listJobs(tenantId)` persists completed job & version history) | `VERIFIED` |

---

## 3. Defects Discovered & Resolved During Regression Testing

1. **M-003 (`FIXED`):** `server/src/creatorStudio/creatorStudio.test.ts` and `server/src/workflows/freePipeline.test.ts` inspected only `src/api/routes.ts` (refactored into a thin facade delegating to `src/api/routes/*.ts`), and `creatorStudio.test.ts` checked only `/create/page.tsx` while legacy free-produce studio moved to `/studio/page.tsx`. Updated tests to read all modular route files and both `/create` + `/studio` pages without relaxing any contract assertion → **20/20 PASS**.
2. **M-004 (`FIXED`):** `dashboard/src/lib/startupBatSmoke.test.ts:35` failed on outdated string `/Freeing FE port/` after `MO-DASHBOARD.bat` changed copy to `Ensuring FE port %FE_PORT% is free`. Updated regex and added explicit assertion for `Get-NetTCPConnection -LocalPort %FE_PORT%` → **3/3 PASS**.
3. **New Maintenance Regression Tests Added (`VERIFIED`):**
   - `video/server/src/utils/logger.test.ts` (3/3 PASS) — secret redaction & circular reference protection
   - `video/dashboard/src/lib/svgSafeDataUrl.test.ts` (4/4 PASS) — SVG XSS sanitization, zero `dangerouslySetInnerHTML`, `next.config.mjs` Image Optimizer hardening
