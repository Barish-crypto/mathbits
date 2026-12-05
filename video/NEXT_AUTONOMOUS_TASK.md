# Next Autonomous Task

**Generated:** 2026-12-06 ~02:45 Asia/Saigon (UTC+7)  
**After:** VP-12 release-readiness P0 loop (admin-mint guard + email/FK create + analytics/providers hardening)

## Priority queue (self-generated)

### P0 — External (blocked without human secrets)
- Provide offline `.env` with usable `JWT_SECRET`, `ENCRYPTION_KEY`, and at least one LLM key
- Re-verify **one** cheap FreeLLM call + fail-closed paths (no burn loops)

### P1 — Staging gate (code+ops, no spend)
- Default-path checklist: `DEMO_AUTH_ENABLED=false`, `DEMO_AUTH_ALLOW_ADMIN` unset, `CORS_ORIGIN` concrete, rotate secrets
- Remint dashboard `BACKEND_API_TOKEN` after BE restart; document in DEPLOYMENT_GUIDE smoke

### P2 — Integration depth (when credentials exist)
- Live S3/R2 SigV4 PUT with tiny object; confirm no local fallback unless `STORAGE_LOCAL_FALLBACK=true`
- One OAuth sandbox connect (TikTok **or** YouTube) → encrypted persist → publish fail-closed still honest without full approval

### P3 — Hardening polish
- Redis/Postgres path design notes only unless explicitly requested to implement
- YouTube resumable binary upload completion against local rendered MP4
- Dashboard per-browser auth (today: process-level `BACKEND_API_TOKEN`)

### P4 — Quality / DX
- Light load script refresh (20–50 job creates) under AuthZ
- Keep AGENT.md test counts in sync when suite grows

## Do not do next (unless user overrides)

- Push / deploy / social live publish / fake success
- Destructive git or DB wipe
- Spend loops on paid APIs

## Suggested first action for next worker

1. Read `RELEASE_READINESS.md` + `NIGHTLY_FINAL_REPORT.md`
2. If no `.env` credentials → mark P0 external blocked and improve staging checklist / smoke only
3. If credentials present → run P0 live FreeLLM single-call verification, then P2 S3
