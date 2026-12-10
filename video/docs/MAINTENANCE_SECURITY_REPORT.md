# Maintenance Security Report

- **Date:** 2026-12-10
- **Mode:** `STRICT MAINTENANCE MODE` (Defensive audit only; zero secrets printed; zero destructive tests against production data; zero auth weakening)

---

## 1. Security Audit Summary

| Domain | Scope Checked | Result | Status |
|---|---|---|---|
| Authentication & JWT (`HS256`) | `server/src/security/auth.ts`, `jwt.ts`, `security.test.ts` | `AUTH_REQUIRED=true` by default; rejects missing/short/tampered/non-finite-`exp` tokens; rejects placeholder secrets | `VERIFIED` |
| Authorization & RBAC | `requireRole()` hierarchy + M8.11 viewer `403` test (`m811.test.ts` test #8) | Enforced server-side | `VERIFIED` |
| Multi-Tenant Isolation | `m811.test.ts` cross-tenant `403` + `server/src/tenants/tenants.test.ts` | Cross-tenant read/write blocked | `VERIFIED` |
| Command Injection / Subprocess Execution | Static audit across `video/server/src/**` | `0` occurrences of `shell: true`, `0` `child_process.exec()` shell calls, `0` `eval()` / `new Function()`. All FFmpeg/FFprobe calls use `spawn`/`execFileSync` with argument arrays | `VERIFIED` |
| Path Traversal (BFF Proxy & Artifacts) | `dashboard/src/lib/proxyRouteFactory.ts` + `proxyRouteFactory.test.ts`; server artifact path containment | Rejects `..`, encoded slashes, and traversal segments | `VERIFIED` |
| CORS & HTTP Security Headers | `server/src/index.ts` | Explicit origin allowlist (zero `Access-Control-Allow-Origin: *`), `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Content-Security-Policy: default-src 'none'` | `VERIFIED` |
| Rate Limiting | `server/src/security/rateLimiter.ts` + `security.test.ts` | Enforces 429 threshold with fail-closed config defaults against `NaN` | `VERIFIED` |
| OAuth Secret Encryption | `server/src/security/tokenCrypto.ts` | AES-GCM round-trip verified (`security.test.ts`) | `VERIFIED` |
| XSS Defense-in-Depth (`M83UniversalExperienceStudio.tsx`) | `video/dashboard/src/components/M83UniversalExperienceStudio.tsx:391` | Replaced sole `dangerouslySetInnerHTML={{ __html: artifact.svg }}` with `buildSafeSvgDataUrl()` (`<script>`, `<foreignObject>`, `<iframe>`, `on*=`, `javascript:` stripped) rendered via `<img src={...} />`. Verified by `svgSafeDataUrl.test.ts` | `FIXED` |
| Log Secret Redaction (`logger.ts`) | `video/server/src/utils/logger.ts` | Added recursive `redactLogMeta()` + message token redaction (`Bearer`, `sk-*`, `gh*_`, JWTs, sensitive keys `authorization`/`apiKey`/`token`/`secret`/`password`/`cookie`/`privateKey`) + circular reference protection. Verified by `logger.test.ts` | `FIXED` |
| Next.js Image Optimizer & `X-Powered-By` Hardening | `video/dashboard/next.config.mjs` | Disabled `/_next/image` (`images.unoptimized: true`, `dangerouslyAllowSVG: false`) and `poweredByHeader: false` (mitigates Image Optimizer AVIF/SVG RCE & cache exhaustion advisories; `next/image` is unused in dashboard). Verified by `svgSafeDataUrl.test.ts` | `FIXED` |
| Next.js Same-Minor Security Patch | `video/dashboard/package.json` (`next 14.2.0 → 14.2.35`) | Patched 12 Next.js CVEs including Critical Middleware Auth Bypass (`1113689`), Auth Bypass (`1107420`), Cache Poisoning (`1099638`), SSRF (`1107512`), and RSC DoS (`1111391`, `1112182`) without a breaking major upgrade | `FIXED` |
| Remaining Next.js 14.x / PostCSS Advisories | `npm audit` in `video/dashboard` | `30` advisories remain in `next@14.2.35` / `postcss@8.x` that require a **major version upgrade** (`next@15.5.29+` / `16.x` + React 19). Deferred per Maintenance Mode policy ("Never perform major version upgrades without clear justification"). Mitigated locally via `images.unoptimized: true` and LAN/localhost-only binding (`127.0.0.1` / private network — never expose `:3002` to the public internet) | `WARNING` |
| SSRF & External Providers | `server/src/providers/` & free-only produce defaults | Local/free providers default (`externalPaidApiCalls: 0`, no unauthorized external publishing); M27 rejects secret-like project payloads (`creatorStudio.test.ts`) | `VERIFIED` |
| Archive Extraction / File Uploads | Static search across `server/src/` | No unsafe zip/tar extraction of untrusted uploads on public routes | `VERIFIED` |

---

## 2. Verification Commands Executed

- `node --import tsx --test src/security/security.test.ts src/utils/logger.test.ts src/m811/m811.test.ts` → **PASS (0 failures)**
- `npm test` in `video/dashboard` (includes `svgSafeDataUrl.test.ts`, `proxyAuthSmoke.test.ts`, `proxyRouteFactory.test.ts`) → **185/185 PASS**
- `npm audit` in `video/server` → **0 vulnerabilities**
- `npm audit` in `.cursor/universal-education-ai` → **0 vulnerabilities**
- `npm audit` in `video/dashboard` → **12 advisories eliminated** (`42 → 30`); remaining 30 require Next.js major upgrade (`WARNING` documented above)
