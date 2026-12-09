# M6 — System-Wide Architecture Audit Report (Phase A)

**Date:** 2026-12-09  
**Audited Baseline Commit:** `2f7a13a` (`main`, post-M5.0)  
**Scope:** Full source-code verification of `C:/Project/.cursor/universal-education-ai/` and `C:/Project/video/` (strictly NOT an LMS; `trade/` untouched).

## 1. Audited Subsystems & Actual Source Paths

| Subsystem | Actual Source Path(s) | Key Interfaces / Exports | Runtime Deps | Test Coverage | Safe to Reuse? |
|-----------|-----------------------|--------------------------|--------------|---------------|----------------|
| M1 Skill Registry & Contracts | `.cursor/universal-education-ai/src/{registry,router,execution,contracts}/` | `loadRegistry`, `routeObjective`, `buildWaves`, `TaskResult` | Node fs | 15/15 skills verified (`audit-fs`), unit tests pass | YES |
| M2 / M2.1 / M2.2 Agent Orchestration & Bridge | `.cursor/universal-education-ai/src/{orchestrator,adapters,validation,bridge,host}/` | `runOrchestrator`, `createExecutionBridge`, `buildMergeSortLivePlan` | Node | 135/135 UEAI tests pass | YES (Node cannot invoke Cursor Task natively) |
| M3 Universal Knowledge & Evidence Engine | `.cursor/universal-education-ai/src/knowledge/` | `KnowledgeService`, ontology, versioned claims, consulted sources | Local JSON | Merge Sort acceptance + unit tests pass | YES |
| M4.1 / M4.1.1 Rendering & QC | `video/server/src/rendering/`, `video/server/src/m44/qcValidator.ts` | FFmpeg/FFprobe, `runM44QualityControl`, `sharedRenderManager` | Local FFmpeg, sharp, resvg | Full regression suite passes | YES |
| M4.2 Domain Visualization | `video/server/src/domains/` (`plugins/*.ts`, `registry.ts`) | `DomainPlugin`, `detectDomain`, `runDomainPipeline` | Pure TS | `domains.test.ts` + `m5.test.ts` pass | YES (needs `fourier_series`, `electromagnetic_induction`, `neural_learning` for M6 live jobs) |
| M4.3 Topic-to-Video Orchestrator | `video/server/src/m43/` | `M43Orchestrator`, SQLite job store, local TTS (`edge-tts`/SAPI), SRT | SQLite, FFmpeg, local TTS | `m43.test.ts` passes | YES |
| M4.4 Scene & Motion Engine | `video/server/src/m44/` | `M44SceneGraph`, `engine3d.ts` (CPU Z-buffer), `scientificMotion*.ts` | Pure TS + sharp/resvg | `m44.test.ts` passes | YES (extend via `scientificMotionM6.ts`) |
| M4.5 AI Director & Refinement | `video/server/src/m45/` | `M45AIDirector`, narrative/visual/camera planners, evaluator, refiner | Calls M4.3 + M4.4 | `m45.test.ts` passes | YES |
| M5 Autonomous Intelligence | `video/server/src/m5/` | `M5AutonomousIntelligenceSystem`, Research, Gap Detector, Explanation, Production Intelligence, Strategy Registry, Experiment Memory, Independent QA, Safety Audit Log | Calls M4.5, local JSONL | 15/15 tests in `m5.test.ts` pass | YES |
| Security & Ownership | `video/server/src/security/` (`ownership.ts`, `jwt.ts`, `authMiddleware.ts`, `healthCheck.ts`) | `AuthUser`, `canAccessResource`, `resolveOwnerId`, `signJwt` | Node crypto | Security unit tests pass | YES |
| Hardware & Concurrency Preflight | `video/server/src/perf/` (`hardwareProbe.ts`, `adaptiveConcurrency.ts`, `produceConcurrencyGate.ts`) | `probeHardware`, `resolveAdaptiveConcurrency`, `getResourceSnapshot` | Node `os` | Perf tests pass | YES |
| Database, API & Dashboard | `video/server/src/db/`, `video/server/src/api/routes.ts`, `video/dashboard/src/app/` | `ApiRouter`, SQLite (`better-sqlite3`), Next.js 14 App Router | SQLite, Next.js 14 | 144/144 dashboard tests + 179/179 build | YES |

## 2. Gaps Identified for M6 Before Implementation
1. **No Unified OS Job Control Plane:** M4.3 (`SQLite`), M4.5 (`outputs/m45`), and M5 (`outputs/m5`) each maintain independent job directories without a single job state machine (`CREATED -> ... -> COMPLETED` + `WAITING_FOR_RESOURCE`, `WAITING_FOR_APPROVAL`, `PAUSED`, `CANCELLING`, job-level locks, idempotency keys).
2. **No Reusable DAG Workflow Engine:** M5 runs a linear 16-stage array; M6 requires reusable DAG nodes with conditional stages, parallel wave execution, timeouts, retry policies, compensation actions, and versioned workflow templates.
3. **No Central Resource Scheduler:** Concurrent multi-job rendering needs measured CPU/RAM/disk backpressure, priority + fair scheduling, queue limits, and job-level isolation.
4. **No Unified Content-Addressed Artifact Registry:** Artifacts are currently per-job manifests; M6 requires cross-job artifact IDs, SHA256 deduplication, version history, dependency graphs, ownership/access enforcement, and retention policies.
5. **No End-to-End Scene-to-Source Traceability Graph:** M6 requires explicit `SOURCE -> EVIDENCE -> CLAIM -> CONCEPT -> EXPLANATION -> SCRIPT -> STORYBOARD -> SCENE -> VISUALIZATION -> FINAL VIDEO` lineage flagging unsupported scene claims.
6. **Live Experiment Domain Prerequisites:** `fourier_series` (Math), `electromagnetic_induction` (Physics), and `neural_learning` (CS backpropagation/gradient descent) need M4.2 models + M4.4 visual builders before Phase N live jobs.
