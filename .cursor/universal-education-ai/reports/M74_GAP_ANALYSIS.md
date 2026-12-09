# M7.4 Gap Analysis

| Required M7.4 Phase | Current State | Gap to Close in `server/src/m74/` & UI |
|---|---|---|
| **Phase B — ExplanationPlan Contract** | Missing | Create `server/src/m74/types.ts` (`m7.4.v1`) with full `ExplanationPlan`, `ExplanationSegment`, versioned refinement history |
| **Phase C — Audience & Depth Engine** | Partial (3-value complexity only) | Build `audienceAndDifficulty.ts`: 8 audience profiles (`CHILD`..`EXPERT`), 6 depths (`VERY_SIMPLE`..`EXPERT_LEVEL`), custom audience parser, explicit default marking |
| **Phase D — 10-Factor Concept Difficulty** | Partial (topic-level only in M7.1) | Build 10-factor per-concept difficulty analyzer separating deterministic features, rule-based estimates, and unknown info |
| **Phase E/F/O — 12 Strategies, 8 Levels & 10 Styles** | Missing | Build `strategyAndBuilder.ts`: justified 12-strategy selector, multi-strategy support, progressive 8-level builder (selecting only needed levels), 10 presentation styles |
| **Phase G/H/I — Examples, Analogies & Misconceptions** | Missing | Build `examplesAnalogiesMisconceptions.ts`: verified numerical/real vs hypothetical examples, analogy similarity/difference/failure-point engine (never proof!), evidence-linked misconception prevention |
| **Phase J/K/L — Math Adaptation, Representations & Pacing** | Partial (M4.2 registry exists) | Build `mathVisualPacing.ts`: progressive equations with symbols/units/assumptions/omitted-term labels, M4.2-truthful multi-representation planner, honest cognitive-load pacing heuristics |
| **Phase M/N — 14-Dim Evaluator & Bounded Refinement** | Missing | Build `qualityAndRefinement.ts`: 14-dimension evaluator with **M7.3 Scientific Accuracy HARD GATE**, bounded iterative rewrite loop preserving version diffs & revalidating claims |
| **Phase P/Q — M4/M6/Create Integration** | Missing | Build `explanationEngine.ts`, wire `/api/v1/explanations/*` + `/api/v1/create/plan` in `m69/router.ts` & `openapi.ts`, add M7.4 controls & preview to `CreateUnifiedStudio.tsx` |
| **Phase R/S — 8 Live Experiments + 3 Real MP4s + Tests** | Missing | Create `m74.test.ts` (positive + 8 negative tests), run 8 live experiments + render 3 verified MP4s via existing M4 pipeline |
