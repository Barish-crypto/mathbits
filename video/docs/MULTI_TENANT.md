# AI Reel Factory — Multi-tenant AuthZ

Updated: 2026-12-06 Asia/Saigon (UTC+7)

## Model

- Tenant key = JWT claim **`sub`** (mapped to `req.user.id`).
- Resources owned via `video_jobs.user_id` (and joins for render / QA / publishing).
- Role `admin` may list/mutate across tenants; `owner` / `viewer` are tenant-scoped (role hierarchy still used for `requireRole` gates).

## Ownership rules

| Action | Behavior |
|--------|----------|
| `POST /api/jobs` | Owner = JWT `sub`. Body `userId` **ignored** for non-admin (anti-spoof). |
| `GET /api/jobs`, `/api/stats` | Filter `user_id = sub` unless admin / AuthN off. |
| `GET /api/jobs/:id`, workflows | Missing **or** foreign → **404** (no existence leak). |
| Render / QA / publishing lists | Join through parent `video_jobs.user_id`. |
| `POST /api/render-jobs`, `/api/publish` | Parent job must exist **and** be owned. |
| `POST /api/render-jobs/:id/retry` | Same tenant check via parent job. |
| Social accounts / OAuth connect | Persist / filter by JWT owner. |

Open local debug (`AUTH_REQUIRED=false`): no user on the request → global lists (legacy). Do not use on shared networks.

## IDOR stance

- Prefer **404** over 403 for cross-tenant reads/writes.
- Automated coverage: `server/src/security/authz.test.ts` (two users + admin).
- Live check (this session): user-A create with spoofed body still lands as `user-a`; user-B list miss + get 404.

## Related

- [SECURITY.md](./SECURITY.md) — secrets, CORS, rotation
- [API.md](./API.md) — route contracts
- Code: `server/src/security/ownership.ts`, `server/src/api/routes.ts`, `server/src/index.ts` (passes `user` into router)
