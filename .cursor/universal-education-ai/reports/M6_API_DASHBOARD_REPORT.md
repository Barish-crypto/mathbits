# M6 Unified API & Dashboard Report (Phase L)

**Backend Routes:** `C:/Project/video/server/src/api/routes.ts` (`/api/m6/*`)  
**Dashboard Page:** `C:/Project/video/dashboard/src/app/m6/page.tsx`  
**Next.js API Proxies:** `C:/Project/video/dashboard/src/app/api/m6/**`  
**Navigation Wiring:** `C:/Project/video/dashboard/src/lib/navGroups.ts`

## 1. Backend API Endpoints (`/api/m6/*`)

| Method & Path | Purpose | Auth & Validation |
|---|---|---|
| `GET /api/m6/status` | Global OS diagnostics, scheduler host telemetry, workflow DAG, templates, recovery events | JWT Bearer (`requireAuth`) |
| `GET /api/m6/templates` | List 10 versioned templates with honest `IMPLEMENTED` vs `UNSUPPORTED` domain flags | JWT Bearer |
| `POST /api/m6/recovery/sweep` | Trigger stale-lock & interrupted-job recovery sweep | JWT Bearer + `owner`/`admin` role (403 for `viewer`) |
| `GET /api/m6/artifacts` | List content-addressed artifacts filtered by job ownership | JWT Bearer + `authorizeM6JobAccess` |
| `GET /api/m6/jobs` | List authorized jobs + live scheduler snapshot | JWT Bearer + `authorizeM6JobAccess` |
| `POST /api/m6/jobs` | Submit new job with topic validation, priority, duration, and idempotency key | JWT Bearer + `validateTopicInput` |
| `GET /api/m6/jobs/:id` | Inspect job state, artifacts, 10-link traceability graph, and audit events | JWT Bearer + `isValidSafeId` (400) + owner check (403) |
| `POST /api/m6/jobs/:id/action` | Execute `pause`, `resume`, `cancel`, or `retry` | JWT Bearer + `isValidSafeId` + owner check |
| `GET /api/m6/jobs/:id/video` | Stream authorized final MP4 confined strictly within job `workDir` | JWT Bearer + `isValidSafeId` + owner check + `assertPathWithinRoot` |

## 2. Dashboard Integration (`/m6`)

Added Next.js proxy routes under `dashboard/src/app/api/m6/`:
- `status/route.ts`, `templates/route.ts`, `recovery/sweep/route.ts`, `artifacts/route.ts`, `jobs/route.ts`, `jobs/[id]/route.ts`, `jobs/[id]/action/route.ts`, `jobs/[id]/video/route.ts`.

Dashboard `/m6` surface integrates cleanly into the existing website theme and provides:
- Create job form (topic, priority, target duration, media render toggle)
- Global job table & queue monitor with Pause / Resume / Retry / Cancel controls
- Resource monitor (measured CPU cores, RAM, RSS, active/queued leases, honest `GPU=false`)
- Workflow DAG stage viewer (`M6_DEFAULT_WORKFLOW_DEFINITION`)
- Job inspector: Artifact browser (SHA256 + version), 10-link Knowledge Traceability view (flags unsupported scenes), Quality report & `NOT_VERIFIED` human review honesty, Audit events, and MP4 player/download
- Production templates catalog (10 versioned templates) & Recovery Sweep control.

## 3. Build & Smoke Verification

- `video/dashboard`: `npx tsc --noEmit` PASS (0 errors), `npm test` **145/145 PASS** (including new M6 smoke test), `npm run build` **PASS** (`184/184` routes compiled cleanly).
