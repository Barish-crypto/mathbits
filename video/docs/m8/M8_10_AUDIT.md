# M8.10 — Full System Audit Before Integration

## 1. Audited Module Inventory & Honest Status

| Module | Location | Actual Implementation Status | Verified Tests | Notes / Inherited Gaps |
|---|---|---|---|---|
| **M7.9** Semantic & Scientific Quality | `server/src/m79/` | **COMPLETE** | 5/5 PASS | Real scientific/semantic evaluator & overconfidence defense. |
| **M7.10** Production Intelligence | `server/src/m710/` | **COMPLETE** | 6/6 PASS | Real host runtime probe, prompt-injection sanitizer, idempotent planning. |
| **M7.11** Unified Video Create + 17 Skills | `server/src/m711/` | **COMPLETE** | 4/4 PASS | Resolves canonical Skills from `.cursor/skills/<id>/SKILL.md` without fabricating Cursor host-agent receipts. |
| **M8.1** Interactive Visualization | `server/src/m81/` | **COMPLETE** | 8/8 PASS | 15 visualization types, canonical semantic context (`buildCanonicalSemanticContext`), Bitcoin/NN/GA semantic isolation. |
| **M8.2** Interactive Simulation | `server/src/m82/` | **COMPLETE** | 9/9 PASS | 15 simulation types including real NIST SHA-256 PoW, NN forward pass, deterministic seeded Genetic Algorithm (`sim_genetic_algorithm`), and A\* Pathfinding. |
| **M8.3** 2D/3D Experience Engine | `server/src/m83/` | **COMPLETE** | 10/10 PASS | Automatic 2D/3D mode planner with graceful 2D fallback & cross-domain isolation. |
| **M8.4** Algorithm & Math Lab | `server/src/m84/` | **COMPLETE** | 10/10 PASS | 36 algorithms, safe recursive-descent expression parser (0 `eval`), NIST SHA-256 & RSA crypto lab. |
| **M8.5** Interactive Science Lab | `server/src/m85/` | **COMPLETE** | 6/6 PASS | 4 domains, 47 subdomains, 17 models (`phys_projectile_motion`, `phys_newton_second_law`, `phys_ideal_gas`, `bio_dna_replication`, `bio_photosynthesis`, etc.). |
| **M8.6** Real-Time Experiment Controller | `server/src/m86/` | **COMPLETE** | 15/15 PASS | Dynamic schema discovery, revision-based stale rejection, live/apply-to-run, undo/redo, presets, provenance comparison. |
| **M8.7** Multi-Modal Experience Composer | `server/src/m87/` | **PARTIAL → FIXABLE GAP** | 8/8 PASS | Bitcoin, NN, A\*, DNA, and Projectile have dedicated blueprints, **but `"Genetic Algorithm"` lacked a dedicated blueprint in `templatesAndPlanner.ts`**, causing it to fall through to generic science/gradient descent instead of M8.2 `sim_genetic_algorithm`. |
| **M8.8** Experience Quality Engine | `server/src/m88/` | **COMPLETE** | 6/6 PASS | 15 modular fault-isolated validators, evidence-separated scoring, non-overridable critical gates, bounded safe repair, append-only reports. |
| **M8.9** Universal Experience Exporter | `server/src/m89/` | **COMPLETE** | 5/5 PASS (24/24 real demos) | 8 validated formats across 7 categories (Interactive Web, Offline, FFmpeg MP4, OOXML PPTX, HTML, PDF 1.4, Structured, Source/Asset), multi-tenant security, Zip-Slip & secret scrubbing. |
| **M13–M15** Video/Audio/Subtitle Infra | `server/src/rendering/`, `pipeline/`, `domains/` | **COMPLETE** | 34/34 PASS | Local FFmpeg 9.1 / FFprobe 9.1, M4.2 domain boards, subtitle timing & sync. |
| **17 Canonical Skills** | `video/.cursor/skills/*/SKILL.md` | **COMPLETE (17/17 on disk)** | Verified via Glob | All 17 canonical `SKILL.md` files present on disk; local Node execution must honestly report `LOCAL_NODE_SPEC_ONLY` rather than fabricating host-agent receipts. |

## 2. Integration Gaps Blocking a True One-Click Experience

1. **Inherited M8.7 Planner Gap (`Genetic Algorithm`)**: `server/src/m87/templatesAndPlanner.ts` must route Genetic Algorithm topics natively to `sim_genetic_algorithm` (`populationSize`, `mutationRate`, `crossoverRate`, `seed`) instead of falling back to generic `alg_gradient_descent`.
2. **Missing Central M8.10 Orchestration Layer**: M8.1–M8.9 currently exist as separate dashboard panels and API sub-namespaces (`/visualizations`, `/simulations`, `/experiences`, `/lab`, `/science`, `/controller`, `/composer`, `/quality`, `/exports`). Users had to click separate panels instead of entering a topic once and clicking **Create**.
3. **Missing Traceable 17-Skill Semantic Router**: Need an explicit, non-fixed semantic Skill & Engine router that explains *why* each of the 17 canonical Skills and M8 engines was selected for a given topic and respects dependency ordering + parallel independent execution.
4. **Missing Unified Versioning & Reproducibility Store**: Need immutable experience versioning (`Save`, `Duplicate`, `Reopen`, `Compare`, `Restore`, `Reproduce`) with multi-tenant owner isolation.
5. **Missing Single Unified One-Click Create + Workspace UI**: Need one unified Create form (topic + optional audience/type/language/format + collapsible Advanced options) transitioning cleanly into stage-based progress, preview/editor, M8.8 quality gate report, M8.9 format export panel, and version history.

## 3. Minimal Fix & Integration Plan

1. **Surgical fix in `server/src/m87/templatesAndPlanner.ts`**: Add native `Genetic Algorithm` blueprint binding to M8.2 `sim_genetic_algorithm` (`populationSize`, `mutationRate`, `crossoverRate`, `seed`) so all 6 required demo topics execute real, domain-exact models.
2. **Create `server/src/m810/`** (`types.ts`, `skillRouter.ts`, `orchestrator.ts`, `index.ts`, `m810.test.ts`):
   - Semantic Truth layer (`M7.9`/`M7.10` + Vietnamese/English normalization including `"Thuật toán Bitcoin"` anti-neural guard).
   - Traceable 17-Skill & M8 Engine Router with explicit dependency graph & rationale.
   - Unified Orchestration Engine with 11 typed observable stages, parallel execution of independent stages, deterministic dependency-aware caching, safe stage retries, cancellation, resumable stage checkpointing, optional audio tolerance vs. core failure blocking, unified scene editing with dependency-aware revalidation, and immutable tenant-isolated versioning.
3. **Expose `/api/v1/universal-creator/*` in M6.9** (`router.ts` & `openapi.ts`) with full RBAC & cross-tenant 403 isolation.
4. **Build `<M810OneClickExperienceCreator />`** and mount it prominently in `dashboard/src/app/visual/page.tsx` and link/integrate smoothly on `dashboard/src/app/create/page.tsx` without disturbing existing video creation.
5. **Verify End-to-End**: Run automated tests (`M8.10` + full regression across `M4.2`, `M6.9`, `M7.9–M7.11`, `M8.1–M8.9`, `subtitleTiming`), run all **6 real demonstrations** + **Vietnamese `"Thuật toán Bitcoin"` regression** + **3 controlled defect tests** (`scripts/m810-run-demos.mts`), verify Dashboard `tsc --noEmit`, complete all 8 docs, and commit locally.
