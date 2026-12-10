# Maintenance Data & Storage Hygiene Report

- **Date:** 2026-12-10
- **Mode:** `STRICT MAINTENANCE MODE` (Report-only for historical/ambiguous artifacts; **zero** user content or production history deleted)

---

## 1. Storage Footprint Inventory (`VERIFIED`)

| Directory | Total Size | File Count | Classification | Status |
|---|---:|---:|---|---|
| `video/server/data/` | `613.27 MB` | `11,043` | Database, caches, QA probes, experiment outputs | `WARNING` (reviewable historical folders below) |
| `video/server/outputs/` | `406.16 MB` | `7,662` | Rendered video outputs across M4/M6/M7 | `WARNING` (historical renders — preserve by default) |
| `video/dashboard/.next/` | `245.45 MB` | — | Regenerable Next.js production build cache | `VERIFIED` (safe to rebuild via `npm run build`) |
| `video/server/dist/` | `2.48 MB` | — | Compiled backend JS output | `VERIFIED` (regenerable via `npm run build`) |
| `video/docs/` | `0.26 MB` | — | System & maintenance documentation | `VERIFIED` |

---

## 2. Largest Subdirectories in `video/server/data/` (Report-Only)

| Subdirectory / File | Size | Ownership & Reference Check | Cleanup Recommendation | Status |
|---|---:|---|---|---|
| `m89_exports/` | `194.30 MB` | Untracked demo/export bundles from M8.9 validation | **Report-only** — archive or prune manually after confirming no active exports reference them | `WARNING` |
| `quality_probes/` | `40.69 MB` | Untracked M3.01 benchmark renders | **Report-only** — safe candidate for manual archival once benchmark no longer needed | `WARNING` |
| `m31_domains_qa/` | `39.20 MB` | Historical domain QA evidence | **Report-only** — retain or archive externally | `WARNING` |
| `visual_asset_cache/` | `38.91 MB` | Reusable visual asset cache | **Keep** — actively accelerates local rendering | `VERIFIED` |
| `reel_factory.db` | `30.16 MB` | Primary SQLite production database (`wal` mode, `integrity_check: ok`) | **Never delete**; back up prior to any future retention pruning | `VERIFIED` |
| `m78_live_experiments/` | `29.10 MB` | Untracked M7.8 live experiment artifacts | **Report-only** | `WARNING` |
| `m710_live_experiments/` | `26.39 MB` | Untracked M7.10 live experiment artifacts | **Report-only** | `WARNING` |
| `music/` | `21.92 MB` | Local royalty-free background music assets used by M8.11 & M14 | **Keep** — required runtime asset | `VERIFIED` |
| `m31_e2e_validation/` | `21.36 MB` | Historical E2E validation artifacts | **Report-only** | `WARNING` |
| `debug_ab9cc2_postfix*/` | `18.54 MB+` | Untracked debug reproduction outputs | **Report-only** — safe manual cleanup candidate after confirming debug ticket closed | `WARNING` |
| `m811_autonomous/` | `15.25 MB` | M8.11 autonomous production runs & manifests | **Keep** — active production history | `VERIFIED` |
| `production_qa/` | `14.00 MB` | Production QA reports & media probes | **Keep / archive manually** | `WARNING` |

---

## 3. Largest Subdirectories in `video/server/outputs/` (Report-Only)

| Subdirectory | Size | Recommendation | Status |
|---|---:|---|---|
| `outputs/m43/` | `252.61 MB` | Historical M4.3 video outputs — preserve unless explicitly archived by operator | `WARNING` |
| `outputs/m64_artifacts/` | `76.80 MB` | Referenced by `m64_artifacts` table (`1,229` rows) — **do not delete raw files without registry reconciliation** | `VERIFIED` |
| `outputs/m75_experiments/` | `25.41 MB` | Historical M7.5 experiment outputs — report-only | `WARNING` |
| `outputs/m6/` | `15.44 MB` | M6 pipeline outputs — report-only | `WARNING` |
| `outputs/m77_experiments/` | `14.29 MB` | Historical M7.7 experiment outputs — report-only | `WARNING` |
| `outputs/m42/` | `12.35 MB` | Historical M4.2 outputs — report-only | `WARNING` |

---

## 4. Actions Taken

- **Zero destructive deletions performed.** All temporary test directories created during the Phase 7 M8.11 smoke test were isolated under OS temp (`%TEMP%`) and cleaned automatically upon exit.
- **No database rows deleted or schemas altered.**
