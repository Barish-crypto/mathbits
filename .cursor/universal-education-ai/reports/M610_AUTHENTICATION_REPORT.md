# M6.10 — Authentication & Session Security Report (Phase C)

**Audit & Verification Date:** 2026-12-10  
**Scope:** `server/src/security/jwt.ts`, `server/src/security/authMiddleware.ts`, `server/src/security/secrets.ts`, `server/src/m610/securityGuards.ts`, `server/src/m69/router.ts`.

## 1. Hardened Authentication Controls
- **JWT Algorithm**: HS256-only (`header.alg !== "HS256"` rejected; `alg: none` rejected).
- **Timing-Safe Verification**: `crypto.timingSafeEqual` on HMAC-SHA256 digest.
- **Secret Hygiene**: `isUsableJwtSecret()` rejects placeholders and secrets `< 16` chars; `requireAuth` fails closed with HTTP `503` if misconfigured.
- **Mandatory Finite Expiration (SEC-002 Fix)**: `verifyJwt()` in `server/src/security/jwt.ts` now REQUIRES `typeof payload.exp === "number" && Number.isFinite(payload.exp)` and rejects tokens missing `exp` (`"JWT missing exp"`), non-finite `exp` (`1e309`), or expired tokens (`"JWT expired"`).
- **Immediate Session Revocation / Logout (SEC-002 Fix)**: Added SHA256-digest revocation registry (`revokeJwtToken` / `isJwtTokenRevoked`) checked in `requireAuth()` + `POST /api/v1/auth/logout` and `GET /api/v1/auth/me`. Raw JWTs are never stored in memory.
- **Demo Token Mint Guard**: Disabled by default when `NODE_ENV=production` (`DEMO_AUTH_ENABLED=false`); admin role mint blocked by default (`DEMO_AUTH_ALLOW_ADMIN=false`).

## 2. Automated & Live Verification Evidence
- **Automated (`m610.test.ts` + `security.test.ts`)**: 100% PASS — missing token `401`, short/invalid token `401`, tampered signature `401`, missing `exp` rejected, expired `exp` rejected, `alg: none` rejected, revoked token rejected with `401`.
- **Live HTTP (`m610_live_e2e_evidence.json`)**:
  - `GET /api/v1/jobs` without token → HTTP **401**
  - `GET /api/v1/jobs` with forged Bearer → HTTP **401**
  - `GET /api/v1/auth/me` before logout → HTTP **200** → `POST /api/v1/auth/logout` → HTTP **200** → `GET /api/v1/auth/me` after logout → HTTP **401** (live token revocation verified!).

## 3. Honest Limitation
- Token revocation is currently in-memory (resets on backend restart; short-lived JWT TTLs mitigate restart window). Local dev platform uses JWT Bearer tokens rather than password-based multi-factor login or external OIDC/SSO.
