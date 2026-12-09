# M6.4 Phase A — Storage & Test Baseline Report

**Date:** 2026-12-09  
**Baseline Commit:** `499b8b4` (post-M6.2)

## 1. Test Baseline (Prior to M6.4 Changes)

| Package | Command | Baseline Count | Status |
|---|---|---|---|
| `video/server` | `npx tsc --noEmit` | `0` errors | PASS |
| `video/server` | `npm test` | `1,368` tests (`1,367` pass, `0` fail, `1` skip) | PASS |
| `video/dashboard` | `npx tsc --noEmit` | `0` errors | PASS |
| `video/dashboard` | `npm test` | `146` tests (`146` pass, `0` fail) | PASS |
| `video/dashboard` | `npm run build` | `187` routes compiled | PASS |
| `universal-education-ai` | `npm run audit-fs` + `npm test` | `15/15` skills, `135/135` pass | PASS |

## 2. On-Disk Storage Layout Baseline (`C:/Project/video/server/`)

- `data/reel_factory.db` (+ `-wal`, `-shm`): SQLite database (WAL mode, `foreign_keys = ON`).
- `outputs/free/`: Legacy free-produce video outputs.
- `outputs/m4/` – `outputs/m45/`: Historical M4.x production & AI Director job directories.
- `outputs/m5/`: M5 autonomous intelligence & experiment memory records.
- `outputs/m6/`: M6.0/M6.1/M6.2 persistent jobs (`jobs/<jobId>/`), flat artifact index (`artifacts/registry.json`, `artifacts/blobs/`), observability logs, and workflow executions (`workflows/`).
- `outputs/m62_live/`: Verified Phase O M6.2 live workflow runs including 3 freshly rendered MP4s (`Fourier series`, `Electromagnetic induction`, `Neural network learning`).

## 3. Existing Limitations Identified

- Flat `registry.json` rewrites the whole file non-transactionally without concurrency locks or SQLite query indexes.
- Existing `M6ArtifactRecord.validationStatus` collapses semantic validity and file integrity into 3 states (`VALID | INVALID | UNVERIFIED`), with no explicit `HUMAN_APPROVED` separation.
- No reference-count table for shared content blobs across tenants/jobs.
- No FFprobe media metadata table or parser attached to registered artifacts.
- No `/api/m6/artifacts/:id/download` authorized stream endpoint with MIME/path-containment enforcement.
