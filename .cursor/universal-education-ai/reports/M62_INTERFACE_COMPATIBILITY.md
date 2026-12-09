# M6.2 Phase A — Interface Compatibility Matrix

**Date:** 2026-12-09  
**Design Principle:** Reuse M6.1 (`M6JobControlPlane`, `M6ArtifactRegistry`, `M6ResourceScheduler`, `securityGuard`) and M5/M4.5/M4.4/M4.3 production engines directly. Zero duplicate Job Control Planes.

| Target Interface | Source File | Compatibility with M6.2 | Integration Adapter / Contract |
|---|---|---|---|
| `M6JobControlPlane` | `server/src/m6/jobControlPlane.ts` | **COMPATIBLE** (`createJob`, `getJob`, `saveJob`, `transition`, `addCheckpoint`, `appendAudit`, `acquireLock`, `releaseLock`) | M6.2 `UniversalWorkflowEngine` accepts an optional `M6JobControlPlane` instance; every workflow node completion calls `addCheckpoint` and appends audit events; job terminal transitions respect `M6JobControlPlane` Completion Gate |
| `M6ArtifactRegistry` | `server/src/m6/artifactRegistry.ts` | **COMPATIBLE** (`registerContent`, `registerExistingFile`, `verifyArtifact`, `getArtifact`) | M6.2 checkpoints store `input_artifact_ids` and `output_artifact_ids`; Resume calls `verifyArtifact(id)` on every completed node's output artifact before trusting cached outputs |
| `M6ResourceScheduler` | `server/src/m6/resourceScheduler.ts` | **COMPATIBLE** (`acquire`, `release`, `getSnapshot`) | M6.2 bounded parallel worker pool honors `execution_policy.max_concurrency` and acquires `render` lease for heavy media rendering nodes |
| `securityGuard` | `server/src/m6/securityGuard.ts` | **COMPATIBLE** (`isValidSafeId`, `assertSafeId`, `authorizeM6JobAccess`, `redactSecrets`, `assertPathWithinRoot`) | All `/api/m6/workflows/*` routes enforce JWT auth, owner/admin RBAC, safe ID checks, and zero raw filesystem path exposure |
| `M6WorkflowEngine` (M6.0) | `server/src/m6/workflowEngine.ts` | **PRESERVED** (incompatible schema with M6.2 rich `WorkflowDefinition`) | Kept intact so all 12 M6.0 tests remain green; M6.2 lives cleanly in `server/src/m62/` and exports via `server/src/m62/index.ts` |
| `M5AutonomousIntelligenceSystem` | `server/src/m5/autonomousSystem.ts` | **COMPATIBLE** (`runAutonomousWorkflow`, `memory`, `close`) | Called by M6.2 workflow templates' production/rendering/QA nodes inside per-job isolated `workDir` |
| `runDomainPipeline` | `server/src/domains/index.ts` | **COMPATIBLE** | Called directly by M6.2 `domain_analysis` parallel branch node |
| `M5ResearchEngine` | `server/src/m5/researchEngine.ts` | **COMPATIBLE** | Called directly by M6.2 `research_collection` parallel branch node |
| `ApiRouter` | `server/src/api/routes.ts` | **COMPATIBLE** | Extend with `/api/m6/workflows/*` endpoints using existing `requireAuth` + `AuthUser` pattern |
| Dashboard `/m6` | `dashboard/src/app/m6/page.tsx` | **COMPATIBLE** | Extend `/m6` with live M6.2 Workflow Engine panel (templates, DAG graph, node statuses, validate/start/pause/resume/cancel/retry, node inspector, history) backed by `/api/m6/workflows/*` Next.js proxies |
