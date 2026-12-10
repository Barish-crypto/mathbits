# M8.10 — Orchestration Engine & Dependency Scheduling

## 1. Eleven Typed Observable Stages

Every stage returns a strongly typed `M810StageResult` (`status`, `dependencies`, `parallelGroup`, `durationMs`, `attempts`, `cacheHit`, `summary`, `warnings`, `error`, `outputPreview`) — never ambiguous booleans or fake percentages.

| Wave | Stage ID | Dependencies | Execution Mode |
|---:|---|---|---|
| 0 | `input_validation` | `[]` | Sequential |
| 1 | `semantic_understanding` | `input_validation` | Sequential |
| 2 | `domain_concept_planning` | `semantic_understanding` | **Parallel (`Promise.all`)** |
| 2 | `engine_skill_routing` | `semantic_understanding` | **Parallel (`Promise.all`)** |
| 3 | `visualization_model_execution` | `domain_concept_planning`, `engine_skill_routing` | Sequential (max 1 retry + verified cache) |
| 4 | `scene_composition` | `visualization_model_execution` | Sequential |
| 5 | `audio_subtitle_generation` | `scene_composition` | Sequential (optional degradation allowed) |
| 6 | `experience_assembly` | `scene_composition`, `audio_subtitle_generation` | Sequential |
| 7 | `quality_validation` | `experience_assembly` | Sequential (M8.8 mandatory) |
| 8 | `automatic_repair_revalidation` | `quality_validation` | Sequential (M8.8 bounded <= 3 iterations) |
| 9 | `preview_and_export_prep` | `automatic_repair_revalidation` | Sequential (blocked unless M8.8 APPROVED) |

## 2. Caching, Provider Policy & Resource Telemetry

- **Version-Safe Deterministic Cache:** Keyed by SHA-256 of `(normalizedTopic, language, audienceLevel, experienceType, depth, seed, schemaVersion)`. Cache is bypassed when defect testing or audio-failure simulation is requested, and populated only AFTER M8.8 approves the experience.
- **Local/Free Provider Policy:** Enforces `LOCAL_FREE_PREFERRED_NO_PAID_SWITCH` with `externalPaidApiCalls: 0` and `estimatedPaidCostUsd: 0` across all local runs.
- **Real Telemetry:** Captures per-stage millisecond durations, Node RSS & heap memory MB, CPU count, and host platform.
