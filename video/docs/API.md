# AI Reel Factory — API

Base URL (local): `http://127.0.0.1:3000`

All JSON responses use `Content-Type: application/json`.

**CORS:** unset `CORS_ORIGIN` → `http://127.0.0.1:3002` (MO-DASHBOARD FE). Explicit `*` is allowed but audited as a warning. Security headers (`X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `CSP`, `Permissions-Policy`) are always applied.

Dashboard (Next.js) proxies the same paths from `http://127.0.0.1:3002/api/...` → backend via `BACKEND_URL`, forwarding `Authorization: Bearer …` from `BACKEND_API_TOKEN` when set.

## Auth (default ON)

`AUTH_REQUIRED` defaults to **true**. All `/api/*` routes require `Authorization: Bearer <HS256 JWT>` except:

- `GET /health`
- `POST /api/auth/token` (demo mint; off by default in production — see SECURITY.md)
- `GET /oauth/callback` and `GET /api/oauth/callback`

### Multi-tenant AuthZ

JWT `sub` is the tenant owner id. Non-admin callers:

- **Create** jobs/accounts with owner = JWT `sub` (body `userId` spoof ignored)
- **List/get** only own `video_jobs` (+ render/qa/publishing joined through parent job)
- Cross-tenant access returns **404** (no existence leak)
- Role `admin` may list/mutate across tenants

### `POST /api/auth/token`

Mint a local demo JWT (requires usable `JWT_SECRET`). Local/dev: on by default. Production (`NODE_ENV=production` / `PRODUCTION=true`): **403** unless `DEMO_AUTH_ENABLED=true`. Explicit `DEMO_AUTH_ENABLED=false` always disables.

```json
{ "userId": "user-1", "email": "user-1@local.demo", "role": "owner" }
```

- Default email when omitted: `{userId}@local.demo` (unique per user).
- Allowed roles: `owner` | `viewer`. Role `admin` → **403** unless `DEMO_AUTH_ALLOW_ADMIN=true`.
- Response `201`: `{ "token": "...", "tokenType": "Bearer", "expiresIn": 86400, "user": {...} }`

### `GET /api/stats`

Live job counters from SQLite: `{ totalVideos, inProgress, completed, failed }` — **scoped to JWT `sub`** unless admin / AuthN off.

### `GET /api/analytics/snapshots`

Tenant-scoped via publish chain (admin / open mode sees all).

### `GET /api/settings/providers`

Provider metadata only — **`api_key_encrypted` never returned**; includes `has_api_key` (0|1).

### OAuth HTTP surface

- `GET /api/oauth/authorize?platform=tiktok|instagram|youtube` → `{ authorizationUrl, state, redirectUri }`
- `POST /api/oauth/connect` `{ platform, code, redirectUri? }` → social account (+ encrypted token persist); owner from JWT
- `GET /oauth/callback?code=&state=platform:nonce` → connect handler

## Health

### `GET /health`

Returns DB connectivity status.

```json
{
  "status": "healthy",
  "timestamp": "2026-12-06T00:00:00.000Z",
  "database": "ok",
  "details": "All systems operational"
}
```

### `GET /api/ops/resources`

Auth-protected (same as other `/api/*` when `AUTH_REQUIRED=true`). Returns **real** host/process readings — no fake gauges.

```json
{
  "freemem": 8589934592,
  "totalmem": 17179869184,
  "rss": 89456640,
  "diskFreeBytes": 214748364800,
  "diskFreeMb": 204800,
  "diskPath": "C:\\Project\\video\\server",
  "diskSource": "statfs",
  "diskReason": null,
  "uptime": 123.45,
  "node": "v24.22.3",
  "gpuClaim": "unproven",
  "preflightEnabled": true,
  "thresholds": { "minFreeDiskMb": 1024, "maxRssMb": 0, "memoryFailClosed": false },
  "timestamp": "2026-12-07T00:00:00.000Z"
}
```

- `diskFreeBytes` / `diskFreeMb` may be `null` when probes are unavailable (`diskSource: "skipped"` + `diskReason`).
- `gpuClaim` is `"unproven"` or `"cpu-only"` only (never invents GPU wins). Override with `GPU_CLAIM=cpu-only` if desired.
- Render preflight env: `RESOURCE_PREFLIGHT=0` skips gates; `MIN_FREE_DISK_MB` (default 1024) fail-closed; `MAX_RSS_MB` (default 0 = off); `MEMORY_FAIL_CLOSED=1` promotes RSS over max to throw.

## Video jobs

### `GET /api/jobs`

List jobs for the authenticated tenant (newest first). Admin sees all.

### `POST /api/jobs`

Create a job owned by JWT `sub`.

Body:

```json
{
  "topic": "AI trends",
  "mode": "faceless",
  "language": "en",
  "durationTarget": 30
}
```

- `mode`: `faceless` | `avatar` | `cinematic`
- `language`: `en` | `vi`
- `userId` in body is ignored for non-admin (AuthZ)

Responses:

- `201` `{ "jobId": "job-...", "status": "created", "userId": "..." }`
- `400` `{ "error": "..." }`

### `GET /api/jobs/:id`

Single job or `404` (including IDOR).

## Workflows

### `GET /api/workflows/:id`

Workflow state (`currentStage`, `completedStages`, `paused`, `cancelled`, `data`) or `404` if missing / not owned.

## Render jobs

### `GET /api/render-jobs`

List render jobs for the tenant (via parent `video_jobs.user_id`).

### `POST /api/render-jobs`

Body (validated). Parent `videoJobId` must exist **and** be owned by the caller.

```json
{
  "videoJobId": "job-...",
  "width": 1080,
  "height": 1920,
  "fps": 30,
  "scenes": [
    {
      "sceneNumber": 1,
      "type": "image",
      "mediaPath": "C:/path/scene.png",
      "durationSec": 2,
      "transition": "fade"
    }
  ],
  "audio": {},
  "subtitles": [],
  "outputPath": "C:/Project/video/server/outputs/out.mp4"
}
```

`201` `{ "jobId": "...", "status": "queued" }`

### `POST /api/render-jobs/:id/retry`

Re-queue a `failed` / `cancelled` render job that still has `config_json`. Tenant-scoped.

- `200` `{ "jobId", "status": "queued", "retried": true }`
- `409` not recoverable
- `404` missing / not owned

Dashboard **Rendering** page exposes a Retry button for failed/cancelled jobs (`/api/render-jobs/:id/retry` proxy).

## QA / Publishing lists

### `GET /api/qa-runs`

### `GET /api/publishing-jobs`

Tenant-scoped via parent video job.

### `GET /api/social-accounts`

Account rows reflect OAuth configuration, filtered by tenant when AuthN is on. In `PUBLISH_PROVIDER=real` without credentials, accounts are `disconnected` with `activationRequired` / hints (not fake-connected).

### `POST /api/publish`

Requires ownership of `videoJobId`. Parent row must exist (FK enforced).

```json
{
  "videoJobId": "job-...",
  "platform": "tiktok",
  "title": "My reel",
  "description": "...",
  "hashtags": ["ai", "shorts"]
}
```

`platform`: `tiktok` | `instagram` | `youtube`

Response includes `success`, optional `platformPostId` / `url`, and when blocked:

```json
{
  "success": false,
  "mode": "real",
  "activationRequired": true,
  "activationHints": ["..."],
  "error": "..."
}
```

## Analytics

### `GET /api/analytics/snapshots`

### `GET /api/analytics/recommendations?videoJobId=`

When authenticated, foreign/missing `videoJobId` → `404`.

```json
{ "recommendations": ["...", "..."] }
```

## Settings

### `GET /api/settings/providers`

### `GET /api/settings/budgets`

## Errors

| Code | Meaning |
|------|---------|
| 400 | Validation / bad input |
| 401 | Missing/invalid Bearer JWT |
| 403 | Demo mint disabled / insufficient role |
| 404 | Missing resource / IDOR / unknown route |
| 409 | Conflict (e.g. retry refused, OAuth activationRequired) |
| 500 | Unexpected server error |
| 502 | Dashboard proxy cannot reach backend |
| 503 | Auth misconfigured (unusable JWT_SECRET) |
