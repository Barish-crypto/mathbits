# M4.5 AI Director Core Report

**Date:** 2026-12-09
**Source:** `C:/Project/video/server/src/m45/aiDirector.ts`, `C:/Project/video/server/src/m45/types.ts`
**Status:** IMPLEMENTED

## Structured Decision Contract

Every decision emitted by `M45AIDirector.createDirectorPlan(...)` conforms to `M45DirectorDecision`:

- `decisionId`: Unique ID (`<planId>-d1-knowledge`, `-d2-narrative`, `-d3-visual`, `-d4-camera`, `-d5-variants`)
- `decisionType`: Typed union across 11 director stages
- `inputEvidence`: Concrete M4.2 plugin/concept/constraint evidence strings
- `selectedStrategy`: Chosen strategy string
- `alternativesConsidered`: Explicit alternatives evaluated and rejected
- `rationale`: Pedagogical/visual reasoning (never masqueraded as verified scientific proof)
- `expectedOutcome`, `constraints`, `validationRules`
- `confidence` (`0..1`) + `uncertaintyNote` (explicitly states what remains `NOT_VERIFIED`)
- `relatedSceneIds`

## Honest Execution Mode & Fallback

- **Execution mode:** `deterministic_rule_engine` (Node server never pretends to invoke Cursor Task agents directly).
- **Unsupported domain fallback:** Calling `createDirectorPlan({ topic: "Keynesian fiscal multiplier in macroeconomics" })` returns `{ ok: false, unsupportedDomain: true }` and persists status `UNSUPPORTED` without fabricating geometry or scientific claims.
- **Persistence:** Every production writes `outputs/m45/<directorJobId>/director_job.json` and delegates media stages to `outputs/m45/m43_jobs/` + `outputs/m45/m45_m43.sqlite`.

## Verified Tests (`src/m45/m45.test.ts`)

- `produces structured machine-readable DirectorPlan with traceable decisions` — **PASS**
- `falls back honestly to UNSUPPORTED for domains without verified M4.2 models` — **PASS**
- `runs full multi-variant planning, evaluation, comparison, and persistence` — **PASS**
