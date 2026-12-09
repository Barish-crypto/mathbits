# M6.9 — API Security Hardening Report (Phase L)

## Enforced Security Controls
1. **Authentication (`AUTH_REQUIRED=true`)**:
   - All `/api/v1/*` routes require valid HS256 Bearer JWT verified by `requireAuth` in `server/src/index.ts` AND verified inside `handleM69V1Request` (`requireAuthenticatedUser`).
   - Live proof: unauthenticated `GET http://127.0.0.1:3000/api/v1/overview` returned HTTP `401` with canonical envelope `error.code = "AUTHENTICATION_REQUIRED"`.
2. **Role-Based Access Control (RBAC)**:
   - `viewer` role blocked with `403 PERMISSION_DENIED` on all mutating routes (`POST /api/v1/jobs`, `POST /api/v1/jobs/:id/(pause|resume|cancel|retry)`, `POST /api/v1/batches`, `POST /api/v1/batches/:id/cancel`, `POST /api/v1/artifacts/:id/verify`, `POST /api/v1/observability/incidents/:id/transition`).
3. **Ownership & Cross-Tenant Isolation**:
   - Jobs (`/api/v1/jobs/:id*`), batches (`/api/v1/batches/:id*`), workflow executions (`/api/v1/workflows/executions/:id`), artifacts (`/api/v1/artifacts/:id*`), knowledge job views (`/api/v1/knowledge/jobs/:id`), downloads, and real-time events strictly enforce `owner_id === user.id || user.role === "admin"`.
   - Cross-owner access returns `403 PERMISSION_DENIED` (verified in `server/src/m69/m69.test.ts`).
4. **Input Validation & Path Traversal Protection**:
   - All path IDs validated with `isValidSafeId()` before service lookup; encoded traversal (`..%2F..%2Fetc%2Fpasswd`) rejected with `400 VALIDATION_ERROR`.
   - Batch requests capped at 50 jobs; request body capped at `MAX_BODY_BYTES` (2 MB); query pagination capped at `limit <= 100`.
5. **Safe Error Responses & Secret Redaction**:
   - `errEnvelope()` strips multi-line stack traces and drops any detail keys matching `/stack|secret|token|password|key/i`.
   - M6.8 structured log redaction continues sanitizing API keys, tokens, and credentials.
6. **Transport Hardening**:
   - Strict CORS (`http://127.0.0.1:3002`), `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`, `CSP: default-src 'none'`, and global rate limiting returning `429 RATE_LIMITED` envelopes on `/api/v1/*`.
