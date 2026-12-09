# M6.2 Architecture Report — Universal Workflow Engine

**Version:** M6.2  
**Date:** 2026-12-09  
**Source Package:** `C:/Project/video/server/src/m62/`

## 1. Separation of Responsibilities (Zero Duplication of M6.1)

- **M6.1 Job Control Plane (`src/m6/jobControlPlane.ts`)** remains the sole owner of job records (`job.json`), idempotency keys, job locks, job-level 18-state lifecycle, Completion Gate, and job audit history.
- **M6.2 Universal Workflow Engine (`src/m62/`)** owns versioned `WorkflowDefinition` graphs, static DAG validation, deterministic topological planning, bounded parallel node dispatch, safe typed condition branching, categorized retries & failure policies, nested subworkflows, persistent workflow execution state, checkpoints, and race-safe pause/resume/cancel.

## 2. Module Layout (`C:/Project/video/server/src/m62/`)

| File | Responsibility |
|---|---|
| `types.ts` | Strongly typed `WorkflowDefinition`, `WorkflowNode`, `WorkflowEdge`, 8 node types, 5 execution modes, 12 workflow states, 10 node states, 8 error categories, 5 failure policies, typed `ConditionExpression` AST, checkpoints, events |
| `conditionEvaluator.ts` | Pure deterministic AST validator & evaluator (`EQUALS`, `NOT_EQUALS`, `GREATER_THAN`, `LESS_THAN`, `IN`, `EXISTS`, `AND`, `OR`, `NOT`), blocking prototype paths and arbitrary JS |
| `dagValidator.ts` | Pre-execution static validator with structured `WorkflowValidationDiagnostic[]` (`error_code`, `node_id`, `edge_ref`, `explanation`, `suggested_correction`) + deterministic Kahn topological sort & parallel waves |
| `executionStore.ts` | Atomic filesystem persistence under `outputs/m6/workflows/{definitions,executions}/` + `sanitizeExecutionForApi()` stripping local paths & secrets |
| `workflowEngine.ts` | `UniversalWorkflowEngine`: bounded worker pool, deduplicated node dispatch, retry/failure engine, subworkflow recursion/depth guard, artifact-verified resume, race-safe cancellation discarding late worker results |
| `templates.ts` | 8 versioned educational video templates + 3 reusable subworkflows (`subwf-research-v1`, `subwf-scientific-validation-v1`, `subwf-independent-qa-v1`) |
| `handlers.ts` | Real production handlers delegating directly to M4.2 (`runDomainPipeline`), M5 (`runAutonomousResearch`, `buildExplanationPlan`, `M5AutonomousIntelligenceSystem`), M6.1 (`M6JobControlPlane`, `M6ArtifactRegistry`, `M6ResourceScheduler`) |
| `index.ts` | Public exports + `createM62WorkflowRuntime()` & `getSharedM62WorkflowRuntime()` |
| `m62.test.ts` | Unit, integration, race-safety, resume, and API RBAC test suite (9/9 passing) |
