# M6.7 — Test & Regression Report

**Date:** 2026-12-09

## 1. Test Results vs M6.6 Baseline

| Suite | M6.6 Baseline | M6.7 Result | Delta | Regressions |
|---|---|---|---|---|
| `video/server` `npx tsc --noEmit` | `0` errors | `0` errors | `0` | None |
| `video/server` `npm test` | `1,381` tests (`1,380` pass, `0` fail, `1` pre-existing skip) | **`1,388` tests (`1,387` pass, `0` fail, `1` pre-existing skip)** | `+7` M6.7 tests | **0** |
| `video/dashboard` `npx tsc --noEmit` | `0` errors | `0` errors | `0` | None |
| `video/dashboard` `npm test` | `149` pass, `0` fail | **`150` pass, `0` fail** | `+1` M6.7 smoke test | **0** |
| `video/dashboard` `npm run build` | `191/191` routes | **`193/193` routes** | `+2` static/API routes | **0** |
| `UEAI` `npm run audit-fs` | `15/15` skills | **`15/15` skills** | `0` | **0** |
| `UEAI` `npm test` | `135/135` pass | **`135/135` pass** | `0` | **0** |

## 2. M6.7 Dedicated Test Coverage (`src/m67/m67.test.ts` — 7/7 Pass)

1. 68-template library seeding across all 9 disciplines & honest `UNSUPPORTED` domain verification (`ENGINEERING`, `EARTH_SCIENCE_GEOGRAPHY`, `ECONOMICS` have `0` `IMPLEMENTED`).
2. 6-layer validation engine (`STRUCTURAL`, `WORKFLOW`, `DOMAIN`, `KNOWLEDGE`, `RESOURCE`, `QUALITY`) rejecting `UNSUPPORTED`-as-`IMPLEMENTED`, GPU/VRAM on CPU-only host, broken semver, and disabled claim provenance.
3. Immutable versioning (`M67_IMMUTABLE_ACTIVE_VERSION`), new semver creation, version diff comparison, rollback-as-new-version, and M6.4 Artifact Registry snapshot persistence.
4. 14-component typed composition compiling to M6.2 `WorkflowDefinition` DAGs and rejecting missing dependencies.
5. 10-step adaptive template selection across Math, Physics, Biology, CS (`EXACT_MATCH`) and Economics (`UNSUPPORTED`, `executable: false`).
6. M6.6 multi-job execution integration, historical version pinning after newer version activation, `MEASURED`/`ESTIMATED`/`UNKNOWN` performance separation (no fabricated audience metrics), blocked execution on `UNSUPPORTED` templates, and bounded recommendations (`auto_applied: false`, `PENDING_REVIEW`).
7. API RBAC enforcement (`viewer` → `200` on read/plan preview, `403` on version mutation and recommendation generation; `admin` → `201`).
