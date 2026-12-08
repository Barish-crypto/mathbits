# M30.4.5 Implementation Plan

## Sequence

1. Audit + IA + design contracts (this doc set) — **no product code until written**.
2. Tokens + fonts + primitives.
3. NavShell + navGroups rewrite + move ops home → `/dashboard`.
4. Homepage Knowledge Universe (`/`) from taxonomy/objects/teacher/graph status.
5. `/explore` + `/knowledge/[id]` + object detail proxy.
6. Teacher + Graph visual alignment to tokens (no API contract changes).
7. Tests (nav, smoke routes), build, browser check if server up.
8. `M30_4_5_FINAL_REPORT.md` + local commit · **no M30.5**.

## Ownership

Single integration owner (sequential). File zones:

- `dashboard/src/app/globals.css`, `tailwind.config.js`, `layout.tsx` — tokens/fonts
- `dashboard/src/components/ui/**`, `NavShell.tsx` — primitives/shell
- `dashboard/src/lib/navGroups.ts` (+ tests)
- `dashboard/src/app/page.tsx`, `dashboard/page.tsx`, `explore/`, `knowledge/[id]/`
- Polish only: `teacher/page.tsx`, `graph/page.tsx`, `create` label via nav
- Docs under `docs/M30_4_5_*`

## Non-goals

M30.5 execution engines · fake simulations · empty Learning Paths · paid services · push/deploy.
