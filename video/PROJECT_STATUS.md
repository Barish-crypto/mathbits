# AI Reel Factory — PROJECT_STATUS

Updated: 2026-12-06 02:32 Asia/Saigon (UTC+7)

**Session:** Nightly production hardening (VP-10)  
**Local commit:** `d0aa11b` on `cursor/nightly-hardening-bb13` — **not pushed**

## Environment

- Worktree: `C:\Project\video` (Windows)
- Node: `C:\Program Files\nodejs` v24.22.3
- FFmpeg: Gyan 9.1 (auto-discovered)
- Backend: `http://127.0.0.1:3000` — `AUTH_REQUIRED=true`, HS256 JWT, `PUBLISH_PROVIDER=real`, `LLM_PROVIDER=mock`, `RATE_LIMIT_ENABLED=true`
- Dashboard: `http://127.0.0.1:3001` — proxies with `BACKEND_API_TOKEN`
- DB: `C:\Project\video\server\data\reel_factory.db` (**preserved**, ~360 KB)
- `.env`: **absent** (no live credentials)

## Milestone / hardening status

| Item | Status | Notes |
|------|--------|-------|
| M7–M12 baseline | ✅ | Prior work retained |
| C1 AuthN default | ✅ | `AUTH_REQUIRED` default true; all `/api/*` gated |
| H1 JWT HS256 | ✅ | `jwt.ts` sign/verify; stub equality removed |
| H2 S3 SigV4 | ✅ | Code ready; **live S3 not verified** |
| H3 Full agent chain | ✅ | Manager→…→analytics |
| H4/H5 OAuth persist + routes | ✅ | AES-GCM DB + authorize/connect/callback |
| Queue recover + retry | ✅ | Render recover + `retryJob` |
| FreeLLM fail-closed + rate | ✅ | No keys + `LLM_RATE_LIMIT_PER_MIN` |
| Dashboard live stats | ✅ | `/api/stats` |
| Logging / migrations | ✅ | `LOG_FILE`, `schema_migrations` |
| Light load | ✅ | 20/20 job creates ~710ms |
| Tests | ✅ | **112/112** + `tsc` 0 |

## Live verification (this session)

| Check | Result |
|-------|--------|
| `GET /health` | healthy / db ok |
| Unauth `POST /api/jobs` | **401** |
| `POST /api/auth/token` | 201 JWT |
| Auth `GET /api/jobs` | 200 |
| `GET /api/oauth/authorize` (no TikTok creds) | **409** + `activationRequired` |
| `POST /api/publish` | `success:false`, `activationRequired:true` |
| FE `/` + `/api/jobs` + `/api/stats` | 200 |
| Load 20× POST jobs | 20/20 |
| Live FreeLLM / S3 / social | **NOT verified** |

## Findings residual

| # | Severity | Note |
|---|----------|------|
| M5 | Medium | Job list not per-user AuthZ scoped |
| M1 | Medium | CORS still `*` unless `CORS_ORIGIN` set |
| M2 | Medium | Rate limit single-process |
| — | Blocker | No production credentials on machine |

## Rules followed

- No push; no social publish; no paid API burn
- DB not deleted; no `reset --hard` / `clean -fd`
- No fake live success
- Local checkpoint commit after secret scan only
