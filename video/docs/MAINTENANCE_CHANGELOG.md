# Maintenance Changelog — M1–M30 Strict Maintenance Cycle

- **Date:** 2026-12-10
- **Baseline Commit:** `ff597b7959e12a45f7f8455a0b29771972ec7d0b`
- **Operating Mode:** `STRICT MAINTENANCE MODE` (Zero new features, zero new milestones, zero breaking changes)

---

## Change Control Ledger

### M-001 — Remove `dangerouslySetInnerHTML` SVG Injection Surface (`FIXED`)
- **Severity:** P2 (Security / XSS Defense-in-Depth)
- **Root Cause:** `video/dashboard/src/components/M83UniversalExperienceStudio.tsx:391` rendered `artifact.svg` via `dangerouslySetInnerHTML={{ __html: artifact.svg }}` — the only `dangerouslySetInnerHTML` occurrence in the entire dashboard.
- **Affected Files:**
  - `video/dashboard/src/lib/svgSafeDataUrl.ts` (added small sanitization helper)
  - `video/dashboard/src/components/M83UniversalExperienceStudio.tsx` (switched to `<img src={buildSafeSvgDataUrl(artifact.svg)} />`)
  - `video/dashboard/src/lib/svgSafeDataUrl.test.ts` (regression test)
- **Verification:** `svgSafeDataUrl.test.ts` (`4/4 PASS`), `npm test` (`185/185 PASS`), `npx tsc --noEmit` (`0` errors), `npm run build` (`143/143` routes OK).

### M-002 — Add Secret Redaction & Circular-Reference Safety to Backend Logger (`FIXED`)
- **Severity:** P2 (Security / Observability & Failure Recovery)
- **Root Cause:** `video/server/src/utils/logger.ts` serialized `meta` with raw `JSON.stringify(meta)`, risking accidental secret leakage (`authorization`, `apiKey`, `token`, `secret`, `password`, `Bearer ...`, `sk-*`, JWTs) and throwing `TypeError` on circular objects.
- **Affected Files:**
  - `video/server/src/utils/logger.ts` (added `redactLogMeta()` + inline message token redaction + circular/max-depth guard)
  - `video/server/src/utils/logger.test.ts` (regression test)
- **Verification:** `logger.test.ts` (`3/3 PASS`), `server` `npm run typecheck` & `npm run build` (exit `0`).

### M-003 — Repair Stale Source-Inspection Regression Tests After Modular Route Split (`FIXED`)
- **Severity:** P3 (Test Reliability)
- **Root Cause:** `video/server/src/creatorStudio/creatorStudio.test.ts:282` and `video/server/src/workflows/freePipeline.test.ts:150` read only `src/api/routes.ts` (now delegating to `src/api/routes/*.ts`), and `creatorStudio.test.ts` checked only `/create/page.tsx` after M8.11 moved the legacy form to `/studio/page.tsx`.
- **Affected Files:**
  - `video/server/src/creatorStudio/creatorStudio.test.ts`
  - `video/server/src/workflows/freePipeline.test.ts`
- **Verification:** `creatorStudio.test.ts` + `freePipeline.test.ts` (`17/17 PASS`, zero assertions weakened).

### M-004 — Align `startupBatSmoke.test.ts` With `MO-DASHBOARD.bat` Port-Check Phrasing (`FIXED`)
- **Severity:** P3 (Test Reliability)
- **Root Cause:** `video/dashboard/src/lib/startupBatSmoke.test.ts:35` asserted `/Freeing FE port/`, whereas `MO-DASHBOARD.bat:183` prints `Ensuring FE port %FE_PORT% is free` above `Get-NetTCPConnection -LocalPort %FE_PORT%`.
- **Affected Files:**
  - `video/dashboard/src/lib/startupBatSmoke.test.ts` (matched real phrasing and added explicit `Get-NetTCPConnection -LocalPort %FE_PORT%` check)
- **Verification:** `startupBatSmoke.test.ts` (`3/3 PASS`).

### M-005 — Dashboard Next.js Same-Minor Security Patch & Image Optimizer Hardening (`FIXED`)
- **Severity:** P1 (Security / Dependency Maintenance)
- **Root Cause:** `video/dashboard/package.json` pinned `next@14.2.0` (42 advisories including Critical Middleware Auth Bypass `1113689`), and `next.config.mjs` left the unused `/_next/image` Image Optimization API enabled.
- **Affected Files:**
  - `video/dashboard/package.json` & `video/dashboard/package-lock.json` (`next 14.2.0 → 14.2.35`, same-minor non-breaking patch)
  - `video/dashboard/next.config.mjs` (`poweredByHeader: false`, `images: { unoptimized: true, dangerouslyAllowSVG: false }`)
  - `video/dashboard/src/lib/svgSafeDataUrl.test.ts` (added `next.config.mjs` hardening assertion)
- **Verification:** `npm audit` advisory count reduced `42 → 30` (12 CVEs fixed; remaining 30 require Next.js major upgrade, deferred and documented as `WARNING`); `npx tsc --noEmit` exit `0`; `npm test` `185/185 PASS`; `npm run build` (`Next.js 14.2.35`, `143/143` routes OK).

### Documentation Deliverables (`VERIFIED`)
- Created 9 maintenance reports under `video/docs/MAINTENANCE_*.md`.
- Zero new product features, zero database schema changes, zero edits to `trade/`, zero pre-existing user files overwritten.
