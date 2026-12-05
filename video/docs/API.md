# AI Reel Factory — API

Base URL (local): `http://127.0.0.1:3000`

All JSON responses use `Content-Type: application/json`. CORS is open (`*`) for local development.

Dashboard (Next.js) proxies the same paths from `http://127.0.0.1:3001/api/...` → backend via `BACKEND_URL`, forwarding `Authorization: Bearer …` from `BACKEND_API_TOKEN` when set.

## Auth (default ON)

`AUTH_REQUIRED` defaults to **true**. All `/api/*` routes require `Authorization: Bearer <HS256 JWT>` except:

- `GET /health`
- `POST /api/auth/token` (demo mint; disable with `DEMO_AUTH_ENABLED=false`)
- `GET /oauth/callback` and `GET /api/oauth/callback`

### `POST /api/auth/token`

Mint a local demo JWT (requires usable `JWT_SECRET`).

```json
{ "userId": "user-1", "email": "demo@example.com", "role": "owner" }
```

Response `201`: `{ "token": "...", "tokenType": "Bearer", "expiresIn": 86400, "user": {...} }`

### `GET /api/stats`

Live job counters from SQLite: `{ totalVideos, inProgress, completed, failed }`.

### OAuth HTTP surface

- `GET /api/oauth/authorize?platform=tiktok|instagram|youtube` → `{ authorizationUrl, state, redirectUri }`
- `POST /api/oauth/connect` `{ platform, code, redirectUri? }` → social account (+ encrypted token persist)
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

## Video jobs

### `GET /api/jobs`

List jobs (newest first).

### `POST /api/jobs`

Create a job.

Body:

```json
{
  "topic": "AI trends",
  "mode": "faceless",
  "language": "en",
  "durationTarget": 30,
  "userId": "user-1"
}
```

- `mode`: `faceless` | `avatar` | `cinematic`
- `language`: `en` | `vi`

Responses:

- `201` `{ "jobId": "job-...", "status": "created" }`
- `400` `{ "error": "..." }`

### `GET /api/jobs/:id`

Single job or `404`.

## Workflows

### `GET /api/workflows/:id`

Workflow state (`currentStage`, `completedStages`, `paused`, `cancelled`, `data`) or `404`.

## Render jobs

### `GET /api/render-jobs`

List render jobs.

### `POST /api/render-jobs`

Body (validated):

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

## QA / Publishing lists

### `GET /api/qa-runs`

### `GET /api/publishing-jobs`

### `GET /api/social-accounts`

Account rows reflect OAuth configuration. In `PUBLISH_PROVIDER=real` without credentials, accounts are `disconnected` with `activationRequired` / hints (not fake-connected).

### `POST /api/publish`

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
| 404 | Missing resource / unknown route |
| 500 | Unexpected server error |
| 502 | Dashboard proxy cannot reach backend |
