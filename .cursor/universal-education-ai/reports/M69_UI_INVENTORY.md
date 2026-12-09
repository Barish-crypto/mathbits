# M6.9 — Complete Existing UI Inventory (Phase A)

Audited directory: `C:/Project/video/dashboard/src/app/` (37 `page.tsx` routes) and `C:/Project/video/dashboard/src/components/`.

## 1. Current Primary & Operational Pages
| Route | Current Implementation | Real Data vs Gaps |
|---|---|---|
| `/create` | `CreateUnifiedStudio.tsx` + M4/M6 capabilities + M6.8 Telemetry Bar & Tab 7 | Real M6.7.1 + M6.8 backend; fully working. Needs deep link to Unified Job Detail (`/jobs/[id]`) & Unified Ops Dashboard (`/dashboard`). |
| `/dashboard` | Legacy `dashboard/page.tsx` (`Stats` + `Providers` board from `/api/stats` & `/api/providers/status`) | **GAP:** Not yet the M6.9 18-view Unified Operations Dashboard. Must preserve existing stats/provider smoke hooks while upgrading `/dashboard` into the unified 18-view Operations Console powered by `/api/v1/*` + live SSE/polling. |
| `/jobs` | Legacy `video_jobs` table (`GET /api/jobs`) | **GAP:** Does not list unified M6.7.1 Create / M6 jobs alongside legacy jobs. |
| `/jobs/[id]` | Legacy `JobDetailPage` (`GET /api/jobs/:id`) | **GAP:** Only inspects legacy `video_jobs`; cannot display unified M6.7.1/M6 job identity, DAG, resource leases, worker state, research/claims, script/storyboard, audio/subtitles, FFprobe render metadata, separated QC verdicts, verified MP4 result download, M6.4 artifact versions, M6.5 knowledge provenance, logs, trace, incidents, or recovery runs. |
| `/m6` | Stacked `M62WorkflowPanel`, `M64ArtifactRegistryPanel`, `M65KnowledgeTraceabilityPanel`, `M66MultiJobPanel`, `M67TemplateIntelligencePanel`, `M68ObservabilityPanel` | Real M6 data, preserved for backward compatibility. |
| `/m43`, `/m45`, `/m5` | Specialist engine consoles | Preserved intact. |
| `/settings` | Brand pack, health stamp, `/api/ops/resources`, M18 ops, Epidemic audio | Preserved intact; also accessible inside Unified Ops Dashboard View 18. |
| Other 28 lab pages | `/knowledge`, `/virtual-studio`, `/analysis`, `/qa`, `/rendering`, etc. | Preserved intact; never broken. |

## 2. Navigation & UX Audit (`navGroups.ts`)
- Primary nav (`PRIMARY`) is intentionally concise (`Home`, `Create`, `Jobs`, `Knowledge`, `Settings`) — verified by `navGroups.test.ts` (`no duplicate hrefs`, `Primary nav is MathBits-only`). We MUST NOT break `navGroups.test.ts`!
- `/dashboard` ("Ops Dashboard") and `/m6` ("M6 Video OS") live in `PRODUCE` and are linked prominently from `/create`, `/jobs`, and `/dashboard`.
- Loading/empty/error states are inconsistent across legacy pages; the new Unified Operations Dashboard (`M69UnifiedOpsDashboard.tsx`) and Unified Job Detail / Video Result views will implement explicit loading skeletons, empty states, honest error banners, refresh recovery, and responsive desktop/mobile layouts.
