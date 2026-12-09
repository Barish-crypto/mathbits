# M6.7.1 — Security & Data Ownership Report

**Files:** `server/src/m671/service.ts`, `server/src/m671/validation.ts`, `server/src/api/routes.ts`, `server/src/m6/security.ts`, `dashboard/src/lib/backend.ts`

## 1. Preserved Single Authentication & Authorization System

M6.7.1 creates **zero** second auth system. All `/api/create/*` routes pass through the existing JWT HS256 auth middleware in `server/src/api/routes.ts` and reuse `authorizeM6JobAccess`, `isValidSafeId`, and `assertPathWithinRoot` from `server/src/m6/security.ts`.

## 2. Enforced Security Controls

| Control | Implementation | Verified By |
|---|---|---|
| **Job ownership** | Every job stores `owner_id = user.id`; `GET /api/create/jobs` filters via `authorizeM6JobAccess(user, rec.owner_id)` | `m671.test.ts` (Bob sees 0 of Alice's jobs) |
| **Cross-user read/control isolation** | `getJobAuthorized`, `performAction`, and `getAuthorizedVideoFile` return HTTP `403` when caller is neither owner nor admin | `m671.test.ts` (`bobRead.status === 403`) |
| **Viewer RBAC** | `role === "viewer"` blocked with HTTP `403` on job creation (`POST /api/create/jobs`) and job control (`POST /api/create/jobs/:id/action`) | `m671.test.ts` (`viewerAttempt.httpStatus === 403`) |
| **Protected video & download links** | `/video` and `/download` verify caller ownership, re-verify M6.4 SHA256 integrity, and enforce `assertPathWithinRoot(allowedRoot, absolute_path)` | `service.ts:getAuthorizedVideoFile` + live HTTP `200` 5-way SHA256 check |
| **Input & ID validation** | `validateCreateVideoRequest` + `isValidSafeId(createJobId)` prevent malformed IDs and path traversal | `m671.test.ts` |
| **Log secret hygiene** | No JWT tokens, API keys, or secrets written to `job.logs` or audit trail | Code review of `service.ts` & `routes.ts` |

## 3. Documented Existing Auth Boundary Limitation

In local development mode (`DEMO_AUTH_ENABLED=true`), the Next.js server-side proxy auto-mints a single local owner demo JWT (`user-1`) so local single-user operation works seamlessly out of the box without a separate login page. Multi-tenant per-browser session login is not part of the existing local dashboard and is preserved honestly as a documented limitation; when distinct JWT `sub` identities are presented to the backend API, strict cross-user isolation is enforced and verified.
