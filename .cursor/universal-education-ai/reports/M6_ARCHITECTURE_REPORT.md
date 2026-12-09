# M6 Architecture Report — Universal Knowledge-to-Video Operating System

**Version:** M6.0  
**Date:** 2026-12-09  
**Scope:** `C:/Project/video/server/src/m6/`, `C:/Project/video/server/src/domains/`, `C:/Project/video/server/src/m44/`, `C:/Project/video/server/src/api/routes.ts`, `C:/Project/video/dashboard/src/app/m6/`

## 1. Architectural Strategy

M6 integrates all existing Universal Education AI subsystems (M1–M5) into a unified, local-first, zero-paid-spend **Knowledge-to-Video Operating System** without rewriting working M4.2–M5 modules and without turning the platform into an LMS.

```
API (/api/m6/*) + Dashboard (/m6) + CLI (m6-live-multijob.mts)
                          │
                          ▼
             M6KnowledgeToVideoOS (os.ts)
  ┌───────────────────────┼───────────────────────┐
  ▼                       ▼                       ▼
Job Control Plane   Workflow Engine (DAG)   Resource Scheduler
(jobControlPlane)   (workflowEngine)        (resourceScheduler)
  │                       │                       │
  ▼                       ▼                       ▼
Persistent State    Strategy Reuse (M5)     Bounded CPU/RAM Leases
Locks + Audit Log   10 Templates            Priority + Fair Aging
  │                       │                       │
  └───────────┬───────────┴───────────┬───────────┘
              ▼                       ▼
     Isolated Job Workspace     Artifact Registry (SHA256)
     (outputs/m6/jobs/<id>/)    + 10-Link Traceability
              │                       │
              ▼                       ▼
      M5 → M4.5 → M4.4 → M4.3   Observability & Recovery
      (3D Motion + Edge-TTS     (os_telemetry.jsonl,
       + FFmpeg CPU libx264)     recovery_events.jsonl)
```

## 2. Implemented OS Modules (`C:/Project/video/server/src/m6/`)

| Module | Phase | Responsibility |
|---|---|---|
| `types.ts` | Core | OS contracts for 18 job states, DAG workflows, resource leases, artifacts, 10-link traceability, templates, recovery, diagnostics |
| `securityGuard.ts` | M | Safe ID regex, root-confined path containment, log secret redaction, RBAC/owner authorization, topic input validation |
| `jobControlPlane.ts` | B | Persistent job records, idempotency index, strict state machine, job lockfiles, refusal to complete without artifacts/QA, audit log |
| `workflowEngine.ts` | C | DAG cycle detection, Kahn topological parallel waves, conditional skipping, timeouts, retry policy, compensation actions |
| `resourceScheduler.ts` | D | Measured host CPU/RAM (`node:os`), bounded job/render leases, priority + fair aging, RAM/queue backpressure, honest `gpuAvailable=false` |
| `artifactRegistry.ts` | E | Content-addressed SHA256 blob storage, deduplication, immutable versions, dependency tracking, integrity verification, ephemeral pruning |
| `traceabilityEngine.ts` | F | 10-stage lineage (`SOURCE → EVIDENCE → SCIENTIFIC_CLAIM → KNOWLEDGE_CONCEPT → EXPLANATION → SCRIPT → STORYBOARD → SCENE → VISUALIZATION → FINAL_VIDEO`) + unsupported claim flagging |
| `templateSystem.ts` | H | 10 versioned templates (`algorithm`..`economics`), with unsupported domains explicitly flagged `UNSUPPORTED` |
| `observability.ts` | I | Structured secret-redacted telemetry (`os_telemetry.jsonl`), measured runtime metrics, diagnostic bundles, health evaluation |
| `recoveryEngine.ts` | J | Stale lock release, interrupted job detection (`PARTIAL`), temp dir recreation, permanent scientific failure non-retry policy |
| `strategyReuse.ts` | K | Searches M5 experiment memory, ignores failed/obsolete configs, matches validated strategies & domain templates with logged rationale |
| `os.ts` | G | `M6KnowledgeToVideoOS` coordinator executing isolated single & multi-job batches (`runMultiJobBatch`) |
| `index.ts` | Core | Public barrel exports |
| `m6.test.ts` | O | Unit, integration, security, and API authorization tests (12/12 passing) |

## 3. Domain & 3D Prerequisite Extensions

To support Phase N live topics with real scientific equations and 3D animations (no placeholder text or fake visuals):
- `domains/plugins/mathematics.ts`: added `fourier_series` (`IMPLEMENTED`).
- `domains/plugins/physics.ts`: added `electromagnetic_induction` (`IMPLEMENTED`, Faraday/Lenz model & consistency validator).
- `domains/plugins/computerScience.ts`: added `neural_learning` (`IMPLEMENTED`, forward pass + MSE loss + backprop gradient descent).
- `m44/scientificMotionM6.ts` + `m44/scientificMotion.ts` + `m45/visualPlanner.ts`: added deterministic 3D scenes and motion-sync verification for all 3 concepts.
- `m43/timelineEngine.ts`: fixed a real subtitle-cue rounding overshoot (`52.06s > 52s` on dense 7-chunk scenes) uncovered during Phase N live execution without weakening the authoritative timeline validator.
