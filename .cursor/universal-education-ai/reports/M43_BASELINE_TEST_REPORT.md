# M4.3 Baseline Test Report (Pre-M4.3)

Date: 2026-12-09
Captured BEFORE any M4.3 code changes.

## 1. UEAI Package (`C:/Project/.cursor/universal-education-ai/`)
- Command: `npm test` (`tsx --test src/**/*.test.ts tests/**/*.test.ts`)
  - Result: **135 / 135 PASS** (27 suites, 0 fail, 0 skipped, ~891 ms)
- Command: `npx tsc --noEmit`
  - Result: **0 errors** (exit code 0)

## 2. Video Server (`C:/Project/video/server/`)
- Focused baseline (`src/domains/domains.test.ts`, `src/domains/attachDomainVisuals.test.ts`, `src/db/db.test.ts`, `src/direction/cinematicQa.test.ts`):
  - Result: **35 / 35 PASS** (12 suites, 0 fail, ~1900 ms)
- Prior full-suite baseline recorded on same branch (2026-12-09, `npm test`):
  - **1292 / 1293 PASS**, 0 fail, **1 skipped** (live stock API test when external key absent).
- Command: `npx tsc --noEmit`
  - Result: **0 errors** (exit code 0)

## 3. Video Dashboard (`C:/Project/video/dashboard/`)
- Command: `npm test` (`tsx --test src/lib/*.test.ts`)
  - Result: **141 / 141 PASS** (24 suites, 0 fail, ~548 ms)
- Command: `npx tsc --noEmit`
  - Result: **0 errors** (exit code 0)

## 4. Pre-existing Failures / Skips Recorded
- **0 failing tests** across all three packages at M4.3 start.
- **1 pre-existing skipped test** in `video/server` (live external stock provider test skipped when API key not configured).
- **0 TypeScript compile errors** in all three packages at M4.3 start (earlier M4.1.1/M4.2 TS debt had been cleared prior to M4.3; M4.1.1 media/QC debt remains open — see `M43_TECHNICAL_DEBT.md`).
