# M6.7.1 — M6 to M4 Production Adapter Report

**File:** `C:/Project/video/server/src/m671/m4Adapter.ts`  
**Architecture Principle:** M6 controls orchestration, persistence, scheduling, and artifact governance; M4 performs actual domain modeling, research, direction, animation, audio synthesis, rendering, and QC. Neither layer reaches into the other's internals.

## 1. Clean Adapter Boundary (`M6ToM4ProductionAdapter`)

Every adapter call returns a strongly typed `M671AdapterStageContract` containing:
- `stage_id`, `stage_name`, `service_owner` (`"M4"`)
- `input_summary`, `output_summary`
- `status` (`SUCCEEDED`, `FAILED`, `BLOCKED`, `UNSUPPORTED`)
- `error` (`M671ErrorDetail | null`)
- `duration_ms`, `started_at`, `completed_at`
- `artifact_refs`, `provenance`, `retry_eligible`, `retry_count`, `idempotency_key`

## 2. Real M4 Capabilities Invoked

| Stage Group | Adapter Method | Real Existing M4 Module Invoked |
|---|---|---|
| Topic & Domain Detection | `detectDomainAndModel` | `domains/index.ts` → `runDomainPipeline(topic)` (M4.2) |
| Domain-Specific Scientific Check | `runDomainSpecificCheck` | M4.2 domain model invariants (Math formulas/graphs, Physics dynamics, Biology process states, CS state transitions) |
| Research & Evidence Collection | `runResearchAndEvidence` | `m5/researchEngine.ts` → `runAutonomousResearch(topic)` + M3 Knowledge Bridge |
| Concept & AI Director Planning | `buildConceptAndDirectorPlan` | `m5/explanationPlanner.ts` + `m45/aiDirector.ts` → `M45AIDirector.createDirectorPlan` |
| Script → Storyboard → Scene Graph → Visualization → Animation → Audio → Subtitles → Timeline → FFmpeg Render → QC | `executeM4ProductionPipeline` | `m43/orchestrator.ts` → `M43TopicToVideoOrchestrator` (`createJob`/`resumeJob` + `runJob` with live `beforeStage`/`afterStage` hooks, `m44_cinematic` engine, local TTS + FFmpeg) |
| Artifact & Provenance Extraction | `inspectM43Bundle`, `extractScriptSegments`, `extractStoryboardScenes`, `extractSources`, `parseSrtPreview` | Reads real M4.3 artifacts (`research_report`, `script`, `storyboard`, `timeline`, `subtitles_srt`, `qc_report`, `final_mp4`) and verifies SHA256 |

## 3. Root-Cause Fixes Discovered During Integration

1. **Shared SQLite Lifecycle Protection:** `M45AIDirector.close()` previously invoked `M43JobStore.close()`, which closed the shared `getDb()` singleton. `M6ToM4ProductionAdapter` now lazily reuses a single `M45AIDirector` instance without closing the shared DB connection.
2. **Authoritative M4.3 Research Artifact Key:** `inspectM43Bundle` reads `"research_report"` (the actual M4.3 artifact ID) instead of `"research"`, restoring full scientific claim counts, consulted sources, and M6.5 traceability bindings.
3. **Unsupported Domain Honesty:** When `runDomainPipeline` reports unsupported/missing model (e.g., `geography`), the adapter emits `status: "UNSUPPORTED"` and `UNSUPPORTED_DOMAIN` (`retry_eligible: false`) — never fabricating research or video output.
