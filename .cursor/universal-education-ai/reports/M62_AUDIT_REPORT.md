# M6.2 Phase A — System-Wide Workflow Audit Report

**Milestone:** M6.2 — Universal Workflow Engine  
**Date:** 2026-12-09  
**Audited Roots:** `C:/Project/video/server/src/`, `C:/Project/video/dashboard/src/`, `C:/Project/.cursor/universal-education-ai/src/`

## 1. Existing Workflow & Orchestration Abstractions Audited

| Subsystem | Source Files | Actual Role | Reuse Strategy in M6.2 |
|---|---|---|---|
| **M6.1 Job Control Plane** | `video/server/src/m6/jobControlPlane.ts`, `types.ts` | Persistent `job.json`, `idempotency.json`, `job.lock`, `job_audit.jsonl`, `M6JobCheckpoint`, 18-state machine + Completion Gate | **REUSE DIRECTLY** — M6.2 binds `execution.job_id` to `M6JobControlPlane` and appends checkpoints/audit events without duplicating job models or state machines |
| **M6.0 Minimal Wave Runner** | `video/server/src/m6/workflowEngine.ts` | In-memory Kahn wave runner (`M6WorkflowEngine`), JS closure conditions, unbounded `Promise.all` per wave, no execution persistence or subworkflows | **PRESERVE** for M6.0 compatibility (`m6.test.ts`); build full persistent **M6.2 Universal Workflow Engine** under `video/server/src/m62/` |
| **M6.0 Artifact Registry & Scheduler** | `video/server/src/m6/artifactRegistry.ts`, `resourceScheduler.ts`, `securityGuard.ts` | SHA256 content-addressed blobs, bounded CPU/RAM leases, RBAC/owner/safe-ID security | **REUSE DIRECTLY** for artifact integrity verification on resume, concurrency bounding, and API security |
| **M5 Autonomous Intelligence** | `video/server/src/m5/` (`autonomousSystem.ts`, `researchEngine.ts`, `explanationPlanner.ts`, `independentQa.ts`, `experimentMemory.ts`) | Topic research, knowledge-gap detection, pedagogical explanation planning, independent 6-dimension QA | **CALL FROM WORKFLOW NODES** — zero duplicated research or QA logic |
| **M4.5 AI Director** | `video/server/src/m45/` (`director.ts`, `narrativeEngine.ts`, `visualPlanner.ts`, `cinematographyEngine.ts`) | Narrative beats, 3D visual strategy, shot selection, multi-variant comparison | **CALL FROM WORKFLOW NODES** |
| **M4.3 Topic-to-Video & M4.4 3D Renderer** | `video/server/src/m43/orchestrator.ts`, `timelineEngine.ts`, `m44/` | Authoritative timeline, Edge-TTS audio, CPU 3D Z-buffer rendering, FFmpeg libx264 encoding & FFprobe QC | **CALL FROM WORKFLOW NODES** |
| **Legacy Workflows** | `video/server/src/workflows/engine.ts`, `freeLivePipeline.ts`, `knowledge/workflow.ts`, `research/workflow.ts` | Legacy free-reel pipeline & linear stage runner (no DAG, no subworkflows, no typed condition DSL) | **LEAVE UNTOUCHED** to preserve 1,359 existing regression tests |
| **UEAI M2 / M2.1 / M2.2** | `.cursor/universal-education-ai/src/{orchestrator,bridge,host}/` | Skill registry (15 skills), task decomposition, honest host execution bridge | **PRESERVE HONEST BOUNDARY** — `HOST_AGENT` mode is never claimed as executed unless a real host receipt exists |
| **Database Layer** | `video/server/src/db/{schema.sql,index.ts}` | SQLite schema (`video_jobs`, `workflows`, `m43_production_jobs`, `m43_stage_runs`, `m43_artifacts`) | M6.2 persists workflow executions cleanly under `outputs/m6/workflows/` (matching M6.1 JSON/JSONL atomic persistence) without destructive schema migrations |

## 2. Execution Modes Actually Available on This Host

| Execution Mode | Reality on Host | Capability Status |
|---|---|---|
| `LOCAL` | Node.js deterministic domain, research, M4.4 CPU 3D, FFmpeg libx264, local SAPI | `IMPLEMENTED` |
| `EXTERNAL_FREE_SERVICE` | Free Microsoft Edge-TTS (`vi-VN-HoaiMyNeural`) with local SAPI fallback | `IMPLEMENTED` |
| `SEQUENTIAL_FALLBACK` | Deterministic single-slot sequential runner when concurrency=1 or fallback configured | `IMPLEMENTED` |
| `MANUAL_APPROVAL` | Pauses node in `WAITING` state until authorized operator approves/resumes via API | `IMPLEMENTED` |
| `HOST_AGENT` | Local Node cannot natively spawn Cursor Task subagents; only prepared task envelopes or externally injected host receipts are supported | `PARTIAL` (never faked as live execution) |

## 3. Parallel-Safe vs Strictly Sequential Stages

- **Safely Parallelizable (independent read/plan branches after `research_plan`):**
  - `research_collection` ∥ `domain_analysis` (both depend only on `research_plan`, read immutable domain/M3 data, write distinct output keys & artifacts).
  - `workspace_isolation` ∥ `strategy_selection` (independent prep).
- **Strictly Sequential Dependencies:**
  - `topic_understanding` → `research_plan` → (`research_collection` ∥ `domain_analysis`) → `evidence_validation` → `scientific_gate` (CONDITION) → `explanation_planning` → `production_planning` → `storyboard` → `visualization_3d` → `animation_render` → `audio_subtitles` → `final_rendering` → `independent_qa`.
  - Final rendering & FFmpeg muxing require all upstream visual + audio + subtitle artifacts.
