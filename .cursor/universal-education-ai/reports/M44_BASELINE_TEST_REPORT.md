# M4.4 Baseline Test Report (Pre-M4.4 Snapshot)

**Date:** 2026-12-09  
**Working Directory:** `C:/Project/video/server`  
**Baseline Git Commit:** `7851f90` (after M4.3 + Binary Search HUD + merged Create Evidence Mode)

## 1. TypeScript Check
- Command: `npm run typecheck` (`tsc --noEmit -p tsconfig.json`)
- Exit Code: `0` (**0 errors**)

## 2. Full Server Test Suite
- Command: `npm test` (`tsx --test src/**/*.test.ts`)
- Total Tests: **1309**
- Total Suites: **328**
- Passed: **1308**
- Failed: **0**
- Cancelled: **0**
- Skipped: **1** (pre-existing opt-in env test)
- Duration: **73,572.5 ms**

## 3. Baseline Contract
All 1308 passing server tests (including M1–M4.3, domain scientific consistency, M4.1.1 encode/quality gates, and Binary Search HUD regressions) must remain green after M4.4 implementation.
