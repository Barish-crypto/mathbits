# M4.5 API & Dashboard Integration Report

**Date:** 2026-12-09
**Status:** IMPLEMENTED

## Backend REST Endpoints (`C:/Project/video/server/src/api/routes.ts`)

| Method | Path | Function |
|--------|------|----------|
| `POST` | `/api/m45/plan` | Generates a structured `M45DirectorPlan` without rendering (returns `422` for `UNSUPPORTED` domains). |
| `GET` | `/api/m45/jobs` | Lists all persisted M4.5 Director jobs from `outputs/m45/`. |
| `POST` | `/api/m45/jobs` | Creates and runs an M4.5 multi-variant production (`runMediaRender`, `enableRefinement`, `async` supported). |
| `GET` | `/api/m45/jobs/:id` | Returns complete persisted `M45ProductionJob` (plan, narrative, visual strategy, camera plan, variants, evaluations, refinements, comparison, resources). |
| `POST` | `/api/m45/jobs/:id/refine` | Runs an explicit bounded refinement pass on the selected or specified `variantId`. |
| `GET` | `/api/m45/jobs/:id/compare` | Returns `M45ComparisonResult` and recommended variant ID. |
| `GET` | `/api/m45/jobs/:id/video` | Streams final MP4 (`?variantId=...` optional) with `video/mp4` streaming. |

## Dashboard Next.js Proxies & UI (`C:/Project/video/dashboard/`)

- Proxies wired via `proxyToBackend`:
  - `src/app/api/m45/plan/route.ts`
  - `src/app/api/m45/jobs/route.ts`
  - `src/app/api/m45/jobs/[id]/route.ts`
  - `src/app/api/m45/jobs/[id]/refine/route.ts`
  - `src/app/api/m45/jobs/[id]/video/route.ts`
- Page: `src/app/m45/page.tsx` (also linked in `PRODUCE` group in `src/lib/navGroups.ts`).
- Contains all **8 required sections**:
  1. Director Plan & Traceable Decisions
  2. Narrative Structure
  3. Visual Strategy
  4. Camera & Motion Plan
  5. Video Variants & Comparison
  6. Evaluation Results (explicit `NOT_VERIFIED` human checks)
  7. Refinement History (+ interactive `Run Refinement Pass`)
  8. Final Video (`<video controls>` + SHA256 + real FREE/LOCAL-FIRST resource telemetry — zero fake percentages).
- Verified by `npm run build` (Next.js 14.2.0 production build succeeded with `/m45` static page and 5 dynamic `/api/m45/*` routes) and `dashboardSmoke.test.ts`.
