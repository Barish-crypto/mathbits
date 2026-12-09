# M7.2 — Research Gap Analysis

**Date:** 2026-12-10

| Capability Area | Pre-M7.2 Status | Gaps Filled by M7.2 |
|---|---|---|
| M7.1 → Research Planning | M7.1 emits `research_requirements` & `UNRESEARCHED_INFORMATION` gaps, but no structured `ResearchPlan` consumer existed. | Build typed `ResearchPlan` + 12-type `ResearchQuestion` generator directly consuming M7.1 `TopicUnderstandingPlan`. |
| Task Decomposition & DAG | Legacy `research/workflow.ts` ran a flat sequential call; not wired to M6.2 DAG engine. | Decompose questions into deduplicated `ResearchTask` DAGs validated by M6.2 `validateWorkflowDefinition`, with bounded concurrency, retries, cancellation, checkpointing, and partial completion. |
| Universal Source Discovery | Only OpenAlex + Crossref + localCorpus existed; missing arXiv, PubMed, Wikipedia, public HTML, and local PDF extraction. | Build extensible 6-provider registry reusing OpenAlex & Crossref and adding arXiv, PubMed, Wikipedia, Public HTML (SSRF-guarded), and Local Document/PDF page extractor. |
| Honest Retrieval States | Legacy adapters conflated discovery with retrieval. | Explicitly track all 8 states (`DISCOVERED`, `RETRIEVAL_REQUESTED`, `RETRIEVED`, `PARTIALLY_RETRIEVED`, `ACCESS_DENIED`, `UNAVAILABLE`, `FAILED`, `NOT_ATTEMPTED`) and never treat snippets/abstracts as full-text review. |
| Evidence Extraction & Quality | No structured 13-type `EvidenceItem` or multi-dimensional non-numeric source quality evaluation. | Build explainable multi-dimensional source evaluator (`HIGH_CONFIDENCE_SOURCE` .. `UNSUITABLE_SOURCE`) + 13-type evidence extractor distinguishing `MODEL_OUTPUT`/`ANALOGY` from independent evidence. |
| Cross-Source Synthesis & Contradictions | Legacy contradiction detector was heuristic-only without lineage dedupe or 9-category taxonomy. | Implement source-lineage/duplicate-copy detection, 9-category contradiction detector preserving unresolved disagreements without majority-voting, and 17-section `ResearchDocument`. |
| M6.4/M6.5/M6.8/M6.9/Dashboard | Legacy `/api/research/*` lacked M6.9 v1 auth/RBAC/idempotency, M6.4/M6.5 persistence, and rich dashboard explorer. | Expose full `/api/v1/research/*` API suite, persist to M6.4 + M6.5, emit M6.8 telemetry, and upgrade `/research` dashboard with full live M7.2 explorer. |
