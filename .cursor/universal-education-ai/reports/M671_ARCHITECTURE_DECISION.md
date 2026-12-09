# M6.7.1 — Architecture Decision Record (ADR)

**Version:** M6.7.1  
**Date:** 2026-12-10  
**Status:** APPROVED FOR IMPLEMENTATION

---

## 1. Architectural Principle: Unify Without Duplicating

M6.7.1 introduces **ZERO** duplicate job systems, workflow engines, renderers, artifact registries, or auth systems. Instead, it creates a clean integration package `video/server/src/m671/` that orchestrates the existing verified M6 and M4 engines:

```
CREATE UI (/create)
  ↓ POST /api/create/jobs (CreateVideoRequest)
M671UnifiedCreateService (server/src/m671/service.ts)
  ├── 1. Request Validation & Domain Capability Check (validation.ts)
  ├── 2. Auth & Ownership Guard (existing req.user + authorizeM6JobAccess)
  ├── 3. Idempotent Job Creation → M6.1 M6JobControlPlane
  ├── 4. Template Selection & Adaptive Plan → M6.7 UniversalTemplateEngine
  ├── 5. Multi-Job Queue Registration → M6.6 MultiJobAutonomousEngine
  ├── 6. Resource Leases → M6.3 M6ResourceScheduler
  ├── 7. Executable 19-Stage Conditional DAG → M6.2 UniversalWorkflowEngine (wf-m671-unified-create)
  │        └── Decoupled Stage Execution → M6ToM4ProductionAdapter (m4Adapter.ts)
  │              ├── M4.2 Domain Plugin & Scientific Model
  │              ├── M5 / M4.3 Research & Evidence Validation
  │              ├── M4.5 AI Director (Concept, Narrative, Visual Strategy, Camera)
  │              ├── M4.4 2D/3D Scientific Motion Engine
  │              ├── M4.3 Audio, Subtitles (SRT), Timeline & M4.1 FFmpeg Render
  │              └── M4.3/M4.4/M4.1 Independent Scientific & Technical QC
  ├── 8. Physical Artifact Registration + SHA256 Verification → M6.4 UniversalArtifactRegistry
  ├── 9. 10-Link Knowledge Lineage → M6.5 UniversalKnowledgeTraceabilityEngine
  └── 10. Persistent Snapshot + SSE Events → SQLite (m671_create_jobs) → Create Result View
```

---

## 2. Key Design Decisions

1. **Single Persistent Job Identity:** Every Create submission yields one `createJobId` bound 1:1 to its `m6JobId` (M6.1), `workflowExecutionId` (M6.2), and optional `m66JobId` (M6.6). No orphaned M4 job is ever created outside M6.
2. **Real M6.2 DAG with Conditional Domain Branches:** The 19 logical stages run inside M6.2's real `UniversalWorkflowEngine` (topological scheduling, checkpoints, typed conditions, categorized retries, pause/cancel race safety). Domain-specific nodes (e.g. `math_formula_validation`, `physics_simulation_check`, `biology_process_check`, `cs_state_transition_check`) execute conditionally via `ConditionExpression` without forcing identical steps across unrelated topics.
3. **Honest Scientific vs Technical Separation:** Technical rendering success (`final.mp4` valid + SHA256 verified) NEVER marks scientific accuracy as `VERIFIED` unless real verified claims & M4.2/M6.5 evidence exist. `PARTIAL`, `BLOCKED`, `FAILED`, `CANCELLED`, and `COMPLETED` remain strictly distinct.
4. **Honest Progress & Refresh Recovery:** Progress percentage and stage statuses are computed strictly from persisted M6.2 node states and SQLite `m671_create_jobs` rows — streamed via SSE (`GET /api/create/jobs/:id/events`) with polling fallback and URL `?jobId=` synchronization. Zero fake client timers.
5. **Backward Compatibility:** All existing M4.3/M4.5/M6 APIs, `/m43`, `/m45`, `/m6`, `/jobs` pages, and `dashboardSmoke.test.ts` invariants remain 100% intact. Existing legacy quick-links stay accessible as an optional secondary drawer on `/create`.
6. **Security & Ownership:** Uses existing `req.user` + `authorizeM6JobAccess(user, ownerId)`. Private jobs, artifacts, event streams, previews, and downloads strictly enforce owner/admin access and safe path validation (`isValidSafeId`, `assertPathWithinRoot`).
