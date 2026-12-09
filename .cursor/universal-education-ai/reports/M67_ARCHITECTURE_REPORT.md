# M6.7 — Architecture Report

**Date:** 2026-12-09
**Milestone:** M6.7 — Universal Production Template & Workflow Intelligence Engine
**Status:** IMPLEMENTED & VERIFIED

## 1. End-to-End Architecture

```
Topic + Learning Objective + Complexity + Constraints
  │
  ▼
[Phase E] Adaptive Template Selection Engine (10-step scoring, M4.2 detectDomain)
  │  └─ Ranks compatible templates (EXACT_MATCH / COMPATIBLE_ADAPTATION / PARTIAL_SUPPORT / UNSUPPORTED)
  ▼
[Phase H] 6-Layer Template Validation Engine
  │  ├─ STRUCTURAL (semver, schema, unique IDs, component deps)
  │  ├─ WORKFLOW   (real M6.2 validateWorkflowDefinition DAG check)
  │  ├─ DOMAIN     (real M4.2 domainCapabilityMatrix — refuses UNSUPPORTED as IMPLEMENTED)
  │  ├─ KNOWLEDGE  (claim provenance, contradiction block, no paid APIs)
  │  ├─ RESOURCE   (real M6.3 measureHostResources CPU/RAM/GPU guard)
  │  └─ QUALITY    (44.1kHz audio, 24-60fps, scientific hard gate, human_review=NOT_VERIFIED)
  ▼
[Phase G] Adaptive Production Planner (M4.5 Director + M5 Intelligence aware)
  │  └─ Adapts scene_count, narration_wpm, subtitle_density, visual_style without relaxing accuracy
  ▼
[Phase C] Immutable Persistent Template Registry (SQLite + M6.4 Artifact Registry snapshots)
  │  └─ Version immutability, semver updates, comparison, rollback-as-new-version
  ▼
[Phase I] Execution Integration (M6.2 DAG → M6.6 Multi-Job Dispatch → M6KnowledgeToVideoOS → M6.4 + M6.5)
  │  └─ Pins exact template_id + template_version to every historical job
  ▼
[Phase J & K] Performance Intelligence (MEASURED / ESTIMATED / UNKNOWN) + Bounded Recommendations (auto_applied: false)
```

## 2. Module Layout (`C:/Project/video/server/src/m67/`)

| File | Responsibility |
|------|----------------|
| `types.ts` | Strongly typed contracts for templates, states, capabilities, components, validation, selection, planning, execution, metrics, and recommendations |
| `dbAdapter.ts` | Additive SQLite schema (`m67_templates`, `m67_template_versions`, `m67_template_executions`, `m67_template_recommendations`) + `SAVEPOINT`-safe transaction wrapper |
| `components.ts` | 14 typed reusable scene components + `composeWorkflowFromComponents()` compiling into M6.2 `WorkflowDefinition` DAGs |
| `validationEngine.ts` | 6-layer validation gates calling real M6.2 DAG validator, M4.2 domain capability matrix, and M6.3 host resource probes |
| `templateLibrary.ts` | 68 domain-aware templates across all 9 required disciplines with honest capability labeling |
| `templateEngine.ts` | `UniversalTemplateEngine` covering Registry, Selection, Planning, Execution, Performance, and Recommendations |
| `index.ts` | Barrel exports + `getSharedM67Engine()` factory |
| `m67.test.ts` | 7 comprehensive unit, integration, and API RBAC tests |

## 3. Reuse of M6.1–M6.6 Without Duplication

- **M6.1 Control Plane & M6KnowledgeToVideoOS:** Job submission, lifecycle tracking, and local CPU FFmpeg video production.
- **M6.2 Universal Workflow Engine:** `validateWorkflowDefinition()` validates every composed template DAG directly.
- **M6.3 Resource Scheduler:** `measureHostResources()` enforces CPU-only host truth (`gpuAvailable=false`).
- **M6.4 Universal Artifact Registry:** Registers immutable template snapshots and produced `FINAL_VIDEO` MP4s with SHA-256 + FFprobe metadata.
- **M6.5 Knowledge Traceability:** Connected to `UniversalTemplateEngine` for claim provenance enforcement.
- **M6.6 Multi-Job Autonomous Engine:** `executeTemplateProduction()` dispatches through `MultiJobAutonomousEngine.submitJob()` + `executePendingJobs()`.
