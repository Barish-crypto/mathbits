# M6.9 — Unified Job Detail Experience Report (Phase J)

## Implementation
- Component: `C:/Project/video/dashboard/src/components/M69UnifiedJobDetail.tsx`
- Route Integration: `C:/Project/video/dashboard/src/app/jobs/[id]/page.tsx` (automatically routes `create-*` / `m6-*` IDs to `M69UnifiedJobDetail` powered by `GET /api/v1/jobs/:id`, while preserving legacy `job-*` fallback).

## Displayed Real Backend Data Across 5 Clean Tabs
1. **Tab 1 — Overview & Video Result**: Job identity (`create_job_id`, `request_id`, `m6_job_id`, `workflow_execution_id`), topic, domain + capability status, learning objectives, target audience, template & version, current status + outcome + stage + actual progress, live pause/resume/cancel/retry buttons, Video Result panel, Technical QC, Scientific Validation, and Source References.
2. **Tab 2 — Workflow DAG & Timeline**: Full production stage timeline with service ownership and durations, M6.2 executable workflow DAG node states, attempts, and checkpoint count.
3. **Tab 3 — Script, Storyboard & Claims**: Timestamped script segments with claim links, storyboard scenes with visual goals & claim-to-scene timecode mappings, and subtitle cues.
4. **Tab 4 — Artifacts & Provenance**: All registered M6.4 artifacts with immutable versions, 4-axis verification badges, live SHA256 re-verification (`POST /api/v1/artifacts/:id/verify`), authorized downloads, M6.5 knowledge provenance chain, and job audit trail.
5. **Tab 5 — Logs, Trace, Incidents & Recovery**: M6.8 distributed trace & spans, worker heartbeat state, active incidents, recovery history runs, and structured logs.

## Live Verification
- All 3 live E2E job pages (`/jobs/create-1796852971420-e8b258`, `/jobs/create-1796852989603-520cd4`, `/jobs/create-1796853008165-c377cc`) returned HTTP `200` and loaded complete data from `GET /api/v1/jobs/:id`.
