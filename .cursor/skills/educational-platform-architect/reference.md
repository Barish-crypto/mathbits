# Educational Platform Architect — reference

## C4 container sketch

```text
[Learner Web/App] [Author CMS] [Ops Dashboard]
        │               │              │
        └─────────── API Gateway ──────┘
                      │
     ┌────────────────┼────────────────┐
     ▼                ▼                ▼
 Knowledge Service  Media/Job Service  LMS Service
 (KO, tax, teacher) (render, TTS, QA)  (progress, assess)
     │                │                │
     ▼                ▼                ▼
 KO DB + Graph     Object Store     Progress DB
 Search Index      Queue/Workers    Auth IdP
 Source Vault      CDN
```

## Domain model (core entities)

| Entity | Notes |
|--------|------|
| `KnowledgeObject` | kind: algorithm, concept, model, physical_law, … |
| `Topic` / taxonomy node | domain → subdomain → topic |
| `SourceProvenance` | citation, access, verification |
| `SimulationSpec` + engine binding | deterministic state |
| `VisualizationSpec` | bindsToStateKeys |
| `Lesson` / `TeachingPlan` / `AssessmentPlan` |
| `MediaAsset` | video, audio, thumb, interactive build |
| `ContentVersion` | immutable snapshot + changelog |
| `ScientificReview` | fact-check verdict |
| `RenderJob` / `ResearchJob` | async |
| `User` / `Enrollment` / `ProgressEvent` / `Mastery` |
| `KgNode` / `KgEdge` / `KgEdgeEvidence` | typed relations |

## Taxonomy

Start from M30.1 `taxonomy.json` (12 domains). At platform scale:

- Stable `domainId` / `topicId` slugs  
- Cross-links only via graph edges (not duplicate trees)  
- Locale labels (VI/EN) separate from ids  

## Knowledge graph schema (logical)

```text
kg_nodes(id, kind, label, ko_id?, attrs_json, created_at)
kg_aliases(node_id, alias, lang)
kg_edges(id, from_id, to_id, rel_type, status, notes)
kg_edge_evidence(edge_id, source_id, claim_id?, snippet_ref)
```

Rules: relationship registry; `VERIFIED` only via privileged review; traversal depth/node caps; analogy edges labeled.

## Database / storage tiers

| Tier | Dev (MathBits) | Scale |
|------|----------------|-------|
| OLTP | SQLite | PostgreSQL partitioned |
| Blobs | local `outputs/` / `data/` | S3-compatible + CDN |
| Search | API filters | OpenSearch / equivalent |
| Graph | SQLite CTE/BFS | Neo4j/Neptune/… when needed |
| Queue | in-process workflow | SQS/Redis/NATS |
| Cache | process memory | Redis for KO/subgraph |

Existing table groups (32): users/projects/jobs, scripts/storyboards, media, AI usage, publishing, analytics, QA, audit — extend with `knowledge_objects`, `content_versions`, `scientific_reviews`, `progress_events`.

## API map (illustrative)

| Area | Examples |
|------|----------|
| Knowledge | `GET/POST /api/knowledge/*`, workflow explain+simulate |
| Graph | `/api/graph/*` query, propose, review |
| Research | `/api/research/plan|run|jobs` |
| Teacher | session turns, assessments |
| Media jobs | free-produce, render status, artifacts |
| LMS | me, progress, mastery |
| CMS | draft KO, attach media, submit review |
| Search | `GET /api/search?q=&domain=` |
| Ops | health, quotas, QA dashboards |

Version APIs (`/v1`); idempotency keys on job create.

## CMS / versioning / sources

```text
draft → scientific_review → media_qa → published
              ↓ fail
         changes_required
```

- Every publish creates `ContentVersion` (KO snapshot + media digests + source set).  
- Sources immutable; new evidence adds rows, doesn’t rewrite history.  
- Rollback = pointer to prior version.  

## Media & simulation integration

```text
KO → SimulationSpec → Engine registry → frames/state
                   ↘ VisualizationSpec → Lab UI
KO → Storyboard → RenderJob → MP4/HLS
KO → VoicePlan → TTSJob → mux (optional; MathBits default music_only)
```

Workers: `video-rendering-engineer`, `audio-narration-engineer` patterns; artifact URIs on job record.

## Search & recommendations

- **Search:** title/aliases/body; filter domain, kind, level; boost VERIFIED.  
- **Graph explore:** neighbors by rel_type; “learn next” along PREREQUISITE_OF.  
- **Recs:** progress gaps + prerequisite closure + popularity of published media; no unsourced medical pushes.  

## LMS / auth / progress

- Auth: sessions/OAuth; roles `learner|author|reviewer|admin`.  
- Progress events from interactive LX telemetry + assessment results.  
- Mastery thresholds per `LearningObjective`; resume last lesson section.  

## QA system

| Gate | Owner skill / module |
|------|----------------------|
| Scientific | `scientific-accuracy-fact-checker` |
| Sim correctness | engine unit tests |
| AV / cinematic | `review-video`, cinematicQa, audioScore |
| Provenance | research verification statuses |

Publish blocked on S0/S1 scientific or hard AV fail (`qa_failed` may still keep artifacts for inspection).

## Scalability tiers

| Topics | Guidance |
|--------|----------|
| ≤10k | Modular monolith + SQLite/PG; local media |
| ≤1M | PG + object store + search + job queue |
| Multi-M | Shard KO, CDN, dedicated graph/search, multi-region read replicas |

Render: horizontal workers; cache shot hashes; preview `renderScale` before finals.

## Security

- Encrypt tokens; SSRF checks on citation fetch; sanitize untrusted text.  
- No secret logging; rate limits; least-privilege review APIs.  
- MCP/code-exec capabilities default deny.  

## Deployment & monitoring

- Deploy: containerized API + workers + FE; migrations versioned.  
- Health: `/health`, queue depth, render p95, search latency, error budgets.  
- Metrics: job success/qa_failed, review SLA, mastery rates, cost_records.  
- Tracing: `requestId` / `jobId` across services.  

## SAD outline checklist

- [ ] Context & goals  
- [ ] Principles & non-goals  
- [ ] C4 diagrams  
- [ ] Domain + taxonomy + KG  
- [ ] Data stores & schemas  
- [ ] API & events  
- [ ] CMS + versioning + sources  
- [ ] Media/sim/LMS/search/rec  
- [ ] AuthZ  
- [ ] Scale, security, deploy, monitor  
- [ ] Phased roadmap from MathBits baseline  
- [ ] Risks & open decisions  

## Phased roadmap (example)

1. **P0** Harden KO+engine+video shared contracts  
2. **P1** CMS draft/publish + scientific review queue  
3. **P2** Search index + progress telemetry  
4. **P3** Horizontal render workers + object storage  
5. **P4** Graph/search split at measured limits  
