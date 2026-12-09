# M7.2 Research Dashboard Report

- **Milestone:** M7.2 — Deep Research Intelligence Engine
- **Dashboard Page:** `C:/Project/video/dashboard/src/app/research/page.tsx` (`data-testid="m72-research-dashboard"`)
- **API Proxy:** Existing authenticated `/api/v1/[...path]` proxy routing directly to `/api/v1/research/*`
- **Smoke Test:** `C:/Project/video/dashboard/src/lib/dashboardSmoke.test.ts` (160/160 dashboard tests passing)
- **Production Build:** `next build` exited `0` (`/research` compiled cleanly at `5.46 kB`)

## 1. Integrated Dashboard Views

All Phase O views are integrated into the unified `/research` page:
1. **Free & Local Research Providers** (`/api/v1/research/providers` — displays capability scope & `$0` cost transparency).
2. **Research Run Launcher & Persisted Run History** (`OVERVIEW`/`STANDARD`/`DEEP`, offline toggle, `Idempotency-Key` header, persisted run selector via `GET /api/v1/research/runs`).
3. **Plan & M6.2 Task DAG Tab** — displays research questions with rationales + M6.2 workflow ID, node/edge counts, DAG validity, task statuses, attempts, and discovered source counts.
4. **Source Register & 12-Dimension Quality Tab** — displays source category, honest `retrieval_status`, `inspected_scope`, DOI/URL, quality assessment, limitations, and authorized non-destructive metadata annotation input (`POST /api/v1/research/runs/:id/sources/:sourceId/annotate`) with explicit notice that immutable source evidence cannot be rewritten.
5. **Evidence Explorer Tab** — displays verbatim retrieved passages (`<blockquote>`), evidence type, scope, independent-evidence warning, location, and SHA256 hash.
6. **Claim Explorer Tab** — displays claims, verification status, category, independent source counts, linked source/evidence IDs, and M6.5 claim IDs.
7. **Contradictions Tab** — displays category, resolution status, Claim A vs Claim B, difference description, and possible explanation.
8. **Gaps & Completeness Tab** — displays completeness status, answered/partial/unanswered counts, citation validation badge, and severity-ranked knowledge gaps.
9. **17-Section Synthesis Tab** — explicitly surfaces `retrieved_fact_vs_synthesis_boundary` and `epistemic_notice`, clearly separating verbatim retrieved findings from synthesized executive summary.
10. **Provenance Chain Tab** — displays real M6.4 Artifact ID + SHA256 hash, M6.8 Trace ID, and M6.5 Source/Evidence/Claim IDs.
