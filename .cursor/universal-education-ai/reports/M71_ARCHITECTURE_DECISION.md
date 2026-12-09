# M7.1 — Architecture Decision Record (Phase A)

## ADR-M71-01: Modular Universal Topic Understanding Engine (`server/src/m71/`)
- **Decision**: Implement M7.1 inside `C:/Project/video/server/src/m71/` as a cohesive, extensible TypeScript intelligence package composed of:
  1. `types.ts` — Full typed contracts for Phases B–L (`TopicUnderstanding`, `DomainDefinition`, `DecomposedConcept`, `PrerequisiteGraph`, `ComplexityAnalysis`, `MisconceptionRecord`, `KnowledgeGapRecord`, `RepresentationRecommendation`, `TopicUnderstandingPlan`, `SkillLifecycleEntry`).
  2. `domainIntelligence.ts` — Extensible 17-domain universal registry that wraps live M4.2 `detectDomain()` & `domainCapabilityMatrix()` and adds multi-domain scoring (primary, supporting, cross-domain relationships, uncertain classification).
  3. `conceptAndPrereq.ts` — Concept decomposition with canonical IDs & alias resolution (never blind string-similarity merging), 12 typed concept relationships, and deterministic prerequisite DAG builder with DFS cycle detection, required vs. optional edges, prerequisite depth, independent concepts, and formal-derivation flags.
  4. `analysisEngines.ts` — Explainable 9-factor complexity scoring (separating measured facts, deterministic structural estimates, model judgments, and unknowns), misconception analyzer (evidence basis + uncertainty), knowledge gap classifier (strictly distinguishing `GENUINE_KNOWLEDGE_GAP` vs `UNRESEARCHED_INFORMATION`), and honest M4.2/M4.4 visual representation recommender.
  5. `understandingEngine.ts` — Orchestrates Phases B–K, integrates M1 canonical skill registry (`skills.registry.json`) with honest 6-stage lifecycle tracking (never fabricating host receipts), optional local Ollama provider hook with deterministic fallback, M6.4 artifact persistence, M6.5 provenance recording, and M6.10 prompt-injection screening.
  6. `index.ts` — Public exports + shared singleton factory (`getSharedM71Engine({ db })`).
- **API & UI Integration**:
  - Expose authenticated `/api/v1/understanding/*` endpoints in `server/src/m69/router.ts` (reusing M6.9 envelopes, RBAC, M6.10 security guards) + enrich `POST /api/v1/create/plan` with `topic_understanding`.
  - Integrate non-blocking M7.1 Topic Understanding preview & optional inline edit into `dashboard/src/components/CreateUnifiedStudio.tsx`.
- **Rationale**: Zero duplicate graphs/claims/skills/security layers, 100% free/local-first deterministic core with optional local model augmentation, strictly stops before M7.2 research execution.
