# M7.2 Test & Regression Report (Phase R)

- **Date:** 2026-12-10
- **Test File:** `C:/Project/video/server/src/m72/m72.test.ts`
- **Dashboard Smoke Test:** `C:/Project/video/dashboard/src/lib/dashboardSmoke.test.ts`

## 1. Execution Results

| Suite | Command | Passed | Failed | Exit Code |
|---|---|---:|---:|---:|
| M7.2 TypeScript Check (`src/m72/*` + `src/m69/router.ts`) | `npx tsc --noEmit` (filtered `m72\|m69/router`) | 0 errors | 0 | 0 |
| M7.2 Unit, Security & Integration Suite | `npx tsx --test src/m72/m72.test.ts` | **10 / 10** | 0 | 0 |
| Full Backend Regression (`m72`, `m71`, `m610`, `m69`, `m671`, `m65`, `m64`, `domains`) | `npx tsx --test src/m72/m72.test.ts src/m71/m71.test.ts src/m610/m610.test.ts src/m69/m69.test.ts src/m671/m671.test.ts src/m65/m65.test.ts src/m64/m64.test.ts src/domains/domains.test.ts` | **81 / 81** | 0 | 0 |
| Dashboard Unit & Smoke Suite (incl. M7.2 `/research` test) | `npm test` (`C:/Project/video/dashboard`) | **160 / 160** | 0 | 0 |
| Dashboard Production Build | `npm run build` (`next build`) | Compiled cleanly | 0 | 0 |
| Live Phase Q 6-Domain Research Experiments | `npx tsx scripts/m72-live-experiments.mts` | **6 / 6** | 0 | 0 |

## 2. Phase R Coverage Matrix

1. Research plan generation & M7.1 question decomposition — **PASS** (Test 1)
2. M6.2 DAG validation (`dag_valid: true`) & deduplication — **PASS** (Test 1, Test 9)
3. Pure-Node uncompressed & `FlateDecode` PDF page-level extraction + encrypted PDF guard — **PASS** (Test 2)
4. Local document ingestion + path-traversal blocking + missing-file `UNAVAILABLE` — **PASS** (Test 3)
5. SSRF blocking (`127.0.0.1`, `169.254.169.254`), HTTP 403 `ACCESS_DENIED`, malicious `<script>`/prompt-injection sanitization — **PASS** (Test 4)
6. Duplicate DOI, duplicate title & copied content lineage exclusion — **PASS** (Test 5)
7. Evidence extraction (`ANALOGY` → `is_independent_evidence: false`, zero fabricated page numbers) & 12-dimension Source Quality evaluation (abstract-only capped at `USEFUL_WITH_LIMITATIONS`) — **PASS** (Test 6)
8. Contradiction detection (`NUMERICAL_DISAGREEMENT` → `UNRESOLVED`/`DISPUTED`, `DEFINITIONS_DIFFER` → `EXPLAINED_BY_CONTEXT`) — **PASS** (Test 7)
9. Adversarial fabricated citations (`src-fabricated-999`, `ev-fabricated-999`, invalid DOI, unretrieved `DISCOVERED` citation) — **PASS** (Test 8)
10. Provider HTTP 503 failure + retry/recovery, M6.4 `RESEARCH_DOCUMENT` artifact, M6.5 sources/evidence/claims persistence, M6.8 telemetry trace, idempotency replay, immutable evidence guard on source annotation, and M6.9 JWT/RBAC/403 cross-user isolation — **PASS** (Test 9 & Test 10).
