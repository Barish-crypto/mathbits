# M6.7 — API & Dashboard Report

**Date:** 2026-12-09

## 1. Backend REST API (`C:/Project/video/server/src/api/routes.ts`)

| Endpoint | Method | Role Policy | Purpose |
|---|---|---|---|
| `/api/m6/templates/v2/overview` | `GET` | Read (`viewer`+) | Returns 68-template catalog, 9-discipline capability matrix, 14 scene components, recent executions, recommendations; supports `?q=`, `?category=`, `?capability=` |
| `/api/m6/templates/v2/plan` | `POST` | Read/Preview (`viewer`+) | Runs 10-step adaptive selection + production plan preview with selection explanation, alternatives, adapted parameters, and missing capabilities |
| `/api/m6/templates/v2/:id` | `GET` | Read (`viewer`+) | Template detail, 6-layer validation diagnostics, version history, `MEASURED`/`ESTIMATED`/`UNKNOWN` performance summary, execution history, recommendations |
| `/api/m6/templates/v2/:id/version` | `POST` | Mutation (`viewer` → **403 Forbidden**) | Creates new immutable semver version (validated before activation) |
| `/api/m6/templates/v2/:id/recommendations` | `POST` | Mutation (`viewer` → **403 Forbidden**) | Generates bounded `PENDING_REVIEW` (`auto_applied: false`) recommendations |

All `:id` parameters are verified with `isValidSafeId()`.

## 2. Dashboard Next.js Proxies & UI (`C:/Project/video/dashboard/`)

- **API Proxies:**
  - `src/app/api/m6/templates/v2/overview/route.ts`
  - `src/app/api/m6/templates/v2/plan/route.ts`
  - `src/app/api/m6/templates/v2/[id]/route.ts`
- **UI Component:** `src/components/M67TemplateIntelligencePanel.tsx`, mounted on `/m6` (`src/app/m6/page.tsx`):
  - Domain Capability Matrix showing exact `IMPLEMENTED` / `PARTIAL` / `EXPERIMENTAL` / `UNSUPPORTED` counts per discipline
  - Live Adaptive Production Plan Preview & Selection Explanation form
  - Searchable Template Registry Catalog with color-coded honest capability badges (never presenting `UNSUPPORTED` templates as operational)
- **Verification:**
  - `npx tsc --noEmit`: `0` errors
  - `npm test`: **150/150 PASS** (including new M6.7 smoke test in `src/lib/dashboardSmoke.test.ts`)
  - `npm run build`: **193/193 routes compiled cleanly**
