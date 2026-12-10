# M8.8 — Interactive Experience Quality Engine Audit

**Date:** 2026-12-10  
**Scope:** Pre-implementation audit of M7.9–M7.11, M8.1–M8.7, M13–M15 quality infrastructure, test suite, and the 17 canonical Skills.

---

## 1. Existing Validation Architecture & Reusable Validators

| Layer | Existing Validator / Engine | Reusable Capabilities for M8.8 |
|-------|-----------------------------|--------------------------------|
| **M7.9 Quality Engine** | `server/src/m79/qualityEngine.ts`, `dimensionEvaluators.ts`, `diagnosisAndOptimization.ts` | Established non-overridable scientific-blocker release gate pattern, bounded repair loop design, and evidence-separated taxonomy (`automatically_verified` vs `not_verified`). |
| **M8.1 Semantic & Visual** | `server/src/m81/semanticAdapter.ts`, `validator.ts` | `buildCanonicalSemanticContext(topic)` + `validateM81Visualization()` detecting forbidden cross-domain concept leaks. |
| **M8.2 Simulation** | `server/src/m82/validator.ts`, `engines.ts` | `validateM82Simulation()` verifying real NIST SHA-256 vectors, NN math, GA determinism, and A\* optimality. |
| **M8.3 2D/3D Spatial** | `server/src/m83/validator.ts`, `modePlanner.ts` | `validateM83UniversalScene()` + `planM83RenderMode()` ensuring 2D fallback & zero spatial cross-contamination. |
| **M8.4 Algorithm & Math** | `server/src/m84/algorithms.ts`, `cryptoLab.ts` | Trusted reference implementations for SHA-256 (NIST FIPS 180-4), sorting, searching, graph, and optimization checks. |
| **M8.5 Science Lab** | `server/src/m85/unitsAndValidation.ts`, `scienceEngine.ts` | Exact SI units, analytical RK4 projectile comparison (`v0²sin(2θ)/g`), `PV = nRT` residual checks, DNA base-pair complementarity, and balanced photosynthesis stoichiometry. |
| **M8.6 Controller** | `server/src/m86/parameterRegistry.ts`, `controller.ts` | `validateM86ParameterPatch()` + live execution testing (`updateParameters`, `control`, `commitRevisionResult` stale-result rejection). |
| **M8.7 Composer** | `server/src/m87/validator.ts`, `composerEngine.ts` | `validateM87Experience()` checking scene IDs, objectives, traceability, timeline range count, and subtitle bounds/overlaps. |
| **Subtitles & Audio** | `server/src/pipeline/subtitleTiming.ts`, `server/src/m78/voiceSelector.ts` | `clampSubtitleCuesToMediaCap()` + honest M7.8 capability reporting (never fabricating acoustic scores when no audio file exists). |

---

## 2. Missing Capabilities That M8.8 Must Deliver

1. **15 Typed, Independent Modular Validators:** Currently validation checks are fragmented across M8.1–M8.7 without a uniform validator contract (`validatorId`, `version`, `category`, `status`, `score`, `evidenceCoverage`, `issues[]`, `evidence[]`, `errorHandling`).
2. **Active Computational & Interactive Probe Verification:** Existing `m87/validator.ts` inspects schema metadata, but does not actively execute real reference computations (e.g., independent SHA-256 digest check, `v0²sin(2θ)/g` projectile check, `PV = nRT` residual check, active parameter-mutation tests verifying real output change + stale-revision rejection).
3. **Configurable Evidence-Separated Quality Scoring & Hard Release Gates:** Need configurable 8-category weights (default 20/20/15/15/10/10/5/5), explicit separation of `qualityScore` from `evidenceCoverage`, honest `NOT_TESTED` / partial evidence handling (e.g., audio acoustic analysis marked `not_verified` when `audioFilePath === null`), and **non-overridable critical release gates** so a high average score can NEVER pass a critical semantic, model, or sync failure.
4. **Controlled Bounded Repair & Revalidation Loop:** Need `AUTO_FIX`, `SUGGEST_FIX`, `REQUIRE_REVIEW`, and `BLOCK` actions with bounded iterations (`maxIterations = 3`), preservation of original snapshot, strict prohibition against silently altering the user's topic/objectives, and mandatory post-repair revalidation.
5. **Append-Only Quality Report History & One-Click Create Gate:** Need persistent non-overwriting report history (`data/m88_quality_reports.json`) and automatic quality-gate execution inside the one-click Create experience flow (`POST /api/v1/quality/create-validated`).

---

## 3. Duplicate Functionality Avoided

- **Zero** duplicated SHA-256, RK4, PV=nRT, DNA, or A\* solvers — M8.8 invokes live M8.2/M8.4/M8.5/M8.6 engines and checks outputs against independent mathematical invariants (`node:crypto` SHA-256, analytical kinematics formula, ideal gas law `PV - nRT`).
- **Zero** fabricated acoustic/PESQ/LUFS scores when audio files are not materialized on disk — explicitly flags acoustic measurement as `NOT_TESTED` / lower `evidenceCoverage`.
- **Zero** new Skills — reuses the canonical 17 Skills (`supreme-ai-orchestrator`, `scientific-accuracy-fact-checker`, `universal-debugger`, `universal-qa-engineer`, etc.).

---

## 4. Implementation Plan

1. `server/src/m88/types.ts` — Typed contracts for all 15 validators, 8 scoring categories, configurable weights, statuses (`PASS | PASS_WITH_WARNINGS | FAIL | BLOCKED | NOT_TESTED`), repair policies (`AUTO_FIX | SUGGEST_FIX | REQUIRE_REVIEW | BLOCK`), and persisted `M88QualityReport`.
2. `server/src/m88/validators.ts` — All 15 independent modular validators (each with stable `validatorId`, `version`, isolated `try/catch` error handling, explicit `evidence[]`, `evidenceCoverage`, and `issues[]`).
3. `server/src/m88/scoringAndGates.ts` — Transparent configurable weighted scoring engine, evidence coverage separation, and hard critical release gates (critical failure ALWAYS forces `FAIL`/`BLOCKED` regardless of average score).
4. `server/src/m88/repairLoop.ts` — Controlled bounded repair loop (`Generate -> Validate -> Classify -> Propose -> Apply AUTO_FIX -> Revalidate`, max 3 iterations, preserves original experience, never silently alters topic/objectives, routes semantic/scientific ambiguities to `REQUIRE_REVIEW`).
5. `server/src/m88/qualityEngine.ts` — `M88InteractiveExperienceQualityEngine` + append-only `M88QualityReportStore` (`data/m88_quality_reports.json`) + `createValidatedExperience()` one-click Create integration.
6. `server/src/m69/router.ts` & `openapi.ts` — Additive `/api/v1/quality/*` routes (`GET /validators`, `POST /evaluate`, `POST /repair`, `POST /create-validated`, `GET /reports`, `GET /reports/{id}`).
7. `dashboard/src/components/M88ExperienceQualityEngine.tsx` + mount in `dashboard/src/app/visual/page.tsx`.
8. `server/src/m88/m88.test.ts` + `server/scripts/m88-run-demos.mts` (5 real experiences + controlled defect injection & repair verification) + all 6 required docs in `docs/m8/`.
