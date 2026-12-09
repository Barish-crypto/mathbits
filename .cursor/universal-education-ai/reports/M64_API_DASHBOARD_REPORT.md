# M6.4 API & Dashboard Integration Report (Phase M)

## 1. Backend API Endpoints (`C:/Project/video/server/src/api/routes.ts`)

| Endpoint | Purpose & Protection |
|---|---|
| `GET /api/m6/registry/artifacts` | Filterable/searchable paginated list (`type`, `job_id`, `lifecycle_status`, `integrity_status`, `search`), ownership-filtered, sanitized + `storageUsage` & `cacheStats` |
| `POST /api/m6/registry/artifacts` | Register immutable artifact (non-viewer RBAC, upload security, magic-byte MIME) |
| `GET /api/m6/registry/artifacts/:id` | Sanitized metadata, versions, dependencies, dependents, stale impact & audit history |
| `GET /api/m6/registry/artifacts/:id/versions` | Immutable version history |
| `POST /api/m6/registry/artifacts/:id/verify` | Live on-demand SHA256 + file size + MIME verification |
| `GET /api/m6/registry/artifacts/:id/dependencies` | Upstream dependencies, downstream dependents, stale impact & DAG validation |
| `GET /api/m6/registry/artifacts/:id/download` | Ownership-authorized streaming download (`res.sendFile`) |
| `POST /api/m6/registry/artifacts/:id/action` | Non-viewer RBAC lifecycle actions (`archive`, `mark_invalid`, `set_validation`, `set_approval`, `rollback`, `delete`) |

## 2. Dashboard UI (`C:/Project/video/dashboard/`)

- Next.js API proxies: `src/app/api/m6/registry/artifacts/{route.ts,[id]/route.ts,[id]/verify/route.ts,[id]/action/route.ts,[id]/download/route.ts}`.
- Component: `src/components/M64ArtifactRegistryPanel.tsx` mounted in `src/app/m6/page.tsx`.
- Explicitly renders four distinct, non-collapsed trust pillars: **`REGISTERED`**, **`INTEGRITY VERIFIED`**, **`SCIENTIFICALLY VALIDATED`**, and **`HUMAN APPROVED`**, alongside type/job/search filters, version history, dependency graph, FFprobe media metadata, storage deduplication usage, live Verify SHA256, Download, and Archive controls.
- Verified with `npx tsc --noEmit` (`0` errors), `npm test` (`147/147` pass), and `npm run build` (`188/188` routes compiled).
