# M6.7.1 — Integration Gap Analysis Report

**Version:** M6.7.1  
**Date:** 2026-12-10

---

## 1. Identified Integration Gaps

| # | Gap Area | Concrete Finding | M6.7.1 Resolution |
|---|---|---|---|
| G1 | **Disconnected Entry Points** | `/create` called 6 distinct APIs; `free-produce` bypassed M6.1/M6.2/M6.4/M6.5/M6.7 entirely | Introduce `/api/create/*` unified backend facade backed by `M671UnifiedCreateService` so every Create submission creates ONE M6.1 job orchestrated through M6.7 → M6.2 → M6.3/M6.6 → M4 → M6.4 → M6.5 |
| G2 | **Missing Typed Create Contract** | No canonical `CreateVideoRequest` schema with validation, defaults & unsupported-option guard | Implement `CreateVideoRequest` + strict validator in `server/src/m671/validation.ts` |
| G3 | **Missing Decoupled M6→M4 Adapter** | `m62/handlers.ts` invoked `M5AutonomousIntelligenceSystem` as one monolithic node instead of exposing granular, stage-level M4 adapter contracts | Build `server/src/m671/m4Adapter.ts` (`M6ToM4ProductionAdapter`) exposing explicit contracts for all 17 M4 production operations, delegating to real M4.2, M4.3, M4.4, M4.5 & M4.1 modules |
| G4 | **Missing 19-Stage Unified Workflow DAG** | Existing M6.2 workflows had 8 coarse nodes; lacked explicit conditional domain branches & granular Create stages | Register executable M6.2 DAG `wf-m671-unified-create` (`server/src/m671/workflow.ts`) using M6.2 `UniversalWorkflowEngine` with typed `ConditionExpression` domain branches |
| G5 | **Incomplete M6.4 Artifact Registration** | M4.3/M4.5 wrote artifacts into local workdirs without registering all physical outputs (research, script, storyboard, scene graph, audio, SRT subtitles, final MP4, QC reports) into M6.4 `UniversalArtifactRegistry` | Adapter & finalizer register every produced physical file and JSON artifact into M6.4 with SHA256 & `verifyArtifact` integrity checks |
| G6 | **Incomplete M6.5 Traceability Bridge** | M4.3 claims/sources/segments were not automatically written into M6.5 `UniversalKnowledgeTraceabilityEngine` per Create job | Populate M6.5 sources, evidence, claims, script segments, scene traces & timeline intervals from real M4 outputs and evaluate via `evaluateJobTraceability` |
| G7 | **No Persistent Create Record / Refresh Recovery** | Refreshing `/create` cleared in-memory state; no SSE stream for live node progress | Persist `m671_create_jobs` in SQLite storing `CreateVideoRequest`, `m6JobId`, `workflowExecutionId`, `m66JobId`, `templateId/version`, `resourceAllocations`, `stageHistory`, `resultSnapshot`; expose `GET /api/create/jobs/:id` + SSE `GET /api/create/jobs/:id/events` |
| G8 | **Missing Production Controls & Idempotent Retry** | No pause/resume/cancel/retry-stage API for Create jobs; retrying risked duplicating completed artifacts | Expose `POST /api/create/jobs/:id/action` delegating to M6.1/M6.2/M6.6 with completed-stage artifact reuse so retries never duplicate completed outputs |
| G9 | **Missing Authorized Download & Result View** | No single Create Result payload combining MP4 preview, authorized download, FFprobe metadata, script, subtitles, storyboard, Scientific vs Technical QC, sources & artifact integrity | Add `GET /api/create/jobs/:id/video`, `GET /api/create/jobs/:id/download` (ownership + integrity checked), and unified `CreateJobResultView` inside `/create` |
| G10 | **Inconsistent Error Taxonomy** | Errors surfaced as unstructured strings across M4.3/M4.5/M6 | Standardize all 15 `M671ErrorCategory` codes with stage, diagnostics, retry eligibility, affected artifacts & recovery recommendation |
