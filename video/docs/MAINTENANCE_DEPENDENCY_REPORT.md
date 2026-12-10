# Maintenance Dependency & Compatibility Report

- **Date:** 2026-12-10
- **Mode:** `STRICT MAINTENANCE MODE` (Minimal safe patches only; no unapproved major version upgrades)

---

## 1. Runtime & System Tool Compatibility (`VERIFIED`)

| Tool | Version | Compatibility | Status |
|---|---|---|---|
| Node.js | `v24.22.1` | Full support for `node:sqlite`, `node:test`, ESM, and `tsx` | `VERIFIED` |
| npm | `12.2.1` | Lockfiles valid across all 3 packages | `VERIFIED` |
| FFmpeg / FFprobe | `9.1-full_build-www.gyan.dev` | Compatible with all M4/M6/M8/M13/M14 filtergraphs and MP4 H.264/AAC encoding | `VERIFIED` |

---

## 2. Package Audit Matrix

| Package | Path | `npm audit` Before | Action Taken | `npm audit` After | Status |
|---|---|---|---|---|---|
| `ai-reel-factory` (backend) | `video/server` | `0 vulnerabilities` | No changes required (`0` runtime deps; clean devDeps) | `0 vulnerabilities` | `VERIFIED` |
| `@universal-education-ai/m1` | `.cursor/universal-education-ai` | `0 vulnerabilities` | No changes required (`0` runtime deps) | `0 vulnerabilities` | `VERIFIED` |
| `ai-reel-factory-dashboard` | `video/dashboard` | `2` package vulns (`1 Critical`, `1 High`; `42` advisories across `next@14.2.0` & `postcss`) | Applied minimal same-minor patch `next@14.2.0 → 14.2.35` (`isSemVerMajor: false`, React 18 compatible) + disabled `/_next/image` in `next.config.mjs` | `2` package vulns (`30` advisories remaining; **12 CVEs eliminated**) | `FIXED` (partial) / `WARNING` (major upgrade deferred) |

---

## 3. Patch Justification — `next@14.2.0 → 14.2.35` (`FIXED`)

1. **Why necessary:** Eliminated 12 known CVEs in `next@14.2.0`, including Critical Middleware Authorization Bypass (`1113689`), Authorization Bypass (`1107420`), Cache Poisoning (`1099638`), SSRF (`1107512`), and Server Components DoS (`1111391`, `1112182`).
2. **Compatibility check:** Same minor line (`14.2.x`), `peerDependencies: react ^18.2.0` (matches installed `react@18.3.1`), zero breaking API changes.
3. **Verification:**
   - `npx tsc --noEmit` → exit `0`
   - `npm test` → `185/185 PASS` (29 suites)
   - `npm run build` → `Next.js 14.2.35` full production build verified across all 143 routes.

---

## 4. Deferred Major Upgrades (`WARNING`)

- **Remaining `next@14.2.35` / `postcss` advisories (30 advisories):** Upstream fixes exist only in Next.js `15.5.29+` / `16.x` (requiring a **major framework upgrade** + React 19 migration + App Router async params/headers refactoring across 143 routes).
- **Maintenance decision:** Deferred under Absolute Feature Freeze ("Never perform major version upgrades without clear justification").
- **Active mitigations in place:**
  1. `dashboard/next.config.mjs` sets `images: { unoptimized: true, dangerouslyAllowSVG: false }` and `poweredByHeader: false`, closing the Image Optimization API AVIF/SVG RCE and disk-cache DoS vectors.
  2. Dashboard operates on localhost / private LAN (`127.0.0.1:3002`) behind local BFF proxies — **do not expose `:3002` directly to the public internet** until a planned Next.js 15/16 upgrade window is approved.
- **Note on `npm install` cleanup warning:** During `next@14.2.35` installation, npm logged a non-fatal `EPERM` unlink warning on a stale temp folder (`@next/.swc-win32-x64-msvc-*`) because pre-existing `next dev` PID `21404` held the old `.node` binary open. Restarting the dashboard process releases the handle cleanly.
