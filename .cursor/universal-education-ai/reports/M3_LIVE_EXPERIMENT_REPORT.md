# M3 Live Knowledge Experiment Report — Merge Sort

Date: 2026-12-09  
Store: `data/knowledge/m3-merge-sort-experiment/knowledge-store.json`  
Script: `scripts/m3-merge-sort-knowledge.mts`

## Method honesty

This experiment **registers knowledge** from:

1. Existing **M2.2 host-mediated** Agent artifacts (`sess-db1d0e62`) — previously live-verified Cursor Tasks.  
2. **Independent local computational reproduction** of the disputed merge comparison count.  
3. A **consulted** Wikipedia URL fetch metadata timestamp (tertiary).  

It does **not** claim a new triple Cursor Task launch in M3. Prior live Agents:

- [Agent A](2f5039c4-d6f9-4138-85d7-ab5914a9a0d3)  
- [Agent B](5ccfdfde-6409-4d0b-9d41-f058fdd21e1b)  
- [Agent C](07dedfb7-7612-4135-89df-18a6417399c9)  

## Counts

| Item | Count |
|------|------:|
| Ontology domains seeded | 20 |
| Knowledge nodes | 3 |
| Knowledge edges | 3 |
| Sources registered | 4 |
| Sources consulted=true | 3 |
| Sources consulted=false (CLRS not re-opened) | 1 |
| Claims proposed | 2 |
| Evidence records | 5 |
| Claim SUPPORTED | 1 (complexity Θ(n log n)) |
| Claim CONTESTED | 1 (HUD comparisons=6) |
| Conflicts preserved | yes |
| Independent merge comparisons | **4** (Agent A claimed 6) |

## Independent validation (required)

```
left=[2,4,5], right=[0,1,3], stable ≤
result=[0,1,2,3,4,5]
comparisons=4
```

M2.2 finding preserved and **re-validated** — not merely copied.

## Claims

1. **Complexity / recurrence** → `SUPPORTED` with supporting evidence (Wikipedia consulted + Agent C artifact). Limitations recorded (tertiary source).  
2. **HUD comparisons_final_merge=6** → `CONTESTED` (supporting: Agent A artifact; refuting: independent run=4 + Agent C). Disagreement visible in graph/reasoning.

## Graph

- `Merge Sort` —SPECIALIZES→ `Divide and Conquer`  
- Viz model —IMPLEMENTS→ / —EXPLAINS→ Merge Sort  

## What was not claimed

- Peer-reviewed DOI fetch of CLRS pages (marked `consulted=false`).  
- Automatic web crawl infrastructure.  
- That M2.2 task completion alone proves scientific truth.
