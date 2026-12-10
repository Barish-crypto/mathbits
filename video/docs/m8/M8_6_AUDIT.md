# M8.6 Mandatory Architecture Audit

**Date:** 2026-12-10  
**Project:** AI Reel Factory (`C:\Project\video`)  
**Milestone:** M8.6 — Real-Time Parameter & Experiment Controller  

---

## 1. Existing Architecture Inventory (M7.9–M8.5)

| Layer | Source Path | Existing Capabilities | Parameter Schema / State Ownership |
|-------|-------------|-----------------------|------------------------------------|
| **M7.9 / M7.10** | `video/server/src/m79/`, `src/m710/` | Semantic topic classification, scientific accuracy gating, capability probing | Owns canonical semantic context & blocking gates |
| **M8.1** | `video/server/src/m81/` | 15 interactive visualization types, `buildCanonicalSemanticContext`, `sceneBuilder.ts` | Owns canonical 2D/scene visualization representation |
| **M8.2** | `video/server/src/m82/` | 15 simulation definitions (`M82_SIMULATION_REGISTRY`), deterministic stepping `M82SimulationRuntime` (Bitcoin PoW, Neural Net, Genetic Algorithm, A\*, Kinematics, etc.), `syncSimulationStateToM81Scene`, `M82ExperimentManager` | Owns live simulation session history (`step_forward`, `step_backward`, `pause`, `resume`, `cancel`, `reset`, `update_parameters`) |
| **M8.3** | `video/server/src/m83/` | Universal 2D/3D mode planner (`planM83RenderMode`), 20 spatial object templates, Z-buffered PNG & SVG rendering | Owns 2D/3D camera, playback & spatial projection |
| **M8.4** | `video/server/src/m84/` | 36 executable algorithms (`M84_ALGORITHM_REGISTRY`), safe AST expression parser, complexity analyzer, crypto lab | Owns step traces, operation counts & safe formula evaluation |
| **M8.5** | `video/server/src/m85/` | 4 domains / 47 subdomains / 17 scientific models (`M85_MODEL_REGISTRY`: Physics RK4, Chemistry RREF balancer, Biology DNA/Photosynthesis/Genetics, Earth/Space Verlet & Climate) | Owns scientific parameters, SI units, dimensional analysis & uncertainty reports |
| **M6.9 API v1** | `video/server/src/m69/router.ts`, `openapi.ts` | Unified versioned `/api/v1/*` HTTP router, RBAC auth, canonical success/error envelopes, OpenAPI 3.1 catalog | Owns HTTP API boundary |
| **Dashboard UI** | `video/dashboard/src/components/M81..M85*.tsx`, `app/visual/page.tsx` | Five domain-specific studio panels mounted on `/visual` | Local component state per panel |

---

## 2. Duplicated Responsibilities & Integration Gaps Identified

1. **Fragmented Parameter Schemas**: M8.2 defines `M82ParameterSpec` (`key`, `dataType`, `min`, `max`), M8.5 defines `M85ParameterSpec` (`name`, `unit`, `min`, `max`), and M8.4 accepts raw `inputSchema` objects. No single unified parameter registry exposes `supportsLiveUpdate`, `requiresReset`, `requiresRecompute`, `dependencies`, `unit`, and `validationRules` uniformly across all M8 engines.
2. **Missing Unified Execution State Machine**: M8.2 tracks `"IDLE" | "RUNNING" | "PAUSED" | "COMPLETED" | "CANCELLED"`, whereas M8.4 and M8.5 are stateless one-shot runners. None enforce the full 8-state machine (`IDLE`, `PREPARING`, `RUNNING`, `PAUSED`, `STOPPING`, `COMPLETED`, `FAILED`, `CANCELLED`) with strict illegal-transition rejection.
3. **No Revision-Based Stale-Result Guard**: Rapid slider changes in UI panels could previously allow out-of-order responses to overwrite newer parameter computations.
4. **No Live vs Apply-to-Run Mode**: Users could not choose between immediate live recomputation and batched `apply_to_run` parameter edits.
5. **No Parameter Undo/Redo or Unified Presets with Schema Versioning**: M8.2/M8.4/M8.5 each had separate run stores, without schema-validated presets (save, restore, duplicate, import/export, overwrite confirmation) or cross-run provenance comparison across all M8 models.

---

## 3. Canonical State Ownership Decisions

- **No parallel execution engines will be created.** M8.6 delegates actual computation strictly to:
  - `M82SimulationRuntime` for M8.2 simulations (Bitcoin PoW, Neural Network, Genetic Algorithm, A\* Pathfinding, etc.)
  - `executeM84Algorithm` for M8.4 algorithms
  - `runM85ScienceExperiment` for M8.5 scientific models (Projectile Motion, Newton's 2nd Law, Ideal Gas, Photosynthesis, DNA, Chemical Balancer, Kepler Orbits, Climate)
- **M8.6 owns**:
  - Unified Parameter Registry metadata (derived dynamically from M8.2/M8.4/M8.5 schemas)
  - Explicit 8-state Execution State Machine & transition enforcement
  - Monotonic `revisionId` propagation guard & stale-result rejection
  - Parameter undo/redo stack, bounded experiment timeline, and explicit-limitation snapshot manager
  - Schema-validated Preset Store & Provenance-Preserving Multi-Run Comparison Engine

---

## 4. Performance Risks & Mitigations

| Risk | Mitigation in M8.6 |
|------|---------------------|
| High-frequency slider drag triggering redundant recomputations | Client-side debouncing (120ms in `M86RealtimeExperimentController.tsx`) + server-side monotonic `revisionId` stale-result rejection |
| Unbounded timeline or snapshot RAM growth | Hard ring caps: `MAX_TIMELINE_EVENTS = 200`, `MAX_PARAM_HISTORY = 80`, `MAX_SNAPSHOTS = 40`, `MAX_SESSIONS = 128` |
| Long-running computation blocking event loop | Bounded simulation step caps (`HARD_MAX_STEPS = 500`), explicit `STOPPING`/`CANCELLED` checks, and sub-10ms deterministic model invocations |

---

## 5. Integration Plan

1. Implement `video/server/src/m86/` (`types.ts`, `parameterRegistry.ts`, `controller.ts`, `presetsAndComparison.ts`, `index.ts`) wrapping M8.2, M8.4, and M8.5 directly.
2. Add additive `/api/v1/controller/*` routes in `video/server/src/m69/router.ts` and `openapi.ts`.
3. Add `video/dashboard/src/components/M86RealtimeExperimentController.tsx` mounted on `/visual`.
4. Verify all 9 required test categories (including rapid slider stress test) in `video/server/src/m86/m86.test.ts` plus real demonstrations in `video/server/scripts/m86-run-demos.mts`.
