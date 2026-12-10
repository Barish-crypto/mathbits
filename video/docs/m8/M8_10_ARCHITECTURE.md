# M8.10 — Unified Platform Architecture

## 1. End-to-End Integration Architecture

M8.10 serves as the single unified orchestration layer uniting M7.9/M7.10, all 17 canonical Skills, M8.1–M8.9, and existing M13–M15 rendering/subtitle infrastructure without creating duplicate engines or duplicate Skills:

```
User Topic (+ optional Audience / Type / Language / Output Format)
  → [M8.10 UI: <M810OneClickExperienceCreator /> on /create & /visual]
  → POST /api/v1/universal-creator/create (M6.9 RBAC + Multi-Tenancy)
  → M8.10 Unified Orchestrator (11 Typed Observable Stages)
      1. Input Validation & Security Sanitization
      2. Semantic Truth Extraction (M7.9/M7.10/M8.1 — Single Source of Truth)
      3. Domain & Concept Planning  ║  4. Dynamic 17-Skill & M8 Engine Routing  (Parallel Wave)
      5. Real Model & Visualization Execution (M8.1–M8.6, Version-Safe Cache)
      6. Multi-Modal Scene Composition (M8.7)
      7. Audio & Synchronized Subtitle Generation (M8.7 + M14, Graceful Audio Fallback)
      8. Unified Experience Assembly
      9. Mandatory 15-Validator M8.8 Quality Gate (Evidence-Separated Scoring)
     10. Bounded Safe Automatic Repair & Independent Revalidation (M8.8)
     11. Preview, Immutable Versioning (M8.10) & Multi-Format Export (M8.9)
```

## 2. Backend & UI Modules

- `video/server/src/m810/types.ts` — Canonical `m8.10.v1` schemas for requests, `M810SemanticTruth`, `M810RoutingStep`, 11 `M810StageResult` contracts, `M810ExperienceVersion`, `M810PerformanceMetrics`, and `M810CreationJob`.
- `video/server/src/m810/skillRouter.ts` — Single semantic truth normalizer (EN/VI including `"Thuật toán Bitcoin"` anti-neural guard) + real on-disk inspector for all 17 canonical Skills + domain-adapted dynamic Skill & Engine router.
- `video/server/src/m810/orchestrator.ts` — Dependency-aware orchestration engine, parallel independent stages, deterministic cache, unified scene editor with automatic M8.8 revalidation, M8.9 export bridge, and tenant-isolated immutable version store.
- `video/server/src/m87/templatesAndPlanner.ts` — Surgical fix adding native `Genetic Algorithm` blueprint binding to M8.2 `sim_genetic_algorithm` (closing inherited gap discovered during M8.10 audit).
- `video/server/src/m69/router.ts` & `openapi.ts` — 12 OpenAPI-synced `/api/v1/universal-creator/*` endpoints.
- `video/dashboard/src/components/M810OneClickExperienceCreator.tsx` — Mounted on both `/create` (`dashboard/src/app/create/page.tsx`) and `/visual` (`dashboard/src/app/visual/page.tsx`).
