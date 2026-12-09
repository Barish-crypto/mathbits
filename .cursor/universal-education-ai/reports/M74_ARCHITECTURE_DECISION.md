# M7.4 Architecture Decision Record

**Decision:** Implement the M7.4 Adaptive Explanation Intelligence Engine as a dedicated modular TypeScript package under `C:/Project/video/server/src/m74/` (`schema_version: "m7.4.v1"`), composing M7.1 → M7.2 → M7.3 → M7.4 → M4.3/M4.5/M6.7/M6.7.1 without duplicating any knowledge graph, claim registry, or rendering pipeline.

## Module Architecture (`server/src/m74/`)

1. `types.ts` — Full `m7.4.v1` typed contracts (`ExplanationPlan`, `ExplanationSegment`, 8 audience profiles, 6 depths, 12 strategies, 8 progressive levels, 10 styles, 16 representations, 14 quality dimensions, refinement history, M4/M6 handoff payload).
2. `audienceAndDifficulty.ts` — Audience & Knowledge Level Engine (Phase C) + 10-Factor Concept Difficulty Analyzer (Phase D) with explicit epistemic provenance (`DETERMINISTIC_COMPUTED` / `RULE_BASED_ESTIMATE` / `MODEL_JUDGMENT` / `UNKNOWN`).
3. `examplesAnalogiesMisconceptions.ts` — Example Generation Engine with deterministic numerical verification & real-vs-hypothetical distinction (Phase G), Analogy & Metaphor Validation Engine with explicit similarity/difference/failure boundaries (Phase H), and Misconception Prevention Engine linked to M7.2/M7.3 evidence (Phase I).
4. `mathVisualPacing.ts` — Mathematical & Technical Adaptation Engine preserving symbols, units, assumptions, and simplified-form disclosure (Phase J), M4.2/M4.4 capability-truthful Multi-Representation Planner (Phase K), and Cognitive Load & Pacing Estimator (Phase L).
5. `strategyAndBuilder.ts` — 12-Strategy Selector with justification & multi-strategy support (Phase E), Progressive 8-Level Explanation Builder preserving prerequisite order (Phase F), and 10-Style Presentation Adapter (Phase O).
6. `qualityAndRefinement.ts` — 14-Dimension Explanation Quality Evaluator with M7.3 Scientific Accuracy HARD GATE (Phase M) + Bounded Versioned Adaptive Rewrite & Refinement Loop (Phase N).
7. `explanationEngine.ts` — Main `AdaptiveExplanationIntelligenceEngine` orchestrating M7.1 + M7.2 + M7.3 + M6.2 DAG validation + M6.4 SHA256 artifact persistence + M6.5 traceability + M6.8 telemetry + M4.3/M4.5/M6.7 handoff + SQLite `m74_explanation_plans` versioned store.
8. `index.ts` — Barrel exports + `getSharedM74Engine({ db })`.

## Key Non-Negotiable Safeguards

- **NOT an LMS:** Strictly educational video explanation planning; zero learner accounts, classrooms, or grades.
- **Scientific Hard Gate:** Any M7.3 `INVALID` / `CONTRADICTED` claim, unverified analogy presented as proof, or silently omitted equation assumption causes immediate quality-gate failure (`scientific_accuracy_hard_gate_passed: false`), regardless of clarity or pacing scores.
- **Zero Fake Metrics:** Cognitive load & difficulty are transparently tagged as structural estimates, never measured viewer comprehension.
