# M30.3 Implementation Plan

1. Contracts: node/edge types + relationship registry  
2. SQLite migration: `kg_nodes`, `kg_aliases`, `kg_edges`, `kg_edge_evidence`  
3. Store + query (neighbors, BFS traverse, shortest path, subgraph)  
4. Resolve + duplicate detection + consistency validation  
5. Seed Gradient Descent educational subgraph (honest verification statuses)  
6. Research → graph evidence bridge  
7. API + `/graph` explorer  
8. Teacher-readable explanation contract  
9. Tests + final report  

File ownership (single-agent execution in this environment): all under `server/src/knowledgeGraph/` + routes/UI/docs.
