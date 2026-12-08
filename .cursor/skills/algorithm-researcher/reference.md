# Algorithm Researcher — reference

## Claim / evidence labels

Align with `video/server/src/research/types.ts` when bridging into MathBits:

| Status | Meaning |
|--------|---------|
| `VERIFIED` | Corroborated by authoritative source(s) in-hand |
| `STRONGLY_SUPPORTED` | Clear support; limited independent corroboration |
| `PARTIALLY_SUPPORTED` | Source supports only part of the claim |
| `CONTESTED` | Credible disagreement exists |
| `UNVERIFIED` | Plausible but not evidenced in this run |
| `OUTDATED` | Superseded by later consensus |
| `CONTRADICTED` | Direct conflict with stronger evidence |
| `INSUFFICIENT_EVIDENCE` | Cannot support or refute |
| `educational_simplification` | Intentionally simplified for teaching (label on-screen/docs) |

Never upgrade status without new evidence.

## Algorithm profile (minimal)

```json
{
  "id": "astar-pathfinding",
  "name": "A*",
  "aliases": ["A-star", "A star"],
  "domains": ["computer-science", "graphs", "ai-search"],
  "problemClass": "shortest-path-heuristic-search",
  "inputs": ["graph or grid", "start", "goal", "heuristic h"],
  "outputs": ["path", "pathCost"],
  "related": ["dijkstra", "bfs", "greedy-best-first"]
}
```

## Animation-ready step schema

Compatible with mapping into `AlgorithmStepEvent` / `VizFrame`:

```json
{
  "demo": {
    "layout": "graph",
    "instance": { "width": 5, "height": 4, "start": [0, 0], "goal": [4, 3], "walls": [[1, 1], [2, 1]] },
    "heuristic": "manhattan",
    "hud": ["g", "h", "f", "openCount", "closedCount"]
  },
  "steps": [
    {
      "index": 0,
      "label": "init",
      "title": "A* — initialize",
      "caption": "open = {start}; g(start)=0",
      "highlight": [],
      "markers": {},
      "state": { "open": ["0,0"], "closed": [], "g": { "0,0": 0 }, "parent": {} },
      "hud": { "f": null, "focus": "0,0" },
      "codeLine": 1
    }
  ],
  "terminalAssertions": ["path optimal if h admissible", "every expanded node has final g"],
  "vizProposal": {
    "shortBeatsSec": [0, 4, 10, 16, 22],
    "comparison": { "other": "dijkstra", "sharedInstance": true, "metric": "expansions" },
    "boardNotes": "Show G/H/F on focus node; dim closed; pulse open frontier"
  }
}
```

Rules:

- `steps` must be reproducible from `demo.instance` (no hand-wavy skips).
- HUD keys used in captions must exist in `state` / `hud`.
- For comparisons, run both algorithms on the **same** `instance` and record metrics.

## Complexity write-up template

```markdown
### Complexity
- **Time:** …
- **Space:** …
- **Model / parameters:** (e.g. nodes \(n\), edges \(m\), branching factor, heuristic error)
- **Best / average / worst:** …
- **Assumptions:** (admissible / consistent heuristic, non-negative weights, …)
- **Evidence:** [source ids]
```

## Reference entry template

```markdown
- Title — Authors (Year). Venue or site. URL or DOI. Access: open | metadata_only | local_corpus. Notes: …
```

Prefer primary papers, textbooks, and standards over blogs. Educational sites allowed when labeled `educational_resource`.

## MathBits research API (optional automation)

```text
POST /api/research/plan   { query }
POST /api/research/run    { planId or query, preferLocalOnly? }
GET  /api/research/jobs/:id
POST /api/research/manual-source
```

Offline / `RESEARCH_LIVE=0` uses `local_corpus` only. Live adapters return metadata + abstracts, not PDFs.

## Handoff checklist → algorithm-video-creator

- [ ] Profile + pseudocode stable
- [ ] Concrete demo instance + steps validated manually or by test harness
- [ ] Layout + HUD chosen
- [ ] Gaps called out if engine kind missing (`detectAlgorithmVizKind` / sims)
- [ ] References attached to non-obvious claims
