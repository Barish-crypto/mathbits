# M30.4.5 Design System

## Direction

**Premium scientific technology** — deep space surfaces, editorial type, restrained accent, purposeful motion. Not SaaS admin, not course-marketplace cards, not chat-only AI.

## Theme

- **Primary:** dark (matches existing `color-scheme: dark` and product).
- **Optional light:** CSS variables prepared; toggle deferred if time-boxed (document as PARTIAL).
- Accent: **teal/cyan** scientific highlight — avoid purple-glow / indigo SaaS cliché.
- Surfaces: `--ku-bg`, `--ku-surface`, `--ku-surface-2`, `--ku-border`, `--ku-text`, `--ku-muted`, `--ku-accent`, `--ku-accent-dim`, `--ku-danger`, `--ku-ok`, `--ku-warn`.

## Typography

- Display / brand: **Source Serif 4** (Vietnamese-capable editorial).
- Body / UI: **Source Sans 3**.
- Code / technical: **IBM Plex Mono**.
- Loaded via `next/font/google` with `display: swap`.

## Tokens

Spacing scale 4–48 · radius sm/md/lg · shadow soft only · z-index nav/modal · breakpoints align Tailwind sm/md/lg/xl · motion 150–280ms ease; honor `prefers-reduced-motion`.

## Components (shared, non-duplicative)

`Button`, `Input`, `SearchField`, `Badge`, `Panel`, `EmptyState`, `ErrorBanner`, `LoadingBlock`, `StatusPill` (verification), `CitationList`, `PageHeader`, `NavShell`.

No parallel “Card” product language on hero; content panels use `Panel` for interactive containers only.

## Knowledge status language

Badges map verification / evidence honestly: VERIFIED, STRONGLY_SUPPORTED, PARTIALLY_SUPPORTED, UNVERIFIED, PROPOSED, CONTESTED — never invent statuses.
