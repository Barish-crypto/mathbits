# M8.6 — Real-Time Parameter & Experiment Controller Architecture

**Schema Version:** `m8.6.v1`  
**Model Version:** `1.0.0`  
**Status:** Implemented & Verified

---

## 1. Architectural Overview

M8.6 acts as the **central real-time orchestration, validation, state-machine, preset, and comparison layer** spanning M7.9/M7.10 semantics and M8.1–M8.5 execution engines **without creating duplicate computation engines**.

```
Dashboard UI (M86RealtimeExperimentController.tsx, 120ms debounce + client requestSeq guard)
        │  REST /api/v1/controller/* (12 additive M6.9 OpenAPI v1 routes)
        ▼
M86ExperimentController (server/src/m86/controller.ts)
 ├── Parameter Registry (parameterRegistry.ts)
 │    ├── Dynamic schema projection from M8.2 (M82_SIMULATION_REGISTRY, 15 simulations)
 │    ├── Dynamic schema projection from M8.5 (M85_MODEL_REGISTRY, 17 science models)
 │    └── Dynamic schema projection from M8.4 (alg_gradient_descent)
 ├── Model-Boundary Validator (validateM86ParameterPatch)
 │    └── Strict type/range/enum/vector/object/cross-dependency checks
 ├── 8-State Execution Lifecycle Machine (VALID_M86_STATE_TRANSITIONS)
 ├── Monotonic Revision Guard (activeRevision + commitRevisionResult)
 ├── Bounded Timeline (200), Undo/Redo Parameter History (80), Snapshots (40)
 └── Real Engine Delegation (ZERO duplicated math/physics/crypto):
      ├── M8.2 M82SimulationRuntime + M8.1 visualScene sync
      ├── M8.5 runM85ScienceExperiment + visualization points/equations
      └── M8.4 executeM84Algorithm + iteration trace
```

---

## 2. Parameter Lifecycle & Real-Time Update Pipeline

1. **User Input** (slider / input / enum / toggle in `M86RealtimeExperimentController.tsx`, debounced `120ms` for continuous sliders, immediate for discrete toggles/selects).
2. **Client Revision Guard** (`requestSeqRef`) discards out-of-order HTTP responses so an older in-flight computation never overwrites newer UI state.
3. **Model-Boundary Validation** (`validateM86ParameterPatch`):
   - Rejects unknown/unsupported parameters explicitly (never pretends an unsupported parameter works).
   - Enforces `number`, `integer`, `boolean`, `enum`, `vector`, `object`, and `string` types, numeric bounds (`min`/`max`), and cross-parameter invariants (e.g., A\* `start != goal`).
4. **Update Mode Routing**:
   - `live`: pushes undo snapshot, increments `activeRevision`, updates `currentValues`, invokes real underlying engine synchronously, updates `outputs` + `visualization`, appends timeline event.
   - `apply_to_run`: stages validated values in `pendingValues` without mutating running state until `start` commits them.
5. **Server Revision Commit Gate** (`commitRevisionResult(sessionId, resultRevision, outputs, visualization)`): rejects any result with `resultRevision < activeRevision`, increments `staleResultsRejected`, and records a `STALE_RESULT_REJECTED` timeline event.

---

## 3. Canonical State Ownership

| Concern | Canonical Owner |
|---------|----------------|
| Parameter schemas & defaults | Underlying engine registries (`M82_SIMULATION_REGISTRY`, `M85_MODEL_REGISTRY`, `M84_ALGORITHM_REGISTRY`) projected via `parameterRegistry.ts` |
| Live session state, revisions, undo/redo, timeline & snapshots | `M86ExperimentController` (`controller.ts`) |
| Step-by-step simulation buffers (SHA-256, NN, GA, A\*) | `M82SimulationRuntime` (`m82/runtime.ts`) + synced M8.1 `visualScene` |
| Analytical & numerical science computations (RK4, PV=nRT, Photosynthesis) | `runM85ScienceExperiment` (`m85/scienceEngine.ts`) |
| Preset persistence & validation | `M86PresetStore` (`data/m86_presets.json`) |
| Multi-run comparison & provenance | `compareM86Configurations` (`presetsAndComparison.ts`) |

---

## 4. Explicit 8-State Execution Machine

States: `IDLE`, `PREPARING`, `RUNNING`, `PAUSED`, `STOPPING`, `COMPLETED`, `FAILED`, `CANCELLED`.

Allowed transitions (`VALID_M86_STATE_TRANSITIONS` in `server/src/m86/types.ts`):
- `IDLE` → `PREPARING`, `RUNNING`, `CANCELLED`
- `PREPARING` → `RUNNING`, `FAILED`, `CANCELLED`
- `RUNNING` → `PAUSED`, `STOPPING`, `COMPLETED`, `FAILED`, `CANCELLED`
- `PAUSED` → `RUNNING`, `STOPPING`, `CANCELLED`, `IDLE`
- `STOPPING` → `IDLE`, `CANCELLED`
- `COMPLETED` → `IDLE`, `PREPARING`, `RUNNING`
- `FAILED` → `IDLE`, `PREPARING`
- `CANCELLED` → `IDLE`, `PREPARING`

Invalid transitions (such as `IDLE → PAUSED`) throw an explicit error and leave state unchanged.

---

## 5. Preset Format & Multi-Run Provenance

- **Preset Schema (`M86ExperimentPreset`)**: `schemaVersion: "m8.6.v1"`, `presetId`, `name`, `description`, `modelId`, `modelVersion`, `parameters`, optional `seed`, `createdAt`, `updatedAt`.
- Every save/import validates `modelId`, `modelVersion`, and all parameter values against the live model schema.
- Overwriting an existing preset with the same `(name, modelId)` requires explicit `confirmOverwrite: true`.
- **Multi-Run Comparison (`M86MultiRunComparison`)**: enforces identical `modelId` and `modelVersion`, records full per-run provenance (`runId`, `revisionId`, `modelId`, `modelVersion`, `seed`, `durationMs`, `executedAt`), and computes structured `parameterDiffTable`, `outputDiffTable`, and `overlaySeries`.

---

## 6. Snapshot Capabilities & Honest Rollback Limitations

- **Bounded Memory Caps**:
  - Sessions: `MAX_SESSIONS = 128` (FIFO eviction)
  - Timeline events per session: `MAX_TIMELINE_EVENTS = 200`
  - Parameter undo/redo history: `MAX_PARAM_HISTORY = 80`
  - Captured snapshots: `MAX_SNAPSHOTS = 40`
- **Reversibility & Limitations**:
  - Deterministic analytical/RK4 science models (`m85_science`) and `stepIndex === 0` states mark `canExactRollback = true` because deterministic recomputation from `(parameters, seed)` reproduces state identically.
  - Mid-stream stateful `m82_simulation` snapshots (`stepIndex > 0`) mark `canExactRollback = false` with an explicit `rollbackLimitationNote` documenting that restoration replays from step 0 with the captured `(parameters, seed)` rather than dumping raw internal memory buffers.
