# AI Reel Factory — Security

Updated: 2026-12-06 ~03:45 Asia/Saigon (UTC+7)

## Secrets

| Variable | Role | Rules |
|----------|------|-------|
| `JWT_SECRET` | HS256 sign/verify | ≥16 chars; reject `change_this*` / `your_*` / `changeme` |
| `ENCRYPTION_KEY` | AES-GCM OAuth at rest | Prefer **64-hex (32 bytes)**; placeholders rejected |
| Provider / OAuth keys | LLM, S3, social apps | Never commit; `.env` gitignored |

- Boot runs `auditSecrets()` — warnings only, **no secret values** in logs.
- If `ENCRYPTION_KEY` is unset but `JWT_SECRET` is usable, OAuth wrap derives from JWT (local fallback — set a dedicated key before exposure).
- Demo mint (`POST /api/auth/token`):
  - **Local/dev:** enabled by default (owner/viewer OK for dashboard bootstrap).
  - **Production:** `NODE_ENV=production` or `PRODUCTION=true` → **default off** (mint → **403**) unless `DEMO_AUTH_ENABLED=true` explicitly.
  - Explicit `DEMO_AUTH_ENABLED=false` always disables; `=true` always enables (audited when on in production).
- Demo mint **cannot** issue `role=admin` unless `DEMO_AUTH_ALLOW_ADMIN=true` (local break-glass; audited).
- Default mint email is `{userId}@local.demo` (avoids `users.email` UNIQUE collisions).
- `GET /api/settings/providers` never returns `api_key_encrypted` — only `has_api_key`.
- Local token file `server/data/.nightly_api_token` is gitignored.

## AuthN

- `AUTH_REQUIRED` defaults **true**.
- Public allowlist only: `GET /health`, `POST /api/auth/token`, OAuth callback.
- Bearer must be a valid HS256 JWT (stub equality removed).

## AuthZ / IDOR

See [MULTI_TENANT.md](./MULTI_TENANT.md). Non-admin callers are scoped to JWT `sub`; cross-tenant access returns **404**.

## CORS & headers

- Unset `CORS_ORIGIN` → `http://127.0.0.1:3002` (MO-DASHBOARD FE). Explicit `*` is allowed but audited as a warning — avoid on public networks.
- Always applied: `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`, `Permissions-Policy`, locked-down `Content-Security-Policy`.

## Rotation

1. Generate new `JWT_SECRET` (≥32 random bytes hex/base64).
2. Generate new `ENCRYPTION_KEY` (64 hex). **Re-encrypt or re-connect OAuth** after rotation — old ciphertext will not decrypt.
3. Restart backend; remint dashboard `BACKEND_API_TOKEN` via `POST /api/auth/token`.
4. Rotate provider/social app secrets in the vendor consoles, then update `.env` offline.
5. Keep previous secrets out of git history; never paste live values into chat/docs.

## Rate limit

In-memory / single-process (`RATE_LIMIT_ENABLED=true`). Not a substitute for edge WAF or Redis-backed limits in multi-instance deploy.

## Not claimed

No production credentials on this machine; live FreeLLM / S3 / social not verified. This doc describes **code posture**, not a production attestation.
