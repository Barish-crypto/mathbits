# M6 Test & Regression Report (Phase O)

**Date:** 2026-12-09  
**Baseline Reference:** `M6_BASELINE_REPORT.md` (M5.0 commit `2f7a13a`)

## 1. Full Regression Comparison

| Suite | M5.0 Baseline | M6.0 Current | Delta | Failures | Status |
|---|---|---|---|---|---|
| `video/server` (`npm test`) | 1,347 tests (1,346 pass, 0 fail, 1 skip) | **1,359 tests (1,358 pass, 0 fail, 1 skip)** | **+12 new M6 tests** | **0** | **PASS** |
| `video/server` (`npx tsc --noEmit`) | 0 errors | **0 errors** | 0 | **0** | **PASS** |
| `video/dashboard` (`npm test`) | 144/144 pass | **145/145 pass** | **+1 M6 smoke test** | **0** | **PASS** |
| `video/dashboard` (`npx tsc --noEmit`) | 0 errors | **0 errors** | 0 | **0** | **PASS** |
| `video/dashboard` (`npm run build`) | 179/179 routes | **184/184 routes** | **+5 M6 routes** | **0** | **PASS** |
| `universal-education-ai` (`npm test`) | 135/135 pass | **135/135 pass** | 0 | **0** | **PASS** |
| `universal-education-ai` (`audit-fs`) | 15/15 skills ok | **15/15 skills ok** | 0 | **0** | **PASS** |

## 2. New M6 Tests Verified (`src/m6/m6.test.ts` — 12/12 PASS)

1. Job Control Plane: persistent idempotent creation, strict state transitions, refusal to complete without artifacts/QA, exclusive lock acquisition/release.
2. Workflow Engine DAG validation: cycle detection + parallel wave grouping.
3. Workflow Engine execution: parallel wave execution, conditional node skipping, reverse-order compensation on failure.
4. Resource Scheduler: concurrency caps, priority ordering, backpressure queue limits, honest `gpuAvailable: false`.
5. Artifact Registry: SHA256 blob deduplication, non-overwriting version history, tamper detection.
6. Template System: 10 versioned templates with `engineering`, `geography`, `economics` explicitly marked `UNSUPPORTED`.
7. Security Guard: secret redaction in logs, path-traversal blocking, cross-owner access denial, topic input validation.
8. Recovery Engine: stale lock release, interrupted job detection (`PARTIAL`), permanent scientific failure non-retry guarantee.
9. Strategy Reuse: skips failed M5 experiment configs, selects validated domain templates with rationale.
10. M4.4 3D Scientific Motion Sync: verifies `fourier_series`, `electromagnetic_induction`, and `neural_learning`.
11. Multi-Job Batch Isolation & Traceability: isolated workspaces, failure isolation (`BLOCKED` job does not affect sibling `COMPLETED` jobs), 10-link traceability + unsupported claim flagging.
12. API Authorization & Path Traversal: `requireAuth` 401 enforcement, owner 200 on `/api/m6/status`, path-traversal 400 on `/api/m6/jobs/..%2F..%2Fsecret`, viewer 403 on `POST /api/m6/recovery/sweep`.

No existing regression tests were deleted or weakened.
