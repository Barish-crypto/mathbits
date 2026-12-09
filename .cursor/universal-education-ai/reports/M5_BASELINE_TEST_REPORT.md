# M5 Baseline Test Report (Phase A — Pre-M5 Implementation)

**Date:** 2026-12-09  
**Git HEAD at Audit Start:** `3d06172` (M4.5 complete)

| Repository | Command | Suites | Tests | Pass | Fail | Skipped | TypeScript / Audit |
|------------|---------|--------|-------|------|------|---------|--------------------|
| UEAI Core (`C:/Project/.cursor/universal-education-ai`) | `npm run audit-fs` + `npm test` | `27` | `135` | `135` | `0` | `0` | `15/15` skills `ok: true` |
| Video Server (`C:/Project/video/server`) | `npx tsc --noEmit` + `npm test` (post-M4.5 verified baseline) | `342` | `1,332` | `1,331` | `0` | `1` | `tsc --noEmit`: 0 errors |
| Video Dashboard (`C:/Project/video/dashboard`) | `npx tsc --noEmit` + `npm test` | `24` | `143` | `143` | `0` | `0` | `tsc --noEmit`: 0 errors |

All baseline tests are green prior to M5 coding. Zero tests will be removed, skipped, or weakened.
