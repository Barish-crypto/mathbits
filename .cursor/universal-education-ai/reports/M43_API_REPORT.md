# M4.3 Production API & Dashboard Report

Date: 2026-12-09

## 1. Backend HTTP Endpoints (`video/server/src/api/routes.ts`)
All routes are served through the existing `ApiRouter` behind the server's Bearer JWT authentication middleware:

| Method | Path | Purpose | Status Codes |
|---|---|---|---|
| `GET` | `/api/m43/domains` | Honest M4.2/M4.3 domain capability matrix + limitations | `200` |
| `GET` | `/api/m43/jobs` | List recent M4.3 production jobs (`?limit=`) | `200` |
| `POST` | `/api/m43/jobs` | Create job (`topic`, `language`, `orientation`, `targetDurationSec`, `startImmediately?`) | `201`, `400` |
| `GET` | `/api/m43/jobs/:id` | Full job overview, 16 stage records, artifacts, validation summary, final video metadata | `200`, `404` |
| `POST` | `/api/m43/jobs/:id/start` | Start job asynchronously (`202`) or synchronously (`awaitCompletion: true` → `200`) | `202`, `200`, `404` |
| `POST` | `/api/m43/jobs/:id/resume` | Resume from last valid SHA256 checkpoint | `202`, `200`, `404` |
| `POST` | `/api/m43/jobs/:id/cancel` | Request cooperative cancellation | `200`, `404` |
| `GET` | `/api/m43/jobs/:id/artifacts` | List versioned artifacts + live disk SHA256 integrity status | `200`, `404` |
| `GET` | `/api/m43/jobs/:id/reports` | Return latest `qc_report`, `traceability_manifest`, `scientific_claims`, `timeline` | `200`, `404` |
| `GET` | `/api/m43/jobs/:id/video` | Stream `final.mp4` (`video/mp4`) via `res.sendFile` | `200`, `404` |

## 2. Dashboard Proxies & Minimal Console (`video/dashboard/`)
- Proxies reuse `proxyToBackend()` (automatic Bearer JWT injection + expired-token remint) under `src/app/api/m43/*`.
- Minimal page at `/m43` (`src/app/m43/page.tsx`) displays all 9 required views:
  1. Job overview + create/start/resume/cancel actions
  2. All 16 pipeline stages with real statuses & `durationMs`
  3. Domain, concept & honest capability status
  4. Research & evidence traceability (sources, claims, verification badges)
  5. Script & storyboard stage statuses
  6. Render progress (`completedStages / 16` — zero fake percentages)
  7. QC status (automated verdict vs overall verdict)
  8. Final video `<video controls>` player + SHA256 + FFprobe metrics
  9. Warnings, `NOT_VERIFIED` items, and explicit domain limitations
