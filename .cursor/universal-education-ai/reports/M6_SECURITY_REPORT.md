# M6 Security & Isolation Audit Report (Phase M)

**Source:** `C:/Project/video/server/src/m6/securityGuard.ts`, `C:/Project/video/server/src/api/routes.ts`  
**Tests:** `src/m6/m6.test.ts` ("redacts secrets...", "enforces JWT auth, viewer RBAC, and path-traversal HTTP 400 across /api/m6/*")

## 1. Enforced Security Controls

| Control | Implementation | Verification Result |
|---|---|---|
| Authentication | Existing HS256 JWT `requireAuth` middleware covers all `/api/m6/*` endpoints | PASS — missing Bearer token returns HTTP `401` |
| RBAC & Ownership | `authorizeM6JobAccess(user, ownerId)` enforces owner/admin access; `viewer` blocked from other users' jobs and blocked from mutating `/api/m6/recovery/sweep` | PASS — cross-owner viewer denied (`allowed: false`); viewer recovery sweep returns HTTP `403` |
| Safe ID & Path Traversal | `isValidSafeId` (`^[a-zA-Z0-9._-]{3,128}$` rejecting `..`, `/`, `\`) + `assertPathWithinRoot` on all job/artifact/video file paths | PASS — `/api/m6/jobs/..%2F..%2Fsecret` returns HTTP `400`; `assertPathWithinRoot` blocks `../../etc/passwd` |
| Secret Redaction | `redactSecrets()` masks `sk-*`, `Bearer <token>`, `api_key=...`, `password=...`, `secret=...` before writing `os_telemetry.jsonl` | PASS — unit test verified zero raw key leakage in persisted logs |
| Input Validation | `validateTopicInput()` enforces non-empty string, max 240 chars, strips control bytes (`\x00-\x1f`) | PASS — unit test verified empty & oversized inputs rejected with HTTP `400` |
| Command & Process Isolation | No user-controlled shell string interpolation; per-job isolated `workDir`, `isolatedTempDir`, and `m45_m43.sqlite`; bounded concurrency prevents fork-bomb / RAM exhaustion | PASS — verified across 3 concurrent live jobs |

## 2. Residual Security Notes

- In local single-user dev mode (`AUTH_REQUIRED=false`), backend defaults to local owner context; production deployments must run with `AUTH_REQUIRED=true` and a strong `JWT_SECRET` (already enforced by `requireAuth`).
- No existing security controls were weakened or bypassed.
