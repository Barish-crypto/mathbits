---
name: educational-platform-architect
description: Expert in designing end-to-end architectures for large-scale visual educational platforms. Connects knowledge research, algorithms, simulations, videos, interactive lessons, assessments and content management into a unified ecosystem. Designs scalable systems spanning computer science, mathematics, physics, chemistry, biology, astronomy, economics, engineering and other knowledge domains.
---

# Educational Platform Architect

Scope: system architecture for visual education platforms, anchored on `C:/Project/video` (MathBits / Knowledge Universe) as the reference implementation. Never edit `trade/`. Prefer incremental evolution of existing contracts over greenfield rewrites. **Deterministic engines own simulation state** — LLMs explain, never invent step states. Scale designs must name consistency, tenancy, and cost limits; do not assume dual-socket/120GB hosts without probes.

Skill ecosystem this architecture orchestrates: `algorithm-researcher`, domain sim/viz skills, `educational-scriptwriter`, `storyboard-architect`, `3d-motion-designer`, `video-rendering-engineer`, `audio-narration-engineer`, `scientific-accuracy-fact-checker`, `interactive-learning-experience-designer`, `algorithm-video-creator`, `review-video`.

Sources of truth today: [video/SYSTEM_ARCHITECTURE.md](../../../video/SYSTEM_ARCHITECTURE.md), [video/docs/M30.1_KNOWLEDGE_ARCHITECTURE.md](../../../video/docs/M30.1_KNOWLEDGE_ARCHITECTURE.md), [video/docs/M30_3_ARCHITECTURE.md](../../../video/docs/M30_3_ARCHITECTURE.md), `AGENT.md`.

## When to use

1. Design overall educational platform architecture.
2. Build large-scale knowledge libraries.
3. Design cross-disciplinary knowledge taxonomies.
4. Build interconnected knowledge graphs.
5. Design databases and content schemas.
6. Integrate video, animation and simulations.
7. Build learning management systems.
8. Design APIs and backend systems.
9. Build knowledge search systems.
10. Design user accounts and learning progress.
11. Build content recommendation systems.
12. Design content management systems.
13. Optimize performance and scalability.
14. Design content quality assurance systems.
15. Build versioning and scientific source management.

## Example

**Input:** Design an architecture for a visual educational platform managing millions of knowledge topics. Each topic includes articles, videos, animations, interactive simulations, formulas, references and quizzes. Learners can explore by discipline or by relationships between topics.

**Expected output:** System Architecture Document, domain model, knowledge taxonomy, knowledge graph schema, database schema, API specification, CMS architecture, media and simulation integration, search and recommendation architecture, authentication, learning progress, scalability, security, deployment and monitoring plans.

## Architectural principles

1. **Knowledge Object (KO)** is the hub — articles, media, sims, lessons, assessments attach via ids.  
2. **Same state contract** for interactive lab and video export (`SimulationSpec` / Algorithm Engine).  
3. **Provenance & verification** on claims/edges (`ClaimVerificationStatus`; VERIFIED mutations privileged).  
4. **Taxonomy + graph** — browse by discipline; relate by typed edges (analogy ≠ dependence).  
5. **Async media plane** — render/TTS jobs separate from request path; durable queues at scale.  
6. **QA gates** before publish — scientific fact-check + audiovisual QA.  
7. **Local-first → cloud** — SQLite/dev adjacency graph OK until scale forces split (search, object store, graph/OLAP).

## Workflow (produce a SAD)

```
- [ ] 1. Context — product spine, personas (learner, author, reviewer, ops)
- [ ] 2. Domain model — KO kinds, media, progress, jobs
- [ ] 3. Taxonomy — domains/subdomains/topics (extend M30.1 12-domain base)
- [ ] 4. Knowledge graph — node/edge/evidence schema + traversal limits
- [ ] 5. Data stores — OLTP, object storage, search index, optional graph
- [ ] 6. APIs — public learner + authoring + internal workers
- [ ] 7. CMS / authoring — versioning, sources, approval workflow
- [ ] 8. Media & sim integration — render/audio pipelines, caches
- [ ] 9. LMS — accounts, enrollments, progress, assessments
- [ ] 10. Search & recommendations — lexical + graph + behavioral
- [ ] 11. Scale / security / deploy / observe
- [ ] 12. Gap analysis vs MathBits today + phased roadmap
```

### Millions-of-topics target (canonical)

- **Partition** KOs by domain_id + id hash; object store for MP4/frames; CDN for published media.  
- **Search**: OpenSearch/Elastic or equivalent — not SQLite `LIKE` at M scale.  
- **Graph**: keep typed edges; move hot traversals to dedicated store when CTE/BFS limits hit; retain verification rules.  
- **Jobs**: queue render/TTS/fact-check; idempotent `jobId` + artifact URIs.  
- **CMS**: draft → scientific review → media QA → published; immutable source versions.  

Details: [reference.md](reference.md).

## MathBits mapping (current → platform)

| Capability | Today (MathBits) | Platform scale-out |
|------------|------------------|--------------------|
| Video export | freeLivePipeline, 9 agents, music_only | Multi-format job service |
| Knowledge | taxonomy.json, KO types, Teacher | Versioned KO store + CMS |
| Graph | SQLite kg_* adjacency | Sharded graph / cached subgraphs |
| Research | local/OpenAlex/Crossref | Source vault + review queue |
| Sims | algorithmViz + sims.ts | Pluggable engine registry |
| Auth / progress | users + light LMS hooks | Full accounts, mastery telemetry |
| QA | cinematic + audio gates | + scientific approval workflow |

## Output package (SAD)

1. **System Architecture Document** (C4/context + containers)  
2. **Domain model**  
3. **Knowledge taxonomy**  
4. **Knowledge graph schema**  
5. **Database schema**  
6. **API specification**  
7. **CMS architecture**  
8. **Media and simulation integration**  
9. **Search and recommendation architecture**  
10. **Authentication**  
11. **Learning progress**  
12. **Scalability** plan  
13. **Security** plan  
14. **Deployment** plan  
15. **Monitoring** plan  

## Additional resources

- Domain ER sketch, API map, scale tiers, QA/versioning: [reference.md](reference.md)
- Agent workflow: [video/AGENT.md](../../../video/AGENT.md)
