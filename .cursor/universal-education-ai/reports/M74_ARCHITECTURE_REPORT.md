# M7.4 Adaptive Explanation Intelligence Engine — Architecture Report

**Package:** `C:/Project/video/server/src/m74/` (`schema_version: "m7.4.v1"`)  
**API Surface:** `C:/Project/video/server/src/m69/router.ts` (`/api/v1/explanations/*`, `/api/v1/create/plan`) & `openapi.ts`  
**Create UI:** `C:/Project/video/dashboard/src/components/CreateUnifiedStudio.tsx`

## End-to-End Composition (Zero Duplication)

```
Topic + Optional M7.4 Config + Optional M7.2 research_run_id
   │
   ├─► M7.1 Universal Topic Understanding (domain, concepts, prereq DAG, 9-factor complexity, M1 skills)
   ├─► M7.2 Deep Research Evidence (optional linked sources & evidence)
   ├─► M7.4 Audience & 10-Factor Difficulty Analyzer (audienceAndDifficulty.ts)
   ├─► M7.4 Examples, Bounded Analogies & Misconception Engine (examplesAnalogiesMisconceptions.ts)
   ├─► M7.3 Scientific Reasoning Engine HARD GATE (math, physics, chemistry, bio, analogies)
   ├─► M7.4 12-Strategy Selector, 8-Level Builder & 10-Style Adapter (strategyAndBuilder.ts)
   ├─► M7.4 Math Adaptation, M4.2-Truthful Visual Planner & Pacing Estimator (mathVisualPacing.ts)
   ├─► M7.4 14-Dim Quality Evaluator & Bounded Versioned Refinement (qualityAndRefinement.ts)
   │
   ├─► M6.2 Workflow DAG Validator (wf-m74-<id>)
   ├─► M6.4 Artifact Registry (immutable SHA256 ExplanationPlan JSON)
   ├─► M6.5 Traceability Graph (source -> evidence -> explanation claim provenance)
   ├─► M6.8 Telemetry Store
   └─► M4.3 / M4.5 / M6.7 / M6.7.1 Video Production Handoff (existing FFmpeg + Edge-TTS MP4 pipeline)
```

## Non-LMS Scope Verification

- Zero student management, classrooms, grades, school admin, or learner account tables exist anywhere in M7.4.
- M7.4 strictly plans scientifically verified, audience-calibrated explanations for educational video production.
