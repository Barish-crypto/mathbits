# AI Reel Factory — Release Readiness

**Updated:** 2026-12-06 ~07:26 Asia/Saigon (UTC+7)  
**Branch:** `cursor/providers-ux-pollinations-39c5` (local; **not pushed**)  
**Includes:** Free Providers UX + prefer Pollinations + create-job E2E + batch free videos

## Verdict

# READY FOR LOCAL FREE PRODUCTION ($0)

Live FreeLLMAPI at `http://127.0.0.1:31415/v1` verified for chat/images/speech.  
Vertical MP4s produced via free pipeline (FreeLLM + Pollinations prefer + FFmpeg fallback).  
Dashboard create-job: form → `POST /api/jobs` → status page (`/jobs/:id`) verified.  
Not **READY FOR STAGING** until social/S3 creds land. Demo mint is **production-safe by default** (`NODE_ENV=production` / `PRODUCTION=true` → mint 403 unless `DEMO_AUTH_ENABLED=true`).

## Stop-criteria checklist

| Criterion | Status |
|-----------|--------|
| No remaining safely actionable Critical/High | ✅ |
| Tests pass | ✅ **149/149** (`npm test`) |
| Typecheck | ✅ server + dashboard `tsc --noEmit` 0 |
| Dashboard create-job E2E | ✅ form proxy 201 → GET status 200 → `/jobs/:id` 200; `duration_target` persisted |
| Free Providers board | ✅ daily remaining + prefer Pollinations + image order |
| COST_MODE=free_only hard $0 | ✅ paid providers rejected; batch spentCents=0 |
| Live free batch MP4 | ✅ 4/4 new topics; daily **10/20** |
| Docs match code | ✅ this file + PROJECT_STATUS |
| External blockers documented | ✅ FreeLLM live; S3 / social still external |

## Evidence (this session)

- Prefer Pollinations when FreeLLM image near quota / 429: order `pollinations → freellmapi → ffmpeg_local`
- Batch paths (Asia/Saigon ~07:23–07:25):
  - `C:\Project\video\server\outputs\free\job-free-1796516595256\final.mp4` (image_1=pollinations)
  - `C:\Project\video\server\outputs\free\job-free-1796516628457\final.mp4`
  - `C:\Project\video\server\outputs\free\job-free-1796516667156\final.mp4`
  - `C:\Project\video\server\outputs\free\job-free-1796516692192\final.mp4`
- Quota after batch: daily **10/20**, spentCents=**0**, FreeLLM soft image hint `image:45/60`, preferPollinations=true
- Create-job: `durationTarget` saved; FE `/api/jobs` + `/api/jobs/:id` + detail page auto-refresh
- Report JSON: `C:\Project\video\server\outputs\free\batch-report.json`

## Remaining blockers (external / ops — not safely fakeable)

1. FreeLLM NovAI image daily free-call limit → Pollinations may 402 → FFmpeg stills (still $0)
2. SigV4 S3 / social OAuth credentials still absent
3. Prefer `NODE_ENV=production` (or `PRODUCTION=true`) on exposed hosts — demo mint defaults **off**
4. 20/day depends on FreeLLM upstream free quotas — scheduler pauses when exhausted

## Rules honored

- No push / deploy / paid API burn / social publish / fake live success
- No destructive git (`reset --hard` / `clean -fd`)
- BE/FE kept running; DB preserved
