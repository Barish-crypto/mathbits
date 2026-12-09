# M7.2 — Deep Research System Audit Report

**Date:** 2026-12-10  
**Scope:** Actual code audit across M3, M5, M6 (M6.1–M6.10), M7.1, and existing `server/src/research/` adapters.

## 1. Audited Modules & Findings

### A. M3 Universal Knowledge Engine (`C:/Project/.cursor/universal-education-ai/src/knowledge/`)
- Contains 11 TypeScript modules (`ontology/ontology.ts`, `graph/graph.ts`, `research/sources.ts`, `evidence/evidence.ts`, `verification/claims.ts`, `reasoning/reasoning.ts`, `versioning/versioning.ts`, `service.ts`, `store.ts`, `types.ts`, `index.ts`).
- Establishes non-negotiable epistemic invariants: `consulted` boolean flag on sources, `CONTESTED` contradiction preservation, versioned claims, no invented DOIs/URLs.

### B. M5 Research Engine & Legacy Research Modules (`video/server/src/m5/researchEngine.ts`, `video/server/src/research/`)
- `m5/researchEngine.ts`: Contains local M4.2 concept seeds for selected curriculum topics (`derivative_tangent`, etc.), returning local domain model records rather than live multi-provider scholarly retrieval.
- `server/src/research/`: Already implements 18 modules including live free public scholarly adapters (`adapters/openAlex.ts`, `adapters/crossref.ts`), `adapters/localCorpus.ts`, `security.ts`, `claims.ts`, `contradict.ts`, `evaluate.ts`, `synthesize.ts`, `workflow.ts`.
- **Gap found:** Legacy `server/src/research/` is NOT integrated with M7.1 `TopicUnderstandingPlan`, lacks arXiv/Wikipedia/PubMed/local-PDF retrieval adapters, does NOT decompose tasks into M6.2 Workflow DAGs, does NOT persist into M6.4 CAS Artifact Registry or M6.5 Traceability Graph, and lacks M6.9 `/api/v1/research/*` authenticated + idempotent endpoints.

### C. M6 Control Plane, Workflow, Persistence, Observability & Security (`video/server/src/m6*`)
- **M6.1 / M6.2 (`m62/`):** Full DAG validator (`validateWorkflowDefinition`) and `UniversalWorkflowEngine` — ready for reuse as the M7.2 research task DAG engine (zero second DAG engine needed).
- **M6.4 (`m64/`):** Content-addressable SHA256 `UniversalArtifactRegistry` supporting `RESEARCH_BUNDLE`, `EXPLANATION_PLAN`, etc.
- **M6.5 (`m65/`):** `UniversalKnowledgeTraceabilityEngine` with SQLite-backed `registerSource`, `registerEvidence`, `registerClaim`, `createEntity`, `createRelation`, and strict enforcement that unconsulted sources CANNOT verify evidence.
- **M6.8 (`m68/`):** Telemetry store (`recordSpan`, `recordLog`) for observing provider failures and latency.
- **M6.9 (`m69/router.ts`):** Unified `/api/v1/*` envelope, JWT auth, RBAC, idempotency, pagination.
- **M6.10 (`m610/securityGuards.ts`):** Real SSRF URL validator (`validateResearchSourceUrl`), DOI format validator (`validateDoiReference`), and prompt-injection sanitizer (`sanitizeUntrustedResearchContent`).

### D. M7.1 Universal Topic Understanding Engine (`video/server/src/m71/`)
- Produces structured 16-section `TopicUnderstandingPlan` with normalized topic, 17-domain classification, concept decomposition, prerequisite DAG, complexity analysis, misconceptions, and explicit `UNRESEARCHED_INFORMATION` knowledge gaps specifically targeting M7.2 research handoff.
