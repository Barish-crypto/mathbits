# M6.10 — API Security Audit & Verification Report (Phase D)

**Scope:** All 54+ `/api/v1/*` routes (`server/src/m69/router.ts`), HTTP edge (`server/src/index.ts`), and Next.js proxy (`dashboard/src/app/api/v1/[...path]/route.ts`).

## 1. Controls Audited & Hardened
- **Authentication & Authorization**: Every `/api/v1/*` endpoint requires valid Bearer HS256 JWT (`401 AUTHENTICATION_REQUIRED`) + RBAC + per-owner authorization (`403 PERMISSION_DENIED`).
- **Content-Type Validation (M6.10 Added)**: Non-empty `POST`/`PUT`/`PATCH` requests to `/api/v1/*` with non-`application/json` `Content-Type` return HTTP **`415 Unsupported Media Type`** (verified live!).
- **Request Size & Rate Limits**: Global HTTP body hard cap `MAX_BODY_BYTES = 2 MB` (`413`), sliding-window rate limiter (`429 RATE_LIMITED`), fail-closed config parser.
- **Pagination Bounds**: `parseBoundedPagination()` clamps `limit <= 100` and `offset >= 0` across all list endpoints (`limit=99999, offset=-5` clamped cleanly in `m610.test.ts`).
- **SQL Injection Protection**: 100% parameterized SQLite prepared statements (`?` bindings); tested with `' OR '1'='1'; DROP TABLE m671_create_jobs; --` with zero error or injection.
- **CRLF / Header / Log Injection Protection (M6.10 Added)**: `sanitizeHeaderValue()` and `sanitizeLogField()` strip `\r`, `\n`, `\0`, and ANSI escape codes from `X-Request-Id`, `X-Correlation-Id`, and log strings.
- **CORS & Security Headers**: CORS defaults to `http://127.0.0.1:3002`, Bearer JWTs (no auth cookies → CSRF surface minimized), `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`, `Content-Security-Policy: default-src 'none'`.
- **Response Data Minimization**: Verified live in `m610_live_e2e_evidence.json` — public API responses strip `absolute_path` / `file_path` (all 5 live API responses returned `final_mp4_path: null` while streaming video cleanly via `/api/v1/jobs/:id/video`), strip stack traces, and redact secrets (`errEnvelope` + `redactSensitiveObject`).
- **Idempotency**: Verified duplicate `Idempotency-Key` / `request_id` deduplication without duplicate jobs.

## 2. Live HTTP Verification Results (`m610_live_e2e_evidence.json`)
- Missing Auth → `401` (**PASS**)
- Invalid Auth → `401` (**PASS**)
- Unexpected Content-Type (`text/plain`) → `415` (**PASS**)
- Prompt-Injected Payload → `400 VALIDATION_ERROR` (**PASS**)
- Duration Abuse (`999s`) → `400 VALIDATION_ERROR` (**PASS**)
- Viewer Mutation → `403 PERMISSION_DENIED` (**PASS**)
- Post-Logout Token Reuse → `401` (**PASS**)
