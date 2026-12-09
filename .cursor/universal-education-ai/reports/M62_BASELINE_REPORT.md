# M6.2 Phase A — Baseline Report

**Baseline Commit:** `6406a1c` (`feat(m6): Universal Knowledge-to-Video Operating System (M6.0)`)  
**Date:** 2026-12-09

## Verified Pre-M6.2 Baseline Measurements

| Component | Command | Measured Result |
|---|---|---|
| `video/server` type-check | `npx tsc --noEmit` | 0 errors |
| `video/server` regression suite | `npm test` | **1,359 tests** (`1,358 pass`, `0 fail`, `1 pre-existing skip`) |
| `video/server` M6.0/M6.1 suite | `node --import tsx --test src/m6/m6.test.ts` | **12/12 pass** (`0 fail`) |
| `video/dashboard` type-check | `npx tsc --noEmit` | 0 errors |
| `video/dashboard` unit tests | `npm test` | **145/145 pass** (`0 fail`) |
| `video/dashboard` Next.js build | `npm run build` | **184/184 routes compiled**, exit code `0` |
| `universal-education-ai` skills audit | `npm run audit-fs` | **15/15 canonical skills ok** |
| `universal-education-ai` regression suite | `npm test` | **135/135 pass** (`0 fail`) |

## Baseline Gaps Addressed by M6.2

1. M6.0 `M6WorkflowEngine` stored execution state only in process memory (not resumable across restarts).
2. Parallel execution in M6.0 used unbounded `Promise.all` within a wave rather than a configurable concurrency pool.
3. Conditional branching used non-serializable JS closures instead of a validated safe condition AST.
4. No typed `WorkflowEdge`, no structured error-coded DAG validation diagnostics, no reachability or contract-compatibility checks.
5. No categorized error retry policies (`TRANSIENT`/`RESOURCE`/`SCIENTIFIC`/`SECURITY`/etc.) or node failure policies (`FAIL_FAST`, `CONTINUE_INDEPENDENT_BRANCHES`, `SKIP_OPTIONAL_NODE`, `REQUIRE_APPROVAL`, `MARK_PARTIAL`).
6. No nested subworkflows with version pinning, input/output mapping, depth limits, or recursion prevention.
7. No artifact-integrity-verified resume or race-safe cancellation guarding against late worker responses.
8. No dedicated `/api/m6/workflows/*` endpoints or live interactive workflow graph inspector in `/m6`.
