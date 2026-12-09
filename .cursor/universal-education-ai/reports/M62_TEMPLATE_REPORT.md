# M6.2 Versioned Workflow Templates Report (Phase K)

**Source:** `C:/Project/video/server/src/m62/templates.ts`, `handlers.ts`

## All 8 Versioned Educational Video Templates (`1.0.0`)

| # | Template ID | Category | Domain | Capability Status |
|---|---|---|---|---|
| 1 | `wf-tpl-algorithm-v1` | Algorithm Educational Video | `algorithms` | `IMPLEMENTED` |
| 2 | `wf-tpl-mathematics-v1` | Mathematics Educational Video | `mathematics` | `IMPLEMENTED` |
| 3 | `wf-tpl-physics-v1` | Physics Educational Video | `physics` | `IMPLEMENTED` |
| 4 | `wf-tpl-chemistry-v1` | Chemistry Educational Video | `chemistry` | `IMPLEMENTED` |
| 5 | `wf-tpl-biology-v1` | Biology Educational Video | `biology` | `IMPLEMENTED` |
| 6 | `wf-tpl-astronomy-v1` | Astronomy Educational Video | `astronomy` | `IMPLEMENTED` |
| 7 | `wf-tpl-computer-science-v1` | Computer Science Educational Video | `computer_science` | `IMPLEMENTED` |
| 8 | `wf-tpl-general-research-v1` | General Research-to-Video | dynamic router | **`PARTIAL`** (honestly blocks unsupported domains) |

Every template passed `validateWorkflowDefinition()` with 0 errors, includes a safe parallel wave (`domain_analysis ∥ research_collection`), calls existing M4.2/M4.3/M4.4/M4.5/M5 modules directly (zero duplicated production logic), and enforces non-bypassable `scientific_gate` and `independent_qa` nodes.
