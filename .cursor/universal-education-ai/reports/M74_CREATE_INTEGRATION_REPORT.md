# M7.4 Create UI & API v1 Integration Report

## Backend API v1 (`C:/Project/video/server/src/m69/router.ts` & `openapi.ts`)

| Endpoint | Method | RBAC | Purpose |
|---|---|---|---|
| `/api/v1/explanations/generate` | `POST` | `creator` / `admin` (`403` for `viewer`) | Generates/caches versioned M7.4 `ExplanationPlan` + M6.4 artifact + M6.5 traceability + M6.2 DAG |
| `/api/v1/explanations/plans` | `GET` | `viewer+` (owner-scoped) | Lists explanation plans |
| `/api/v1/explanations/plans/:id` | `GET` | `viewer+` (owner-scoped) | Full `ExplanationPlan` payload |
| `/api/v1/explanations/plans/:id/quality` | `GET` | `viewer+` (owner-scoped) | 14-dimension quality report + refinement history |
| `/api/v1/explanations/plans/:id/segments` | `GET` | `viewer+` (owner-scoped) | Ordered progressive explanation segments + pacing report |
| `/api/v1/create/plan` | `POST` | `creator` / `admin` | Enriched to return live `explanation_plan` summary alongside M6.7.1 production plan |

## Create Studio UI (`C:/Project/video/dashboard/src/components/CreateUnifiedStudio.tsx`)

- Added collapsible **M7.4 Adaptive Explanation** controls (`data-testid="m74-explanation-controls"`):
  - **Auto vs Custom** toggle (sensible defaults — never overwhelms casual creators).
  - Supported selectors: `Audience Level` (8), `Depth` (6), `Style` (10), `Math Depth`, `Examples`, `Analogies`, `Visuals`, `Pacing`, `Misconceptions`.
  - **"Preview Explanation (M7.4)"** button calling live `POST /api/v1/explanations/generate` (zero fake previews or fake progress).
  - Concise preview panel (`data-testid="m74-explanation-panel"`) showing: What it explains, Selected style & strategy, Complexity, Main concepts, Progressive explanation sequence, Scientific accuracy hard-gate badge, Assumptions, and Known limitations.

## Verification

- `dashboard/` Jest suite: **162 / 162 PASS** (`dashboardSmoke.test.ts` covers M7.4 UI controls & preview markers).
- `dashboard/` production build (`npm run build`): **exit 0** (`206/206` routes compiled).
- API RBAC & ownership isolation verified in `m74.test.ts` test #7 (`403` for `viewer`, `201` for `creator`, idempotent dedupe).
