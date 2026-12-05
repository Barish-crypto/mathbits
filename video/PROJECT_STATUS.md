# AI Reel Factory — PROJECT_STATUS

Updated: 2026-12-06 02:26 Asia/Saigon (UTC+7)

**Local commit:** `c87cd72` (`c87cd724cdd96ddc233089f909024bde0be4d7e7`) — `feat: complete AI Video Factory M7-M12` (111 files, not pushed)

## Environment

- Worktree: `C:\Project\video` (Windows) — **entire tree still untracked** under `C:\Project` (no commit per instructions)
- Node: `C:\Program Files\nodejs` v24.22.3
- FFmpeg: Gyan 9.1 (winget user-scope; auto-discovered by `platform.ts`)
- Backend: `http://127.0.0.1:3000` (restarted with audit fixes; `PUBLISH_PROVIDER=real`, `AUTH_REQUIRED=false`, `RATE_LIMIT_ENABLED=true`)
- Dashboard: `http://127.0.0.1:3001`
- DB: `C:\Project\video\server\data\reel_factory.db` (preserved, ~336 KB)
- `.env`: **absent** (no live credentials on machine)

## Milestone status

| Milestone | Status | Notes |
|-----------|--------|-------|
| M7 Dashboard | ✅ Done | 8/8 pages + API proxy |
| M8 Tests ≥50 | ✅ Done | Suite grew through later milestones |
| M9 Providers | ✅ Done | mock/real; no fake success |
| M10 OAuth | ✅ Done | adapters + activationRequired |
| M11 Docs | ✅ Done | README, API, Install, Deploy, limitations, .env.example clean |
| M12 Final validation | ✅ Done | See M12 section |
| **FINAL PRODUCTION AUDIT** | ✅ Done | See below — **not production-ready without credentials + remaining High findings** |

---

## FINAL AUDIT (2026-12-06 ~02:25 Asia/Saigon)

### Verification matrix

| Check | Result |
|-------|--------|
| Git status | `video/` fully untracked under `C:\Project`; sibling `node/`, `test/` also untracked |
| Secrets scan | No `.env`; `.env.example` placeholders only; no live-looking keys in source |
| `.gitignore` | **Added** — ignores `.env`, `node_modules`, `*.db`, `.next`, `outputs/` |
| `npm test` | **105/105 pass** (was 104; +1 JWT_SECRET auth test) |
| `tsc --noEmit` | **0 errors** |
| `server npm run build` | **success** |
| `dashboard npm run build` | **success** (20 routes) |
| BE `/health` | healthy / db ok |
| POST `/api/jobs` | 201 |
| Invalid JSON body | **400** (fixed; no process crash) |
| Invalid `{}` job | 400 validation |
| POST `/api/publish` (no OAuth) | `success:false`, `activationRequired:true` |
| POST `/api/render-jobs` | 201 → **completed**; MP4 `h264,1080x1920,30fps` |
| FE pages + `/api/jobs` proxy | HTTP 200 |
| DB preserved | yes |
| Live FreeLLM / S3 / social | **NOT verified** (no credentials) |

### Findings (severity · file · cause)

#### Critical

| # | Finding | File | Cause |
|---|---------|------|-------|
| C1 | API routes open without AuthN by default | `server/src/api/routes.ts`, `server/src/index.ts` | `AUTH_REQUIRED` defaults `false`; dashboard has no Bearer. Mutating endpoints callable by anyone on the network. |
| C2 | First-commit secret/deps blast radius | (repo root had no ignore) | Entire `video/` untracked including `node_modules` historically. **Mitigated:** added `C:\Project\video\.gitignore`. |

#### High

| # | Finding | File | Cause |
|---|---------|------|-------|
| H1 | Auth is shared-secret stub, not real JWT/JWKS | `server/src/security/authMiddleware.ts` | Any ≥10-char token accepted unless `JWT_SECRET` is a usable value; then token must equal secret. Not suitable for multi-user production. |
| H2 | S3 upload signing is not AWS SigV4 | `server/src/providers/storageProvider.ts` | Custom HMAC over a non-canonical string; real R2/S3 PUT will fail. Live S3 **not verified**. |
| H3 | Multi-agent orchestration incomplete | `server/src/workflows/engine.ts` | `executePipeline` only runs `ManagerAgent` → stage `research`. Other 11 agents exist but are not chained in production flow. |
| H4 | OAuth tokens & publish jobs in-memory only | `server/src/publishing/publisher.ts` | Lost on restart; no encrypted DB persistence; no HTTP `/oauth/callback` route. |
| H5 | Publish/OAuth HTTP surface incomplete | `server/src/api/routes.ts` | List accounts + publish only; connect/authorize/callback not exposed as routes. |

#### Medium

| # | Finding | File | Cause |
|---|---------|------|-------|
| M1 | CORS default `*` | `server/src/index.ts` | Ok for local; set `CORS_ORIGIN` for prod. |
| M2 | Rate limit in-memory / single-process | `server/src/security/rateLimiter.ts` | Not shared across replicas; reset on restart. Now **wired** when `RATE_LIMIT_ENABLED=true` (default). |
| M3 | Demo seed on every boot | `server/src/index.ts` | Creates new workflow each start. Gated by `AUTO_SEED_DEMO` (default true for local). |
| M4 | Docker compose not hardened | `docker-compose.yml` | No healthcheck, no non-root user, secrets via host env only; Postgres/Redis commented. |
| M5 | Jobs list/get have no per-user AuthZ | `server/src/api/routes.ts` | Returns all jobs; `userId` client-supplied on create. |
| M6 | Dashboard home stats are placeholders | `dashboard/src/app/page.tsx` | Not live DB aggregates. |

#### Low

| # | Finding | File | Cause |
|---|---------|------|-------|
| L1 | Legacy Vite `client/` still present | `client/` | Not primary UI; dashboard is. |
| L2 | Tiny MP4 when media missing | `ffmpegRenderer.ts` | Black-frame fallback (~4KB for 1s) — expected. |
| L3 | Parent repo `C:\Project` has no root `.gitignore` | `C:\Project` | `video/.gitignore` covers video subtree when committing from root with path. |

### Safe fixes applied this audit (no commit)

1. **`.gitignore`** — secrets, `node_modules`, DBs, builds.
2. **`index.ts`** — safe JSON parse (400), body size limit, JSON `Content-Type`, rate-limit wiring, opt-in `AUTH_REQUIRED`, `CORS_ORIGIN`, `AUTO_SEED_DEMO`.
3. **`authMiddleware.ts`** — when `JWT_SECRET` is usable, bearer must match (still demo-grade).
4. **`renderJobManager.ts` + schema** — persist `config_json`; recover queued/processing after restart; cancel removes from memory queue.
5. **`platform.ts`** — auto-discover winget FFmpeg/ffprobe on Windows.
6. **`ffmpegRenderer.ts`** — Windows-safe concat paths (forward slashes).
7. **`engine.ts`** — default DB path aligned to `./data/reel_factory.db`.
8. **`.env.example`** — documented new security/runtime knobs.
9. **Tests** — JWT_SECRET mismatch case; platform discovery assertions.

### Remaining blockers for production

- **Credentials required (not present):** `FREELLM_API_KEY` / `OPENAI_API_KEY` / `GEMINI_API_KEY`, image/voice/video keys, `S3_*`, TikTok/Instagram/YouTube OAuth client secrets + approved apps.
- **Must fix before public deploy:** enforce AuthN/AuthZ (real JWT), replace S3 signer or use AWS SDK, complete multi-agent pipeline, persist OAuth tokens, expose OAuth callback routes.
- **Do not claim:** live FreeLLM, live S3, live social publish — all **unverified**.

### Integrations status

| Integration | Code ready | Live verified |
|-------------|------------|---------------|
| FreeLLMAPI / OpenAI / Gemini chat | Yes (retry/timeout/fallback) | **No** — no keys |
| Image / Voice / Video providers | Yes (fail-closed in real) | **No** |
| S3/R2 storage | Partial (signing incomplete) | **No** |
| TikTok / IG / YouTube OAuth publish | Adapters + activationRequired | **No** |
| FFmpeg local render | Yes | **Yes** — h264 1080×1920@30 |
| SQLite persistence | Yes | **Yes** |

---

## M11 docs delivered

| Doc | Path |
|-----|------|
| README | `C:\Project\video\README.md` |
| Installation | `C:\Project\video\docs\INSTALLATION.md` |
| API | `C:\Project\video\docs\API.md` |
| Deployment | `C:\Project\video\DEPLOYMENT_GUIDE.md` |
| Limitations | `C:\Project\video\KNOWN_LIMITATIONS.md` |
| Status | `C:\Project\video\PROJECT_STATUS.md` |
| Env template | `C:\Project\video\.env.example` |

## Rules followed

- No project rewrite; existing work preserved
- DB not deleted; backend restarted only as needed
- No fake live API success; credentials blockers documented
- **No commit** — awaiting user decision
