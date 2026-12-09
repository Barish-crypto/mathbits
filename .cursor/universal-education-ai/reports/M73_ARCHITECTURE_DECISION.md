# M7.3 Architecture Decision Record (Phase A)

- **Date:** 2026-12-10
- **Status:** Accepted

## Decision

Implement the **M7.3 Universal Scientific Reasoning Engine** as a modular, dependency-free TypeScript subsystem under `C:/Project/video/server/src/m73/` that integrates directly with M7.1, M7.2, M4.2/M4.4, and M6.2/M6.4/M6.5/M6.8/M6.9/M6.10.

## Module Architecture

1. `server/src/m73/types.ts` — Canonical typed contracts (`M73_SCHEMA_VERSION = "m7.3.v1"`): `ScientificReasoningCase`, 12 `M73ClaimType`s, 8 `M73ReasoningVerdict`s, 9 `M73AssumptionType`s, 6 `M73SimulationValidationStatus`es, `M73CounterexampleRecord`, `M73IndependentValidationReport`, `M73DownstreamProductionPolicy`.
2. `server/src/m73/mathReasoning.ts` — Deterministic recursive-descent math AST parser, algebraic simplifier, exact symbolic differentiator (including Chain Rule, Product Rule, Quotient Rule), domain-restriction extractor, numerical Simpson integrator, Fourier series coefficient/orthogonality/reconstruction verifier, limit/series/matrix/vector checks, and symbolic+numerical counterexample search.
3. `server/src/m73/physicsReasoning.ts` — 7-base SI dimensional analysis & unit normalization engine, governing-equation consistency, conservation checks (vacuum projectile energy, Faraday flux/Lenz sign), boundary/initial/limiting-case validator, and M4.2 `physicsPlugin` comparator.
4. `server/src/m73/chemistryReasoning.ts` — Chemical formula parser (subscripts, nested parentheses, ionic charges), exact reaction atom & charge conservation validator, stoichiometric ratio verifier, Lewis electron counting, VSEPR geometry & bond-angle bounds with strict model-hierarchy separation (Lewis vs VSEPR vs VB vs MO vs QM vs Experimental).
5. `server/src/m73/bioAndStatsReasoning.ts` — Biological mechanism decomposition, causal-vs-correlational & species/environmental context validator, and statistical assumption/bias/confounding/multiple-comparisons validator (never invents p-values or CIs).
6. `server/src/m73/compAndSimReasoning.ts` — Algorithmic invariant, precondition/postcondition, edge-case, randomized property testing, empirical complexity check (Merge Sort, Binary Search, etc.) AND unified M4.2/M4.4 simulation validator (`MODEL_DEFINED` → `ANALYTICALLY_CHECKED` / `EMPIRICALLY_COMPARED`).
7. `server/src/m73/assumptionsAndCounterexamples.ts` — 9-category assumption extraction & missing-assumption risk detection, bounded reproducible counterexample engine (`GENUINE_COUNTEREXAMPLE` vs `NUMERICAL_ARTIFACT` vs `OUT_OF_DOMAIN_INPUT` vs `IMPLEMENTATION_BUG` vs `UNSUPPORTED_INFERENCE`), and honest independent-method matrix.
8. `server/src/m73/reasoningEngine.ts` — `UniversalScientificReasoningEngine`: method router, M6.2 workflow DAG validation (`wf-m73-*`), M6.5 claim provenance integration, M6.4 SHA256 artifact persistence, M6.8 observability spans/logs, M4 downstream production gating policy, and owner-scoped SQLite history (`m73_reasoning_cases`).
9. `server/src/m69/router.ts` & `openapi.ts` — Authenticated, RBAC-enforced `/api/v1/reasoning/*` API endpoints.
10. `dashboard/src/app/reasoning/page.tsx` — Unified M7.3 Scientific Reasoning Dashboard exposing concise auditable formal steps, equations, units, assumptions, counterexamples, verdicts, and M4 production impact (zero raw chain-of-thought).

## Key Architectural Rationale

- **Zero paid APIs & zero heavy dependencies:** Pure TypeScript AST + SI dimensional algebra + stoichiometry + reference algorithm verifiers run deterministically in milliseconds with 100% reproducibility and zero `shell: true` risk.
- **Zero duplicate stores:** Provenance writes into existing `m65_claims` / `m65_evidence` and `m64_artifacts`; DAG validation reuses `m62/dagValidator.ts`; APIs reuse `m69/router.ts`.
