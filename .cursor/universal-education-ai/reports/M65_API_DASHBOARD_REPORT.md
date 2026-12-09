# M6.5 API & Dashboard Integration Report

**Version:** M6.5  
**Date:** 2026-12-09  
**Sources:**
- Backend API: `video/server/src/api/routes.ts`
- Dashboard API Proxies: `video/dashboard/src/app/api/m6/traceability/{overview/route.ts,claims/[id]/route.ts,jobs/[jobId]/route.ts}`
- Dashboard UI Panel: `video/dashboard/src/components/M65KnowledgeTraceabilityPanel.tsx` (mounted in `video/dashboard/src/app/m6/page.tsx`)
- Dashboard Smoke Test: `video/dashboard/src/lib/dashboardSmoke.test.ts`

## 1. Backend REST API Endpoints

| Method | Path | Authorization | Description |
|---|---|---|---|
| `GET` | `/api/m6/traceability/overview` | Authenticated (`?q=` search supported across topic, concept, claim, source, evidence, scene, artifact, job, video version) | Returns real stored graph counts, entities, relations, sources, evidence, claims, trace mappings, and active contradictions (zero fabricated edges) |
| `POST` | `/api/m6/traceability/claims` | Operator/Admin (`viewer` → `403 Forbidden`) | Registers a validated claim with provenance checks |
| `GET` | `/api/m6/traceability/claims/:id` | Authenticated + safe-ID (`400` on invalid ID) | Returns claim details, supporting evidence, linked sources, trace mappings, and immutable version history |
| `POST` | `/api/m6/traceability/claims/:id/version` | Operator/Admin (`viewer` → `403 Forbidden`) | Versions a claim immutably and returns M6.4-integrated impact analysis (`stale_artifact_ids`, `auto_modified_artifacts: false`) |
| `GET` | `/api/m6/traceability/jobs/:jobId` | Authenticated + `authorizeJobRead` ownership check | Returns full job traceability: script segments, scene traces, M4.2 visual validations, actual-MP4 temporal intervals, scientific gate verdict, contradictions, and historical video knowledge snapshots |

## 2. Dashboard UI Features (`M65KnowledgeTraceabilityPanel.tsx`)

- **Knowledge Graph Explorer:** Displays real entity/relation totals and filterable search across all 9 required search dimensions (`topic`, `concept`, `claim`, `source`, `evidence`, `scene`, `artifact`, `job`, `video version`).
- **Claim Detail, Source Provenance & Evidence Browser:** Inspects verification status, reliability tier, limitations, and immutable version history.
- **Claim → Script → Scene → Visual → MP4 Timeline Chain:** Displays stored trace mappings and per-job temporal intervals bound to actual MP4 durations.
- **Contradictions & Impact Analysis View:** Surfaces critical blockers and stale M6.4 artifacts with honest `NOT_VERIFIED` human review badges.

## 3. Verification

- Backend RBAC (`viewer` → `403`) verified via live `ApiRouter` in `video/server/src/m65/m65.test.ts`.
- Dashboard verified with `npx tsc --noEmit` (`0` errors), `npm test` (`148/148` pass, `0` fail), and `npm run build` (`exit 0`).
