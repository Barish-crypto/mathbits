# M30.3 Architecture

## Decision: SQLite adjacency (not a separate graph DB)

Reasons: existing `node:sqlite` stack, $0, local-first, recursive CTE / BFS in app code, low ops. Graph DB deferred until scale requires it.

```mermaid
flowchart TB
  Research[M30.2 ResearchJob] -->|evidence refs| Edge[kg_edges]
  KO[M30.1 Knowledge Objects] -->|seed nodes| Node[kg_nodes]
  Node --> Alias[kg_aliases]
  Edge --> Ev[kg_edge_evidence]
  API["/api/graph/*"] --> Query[QueryEngine]
  Query --> Node
  Query --> Edge
  UI["/graph Explorer"] --> API
  Teacher[Teacher bridge] --> Query
```

## Rules

- Relationship registry validates types; UI does not hardcode semantics.
- Mutations to `VERIFIED` require explicit privileged review API (default clients cannot).
- Proposed discovery stays `PROPOSED` / maps to `UNVERIFIED`.
- Traversal bounded by depth and node visit limits.
- Cross-domain links distinguish analogy vs formal dependence via relationship type + notes.
