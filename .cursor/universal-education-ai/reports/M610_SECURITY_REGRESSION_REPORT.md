# M6.10 — Security Regression Test Suite & Findings Report (Phase L)

**Suite:** `server/src/m610/m610.test.ts` + `server/src/security/security.test.ts` + `server/src/security/authz.test.ts` + `server/src/m69/m69.test.ts` + full M4.2–M6.10 matrix.

## 1. Automated Test Results Summary
- **M6.10 Security Regression & Recovery (`m610.test.ts`)**: **9/9 PASS**
- **Security Core (`security.test.ts` + `authz.test.ts`)**: **37/37 PASS**
- **M6.1–M6.9 Backend Suite**: **69/69 PASS** (total M6+Security = **115/115 PASS**)
- **M4.2–M5 Production Engine Suite**: **69/69 PASS**
- **Total Backend Automated Tests**: **184/184 PASS (0 FAIL)**
- **Dashboard Test Suite**: **158/158 PASS (0 FAIL)**
- **TypeScript (`npx tsc --noEmit`)**: **EXIT 0**

## 2. Classified Security Findings & Remediation Status
| Finding ID | Severity | Title | Evidence / Repro | Fix Applied | Regression Test | Status |
|---|---|---|---|---|---|---|
| **SEC-001** | **HIGH** | Cross-user observability leakage (`/api/v1/observability/*` & `/overview`) | Non-admin User A could read User B's job logs/traces/incidents | `buildJobOwnershipScope()` + `authorizeObservabilityJobFilter()` + `filterRecordsForUserScope()` in `router.ts`; admin-only incident transitions | `m610.test.ts` Phase C + live 5-domain 403 checks | **RESOLVED** |
| **SEC-002** | **HIGH** | JWT missing `exp` accepted & no session logout revocation | `verifyJwt()` skipped `exp` when absent; no logout revocation | Mandatory finite `exp` in `jwt.ts`; SHA256 revocation set + `POST /api/v1/auth/logout` | `m610.test.ts` Phase C + live logout 401 check | **RESOLVED** |
| **SEC-003** | **MEDIUM** | Missing `fs.realpathSync()` symlink escape guard on downloads | Lexical root check without symlink dereference | `assertSafeContainedRealpath()` wired in `m64/registry.ts` & `index.ts` `sendFile()` | `m610.test.ts` Phase E real junction escape test | **RESOLVED** |
| **SEC-004** | **MEDIUM** | Subprocess env secret exposure & binary allowlist | Child processes inherited full `process.env` | `buildSanitizedSubprocessEnv()` + `validateSubprocessBinary()` + repo-wide zero `shell:true` gate | `m610.test.ts` Phase F | **RESOLVED (helper + audit; legacy spawns LOW residual)** |
| **SEC-005** | **MEDIUM** | Missing centralized AI prompt-injection, SSRF/DOI & privileged-op guard | No dedicated untrusted-research sanitizer or SSRF URL check | `sanitizeUntrustedResearchContent()`, `validateResearchSourceUrl()`, `validateDoiReference()`, `assertDeterministicPrivilegedAuth()` wired into `POST /api/v1/jobs` | `m610.test.ts` Phase G + live HTTP 400 check | **RESOLVED** |
| **SEC-006** | **MEDIUM** | Uncentralized abuse caps, CRLF header hygiene & Content-Type enforcement | Large durations/batches, raw `X-Request-Id`, non-JSON POSTs | `M610AbuseLimits`, `sanitizeHeaderValue()`, `sanitizeLogField()`, HTTP 415 Content-Type check in `index.ts` | `m610.test.ts` Phases D & H + live HTTP 415/400 checks | **RESOLVED** |

- **Unresolved CRITICAL vulnerabilities**: **0**
- **Unresolved HIGH vulnerabilities**: **0**
