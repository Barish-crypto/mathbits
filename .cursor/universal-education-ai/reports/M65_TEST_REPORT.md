# M6.5 Test & Regression Report

**Version:** M6.5  
**Date:** 2026-12-09

## 1. Regression Comparison vs M6.4 Baseline

| Workspace / Suite | M6.4 Baseline | M6.5 Result | Delta | Status |
|---|---|---|---|---|
| `video/server` (`npx tsc --noEmit`) | `0` errors | `0` errors | `0` | PASS |
| `video/server` (`npm test`) | `1,375` total (`1,374` pass, `0` fail, `1` skip) | **`1,378` total (`1,377` pass, `0` fail, `1` skip)** | `+3` M6.5 tests, `0` regressions | PASS |
| `video/dashboard` (`npx tsc --noEmit`) | `0` errors | `0` errors | `0` | PASS |
| `video/dashboard` (`npm test`) | `147` pass, `0` fail | **`148` pass, `0` fail** | `+1` M6.5 smoke test | PASS |
| `video/dashboard` (`npm run build`) | Exit `0` | **Exit `0`** (all routes compiled cleanly) | `+3` API routes | PASS |
| UEAI (`npm run audit-fs`) | `15/15` skills `ok: true` | **`15/15` skills `ok: true`** | `0` | PASS |
| UEAI (`npm test`) | `135` pass, `0` fail | **`135` pass, `0` fail** | `0` | PASS |

## 2. M6.5 Dedicated Test Coverage (`video/server/src/m65/m65.test.ts` + `video/dashboard/src/lib/dashboardSmoke.test.ts`)

### Positive Coverage
- All 18 entity types & 15 relation types persisted and queried.
- Source classification (`PRIMARY_SOURCE` … `UNVERIFIED_MATERIAL`) and strict provenance.
- Many-to-many claim-to-scene & claim-to-video mappings across all 11 traceability stages.
- Script traceability classification (`FACT`, `DERIVATION`, `MODEL`, `ANALOGY`, `NARRATIVE_TRANSITION`, etc.).
- Scene traceability & M4.2 real domain plugin visual validation (`physics:electromagnetic_induction` verified after root-cause fix).
- Temporal traceability bound to actual FFprobe MP4 duration.
- Contradiction detection, claim versioning (`v1 → v2`), M6.4 stale-artifact impact propagation (`auto_modified_artifacts: false`), and historical video knowledge state reconstruction (`v1`).
- Scientific review gate verdicts and honest `human_review_status: "NOT_VERIFIED"`.
- Dashboard API routes + `M65KnowledgeTraceabilityPanel` mounting and smoke assertions.

### Negative Cases Explicitly Verified
1. **Missing source** (`registerEvidence` with unknown `source_id` → throws `M65_MISSING_SOURCE`).
2. **Unsupported claim** (`registerClaim` with `VERIFIED` + empty evidence or `UNVERIFIED_MATERIAL` source → rejected).
3. **Invalid relation** (dangling target entity or unsupported `CAUSES` edge → rejected).
4. **Broken artifact reference** (`addTraceMapping` with nonexistent M6.4 `artifact_id` → throws `M65_BROKEN_ARTIFACT_REF`).
5. **Unsupported script equation & analogy misclassified as `FACT`** (detected by `analyzeScriptSegments`).
6. **Invalid video time range** (interval exceeding actual MP4 duration → flagged `EXCEEDS_VIDEO_DURATION`).
7. **Contradictory evidence / critical contradicted claim** (blocks `evaluateScientificGate` with `gate_decision: "BLOCKED"`, `verdict: "CONTRADICTED"`).
8. **API RBAC authorization** (`viewer` POST `/api/m6/traceability/claims` → `403 Forbidden`).

All existing assertions were preserved untouched. Zero tests weakened.
