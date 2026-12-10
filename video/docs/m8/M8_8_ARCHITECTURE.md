# M8.8 — Interactive Experience Quality Engine Architecture

## 1. End-to-End Validation Pipeline

M8.8 operates as a modular, evidence-driven quality engine wrapped directly around the existing M7.9/M7.10 semantic layer and M8.1–M8.7 Interactive Experience stack:

```
User Topic
  → M7.9 / M7.10 Canonical Semantic Context
  → M8.7 Multi-Modal Experience Composer (Scenes, Visuals, Audio, Subtitles, Timeline)
  → M8.2 / M8.4 / M8.5 Real Computational Engines + M8.6 Real-Time Controller
  → M8.8 Quality Engine (15 Independent Modular Validators, Fault-Isolated)
      → Category Quality Scoring & Explicit Evidence Coverage Separation
      → Non-Overridable Critical Release Gate Evaluation
      → Controlled Bounded Repair Loop (max 3 iterations; AUTO_FIX only)
      → Independent Revalidation
      → Append-Only Persistent Quality Report Store (data/m88_quality_reports.json)
  → M6.9 API v1 (/api/v1/quality/*) + Dashboard UI (<M88ExperienceQualityEngine />)
```

## 2. Module Decomposition (`video/server/src/m88/`)

| Module | Responsibility |
|---|---|
| `types.ts` | Canonical `m8.8.v1` schema: 8 weighted categories, 15 validator descriptors/results, severity/action enums (`AUTO_FIX`, `SUGGEST_FIX`, `REQUIRE_REVIEW`, `BLOCK`), release gate decision, repair history, and persistent report contract. |
| `validators.ts` | Registry of 15 independent, fault-isolated validators wrapped in `wrapValidator(...)` so an exception in one validator produces `FAILED_INTERNAL` without crashing the remaining 14 validators. |
| `scoringAndGates.ts` | Configurable weight normalization (`normalizeM88Weights`), score vs. evidence-coverage separation, and hard non-overridable critical release gates. |
| `repairLoop.ts` | Controlled repair engine (`runControlledM88RepairLoop`) that preserves `originalExperience`, limits iterations (`maxIterations <= 5`, default 3), applies only deterministic safe `AUTO_FIX` repairs, and revalidates after every attempt. |
| `qualityEngine.ts` | Orchestrates `evaluateExperience`, `validateAndRepair`, one-click `createValidatedExperience`, and append-only `M88QualityReportStore`. |
| `index.ts` | Barrel exports and `getSharedM88QualityEngine()`. |

## 3. Integration Boundaries

- **M6.9 API v1 (`video/server/src/m69/router.ts`, `openapi.ts`)**: 6 additive endpoints under `/api/v1/quality/*` (`GET /validators`, `GET /reports`, `GET /reports/{id}`, `POST /evaluate`, `POST /repair`, `POST /create-validated`) with RBAC (`viewer` read, `operator`/`admin` write) and OpenAPI parity.
- **Dashboard UI (`video/dashboard/src/components/M88ExperienceQualityEngine.tsx`)**: Mounted in `dashboard/src/app/visual/page.tsx` above M8.7 for one-click validated creation, defect injection testing, category score/evidence visualization, repair history inspection, and append-only report audit trail.
- **Zero Duplication**: Reuses M7.9/M7.10 semantic resolvers, M8.2/M8.4/M8.5 computational models, M8.6 controller sessions, M8.7 composition engine, and existing 17 canonical Skills.
