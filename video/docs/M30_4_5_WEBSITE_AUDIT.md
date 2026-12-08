# M30.4.5 Website Audit

Date: 2026-12-08 · Tip before work: `e51b687` (M30.4 docs hash) · Spend $0 · **M30.5 not in scope**

## Stack baseline

| Item | Reality |
|------|---------|
| Framework | Next.js **14.2.0** (App Router), React 18.3, TypeScript 5.4 |
| Styling | Tailwind 3.4 — minimal tokens (`primary`/`secondary` blue/purple); `globals.css` ≈ gray-900 body |
| Component library | **None** (no shadcn/MUI) — pages are bespoke |
| API | Next route handlers → `proxyToBackend` (`src/lib/backend.ts`) + JWT when configured |
| Auth UI | Settings / demo mint via existing proxies; no dedicated learner auth shell |
| Fonts | system-ui only — weak brand / editorial voice |
| Tests | `dashboard` `tsx --test src/lib/*.test.ts` (nav, smoke, parseFetchJson, …) |
| Pages | **30** `page.tsx` routes under `src/app` |

## Verified backend (M30.1–M30.4) usable by FE

| Capability | API | UI today |
|------------|-----|----------|
| Taxonomy (12 domains) | `GET /api/knowledge/taxonomy` | `/knowledge` loads domains |
| Knowledge objects + search `?q=` | `GET /api/knowledge/objects` | list on `/knowledge`; **no detail route** |
| Object detail | `GET /api/knowledge/objects/:id` | **no FE page/proxy** |
| Educational workflow | `POST /api/knowledge/workflow` | `/knowledge` |
| Research jobs | `/api/research/*` | `/research` |
| Knowledge graph | `/api/graph/*` | `/graph` (list/detail; no canvas) |
| AI Teacher | `/api/teacher/*` | `/teacher` |
| Video free-produce | `/api/pipeline/free-produce` etc. | `/create` + ops pages |

## Page classification

| Route | Class | Notes |
|-------|-------|-------|
| `/` | **REDESIGN** | Ops stats dashboard — wrong product home |
| `/knowledge` | **REFACTOR** | Real APIs; keep as Knowledge Studio / workflow |
| `/knowledge/[id]` | **NOT IMPLEMENTED** | Need detail template on real objects |
| `/explore` | **NOT IMPLEMENTED** | Need search/explore on taxonomy + objects + graph resolve |
| `/research` | **KEEP** + light redesign | Real |
| `/graph` | **REDESIGN** (UX polish) | Real list explorer; no fake graph data |
| `/teacher` | **REDESIGN** (UX polish) | Real sessions; not generic chatbot chrome |
| `/create` | **KEEP** / reposition label | Educational Video Studio; do not break free-produce |
| `/content` | **KEEP** | Strategy/content tooling |
| `/learning` | **KEEP** (ops Adaptive Learning) | **Not** learner My Learning — avoid IA confusion |
| Produce/Intelligence/Ops (`/jobs`, `/qa`, …) | **KEEP** | Secondary “Studio Ops” nav; not primary learner IA |
| Simulations / Learning Paths / Experiments / My Learning product pages | **NOT IMPLEMENTED** | **Hide** from primary nav (no empty shells) |
| `/dashboard` | **MERGE** target | Relocate current `/` ops home here |

## Design / UX findings

- Nav is a **horizontal mega-strip** of 30+ links — admin-dashboard feel, poor mobile.
- Brand is nav text only; home is video ops cards — fails Knowledge Universe identity.
- No shared Button/Input/Empty/Error primitives → inconsistent states.
- No design tokens for spacing/motion/surfaces beyond Tailwind defaults.
- Accessibility: sticky nav ok; focus styles default; graph has text fallback (good).
- Performance: no heavy video hero today (good); many client pages fetch on mount.

## Parallel agents

Environment runs **1 sequential integration owner** (not 12 parallel agents). Contracts locked in companion docs before code.

## Constraints confirmed

No fake pages/buttons/data · no M30.5 engines · no push/deploy · preserve video + M30.1–4 APIs.
