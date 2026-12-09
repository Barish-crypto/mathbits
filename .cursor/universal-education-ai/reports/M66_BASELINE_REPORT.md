# M6.6 Baseline Report (Pre-Implementation Snapshot)

**Version:** M6.6 (Baseline from M6.5 commit `8114d09`)  
**Date:** 2026-12-09

## 1. Verified Regression Baseline Before M6.6 Changes

| Workspace | Check | Baseline Count | Status |
|---|---|---|---|
| `video/server` | `npx tsc --noEmit` | `0` errors | PASS |
| `video/server` | `npm test` | `1,378` tests (`1,377` pass, `0` fail, `1` pre-existing skip) | PASS |
| `video/dashboard` | `npx tsc --noEmit` | `0` errors | PASS |
| `video/dashboard` | `npm test` | `148` tests (`148` pass, `0` fail) | PASS |
| `video/dashboard` | `npm run build` | Exit `0` | PASS |
| `UEAI` | `npm run audit-fs` + `npm test` | `15/15` skills, `135/135` pass | PASS |

## 2. Host Hardware Baseline (Measured via `node:os`)

- Local CPU-only Windows workstation (`gpuAvailable: false`; GPU acceleration honestly reported as unsupported).
- Safe bounded concurrency defaults must be derived from measured `os.cpus().length` and `os.freemem()` so live multi-job experiments never overwhelm host RAM or CPU.

## 3. Existing Database Schema Baseline

- SQLite (`node:sqlite` `DatabaseSync` at `video/server/src/db/index.ts`) holds:
  - Core app tables
  - M6.2 tables (`m62_*`)
  - M6.4 tables (`m64_*`)
  - M6.5 tables (`m65_*`)
- M6.6 will add additive `m66_*` tables only — zero destructive migrations, zero modifications to existing table columns.
