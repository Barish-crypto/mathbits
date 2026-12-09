# M5 — API & Dashboard Integration Report (Phase M)

## 1. Backend REST Endpoints (`C:/Project/video/server/src/api/routes.ts`)
Integrated directly under existing server authentication, validation, error handling, and rate-limit middleware:
- `GET /api/m5/status` — overall M5 profile, production intelligence, production vs experimental strategies, memory count, known failure patterns, SHA256 audit chain integrity.
- `GET /api/m5/jobs` — list persisted M5 autonomous jobs.
- `POST /api/m5/jobs` — input-validated (`topic` 3–240 chars, clamped duration `45–60s`, allowlisted variant types) trigger for `runAutonomousWorkflow`. Returns `422` when scientifically `BLOCKED`, `201` otherwise.
- `GET /api/m5/jobs/:id` — full 16-stage `M5AutonomousRunRecord`.
- `POST /api/m5/jobs/:id/action` — supports `cancel`, `resume`, and `retry`.
- `GET /api/m5/jobs/:id/video` — streams actual rendered final MP4 (`video/mp4`).
- `GET /api/m5/memory` — searches/lists append-only versioned experiment memory.
- `GET /api/m5/intelligence` — returns historical Production Intelligence report.
- `GET /api/m5/strategies` — returns active production strategy, history, experimental lane, and controlled experiments.

## 2. Dashboard UI & Proxies (`C:/Project/video/dashboard/`)
- **8 Next.js API proxies:** `src/app/api/m5/{status,jobs,jobs/[id],jobs/[id]/action,jobs/[id]/video,memory,intelligence,strategies}/route.ts`.
- **Dashboard page:** `src/app/m5/page.tsx` (linked under `PRODUCE` in `src/lib/navGroups.ts`), displaying actual real status with zero fabricated progress bars:
  1. Autonomous Research & Evidence Coverage
  2. Knowledge Gap Report
  3. Explanation Plan
  4. Production Plan
  5. Agent Execution Status (10 Roles)
  6. Independent QA (`overallAutomatedVerdict` + `humanReviewStatus: NOT_VERIFIED`)
  7. Final Video Artifact (`<video controls>`)
  8. Strategy Comparison & Optimization
  9. Experiment Memory & Production Intelligence
- **Build & Smoke Verification:** Next.js `npm run build` compiled & generated `179/179` pages cleanly (including `/m5` and all 8 `/api/m5/*` routes); `dashboardSmoke.test.ts` verified all M5 routes and UI honesty checks (`144/144` dashboard tests pass).
