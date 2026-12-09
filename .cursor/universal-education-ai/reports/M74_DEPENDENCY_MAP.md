# M7.4 Dependency Map

| Upstream / Downstream Subsystem | Exact File Path(s) | Exact Symbol(s) Reused by M7.4 | Zero-Duplication Boundary |
|---|---|---|---|
| **M7.1 Topic Understanding** | `server/src/m71/index.ts`, `understandingEngine.ts` | `getSharedM71Engine`, `analyzeTopic` | Reuses concepts, prerequisite DAG, domain classification, 9-factor complexity & M1 skill routing |
| **M7.2 Deep Research** | `server/src/m72/index.ts`, `researchEngine.ts` | `getSharedM72Engine`, `getResearchRunById` | Reuses retrieved sources, evidence, claims, contradictions & completeness when `research_run_id` is linked |
| **M7.3 Scientific Reasoning** | `server/src/m73/index.ts`, `reasoningEngine.ts`, `mathReasoning.ts`, `physicsReasoning.ts`, `chemistryReasoning.ts` | `getSharedM73Engine`, `validateClaim`, `checkDimensionalConsistency`, `validateChemicalReaction` | Scientific accuracy HARD GATE — M7.4 invokes M7.3 to verify equations, numerical examples & core scientific claims |
| **M4.2 Domain Capabilities** | `server/src/domains/registry.ts` | `getDomainPlugin`, `detectDomain`, `listDomainPlugins` | Queries real `capabilityStatus` (`IMPLEMENTED`/`PARTIAL`/`UNSUPPORTED`) before recommending animations/simulations |
| **M4.3 / M6.7.1 Video Production** | `server/src/m43/orchestrator.ts`, `server/src/m671/service.ts` | `submitCreateJob`, `planCreateJob`, `M43Orchestrator` | Feeds `ExplanationPlan` guidance into real MP4 production — ZERO second rendering pipeline |
| **M4.5 AI Director** | `server/src/m45/types.ts`, `narrativeEngine.ts` | `M45NarrativeStructureId` alignment | Maps M7.4 explanation strategies cleanly onto M4.5 narrative structures |
| **M6.2 Workflow Engine** | `server/src/m62/dagValidator.ts` | `validateWorkflowDefinition` | Compiles & validates `wf-m74-<explanation_id>` DAG |
| **M6.4 Artifact Registry** | `server/src/m64/index.ts` | `getSharedM64Registry().registerArtifact` | Persists versioned immutable SHA256 `ExplanationPlan` JSON artifacts |
| **M6.5 Traceability Graph** | `server/src/m65/index.ts` | `getSharedM65Engine().registerSource/Evidence/Claim` | Preserves end-to-end source → evidence → claim → explanation traceability |
| **M6.8 Observability** | `server/src/m68/telemetryStore.ts` | `M68TelemetryStore.startSpan/finishSpan` | Tracks explanation planning, quality evaluation, and refinement spans |
| **M6.9 Unified API v1** | `server/src/m69/router.ts`, `openapi.ts` | `/api/v1/explanations/*` + `/api/v1/create/plan` integration | Exposes versioned, RBAC-enforced, OpenAPI-documented endpoints |
| **M6.10 Security Guards** | `server/src/m610/securityGuards.ts` | `sanitizeUntrustedResearchContent` | Blocks prompt injection in custom audience/topic fields |
