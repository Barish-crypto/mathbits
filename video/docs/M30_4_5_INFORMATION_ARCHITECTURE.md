# M30.4.5 Information Architecture

## Product primary nav (learner / explorer)

Only routes with **real backends**:

| Order | Label | Href | Backend |
|-------|-------|------|---------|
| 1 | Home | `/` | Taxonomy + objects + teacher status (live) |
| 2 | Explore | `/explore` | knowledge search + taxonomy filter + graph resolve |
| 3 | Knowledge Studio | `/knowledge` | M30.1 workflow |
| 4 | Graph | `/graph` | M30.3 |
| 5 | AI Teacher | `/teacher` | M30.4 |
| 6 | Research | `/research` | M30.2 |
| 7 | Video Studio | `/create` | existing free-produce |
| 8 | Settings | `/settings` | existing |

## Secondary — Studio Ops (collapsible / “More”)

Preserve all existing Produce / Intelligence / Ops hrefs (dashboard relocated to `/dashboard`). Do **not** delete pages.

## Explicitly not in primary nav (unavailable)

- Simulations product hub
- Learning Paths hub
- Experiments hub
- My Learning hub (until dedicated learner list API is productized; Teacher sessions remain on `/teacher`)
- Domain vanity routes (`/algorithms`, `/science`, …) → use Explore filters instead of empty pages

## Old vs new

| Old | New |
|-----|-----|
| `/` = video ops stats | `/` = Knowledge Universe home |
| Ops dashboard buried as “Dashboard” under Produce at `/` | `/dashboard` |
| Flat Knowledge+Produce+Intel+Ops always visible | Primary Discover + Studio Ops drawer/section |
| `/knowledge` as de-facto home | Home + Explore + Studio split |

## Mobile

- Compact top bar: brand + Search + menu
- Primary links in sheet/drawer
- Studio Ops nested

## Auth

No new auth system. Continue Learning / resume only when teacher session APIs return data for current context.
