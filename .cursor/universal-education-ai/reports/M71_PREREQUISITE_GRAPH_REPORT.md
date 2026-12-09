# M7.1 — Prerequisite Knowledge Graph Report

**Date:** 2026-12-10  
**Implementation:** `buildPrerequisiteGraph()` in `C:/Project/video/server/src/m71/conceptAndPrereq.ts`

## 1. Graph Construction & Guarantees
`buildPrerequisiteGraph(concepts)` constructs a deterministic, inspectable `PrerequisiteGraph` containing:
- `nodes` with `depth`, `is_root_prerequisite`, `can_explain_independently`, and `requires_formal_derivation`
- `edges` with `strength` (`REQUIRED` / `OPTIONAL`), documented `basis`, and explicit `uncertain` boolean flag
- `topological_order` computed via Kahn's algorithm
- `max_depth` computed over the DAG
- `has_cycle` and `detected_cycles: string[][]` computed via deterministic 3-color DFS
- `missing_prerequisites` capturing prerequisite IDs referenced by a concept that are absent from the current concept set
- `independent_concepts`, `formal_derivation_concepts`, and `uncertain_edges`

## 2. Verified Prerequisite Chains (Live Experiments & Unit Tests)
- **Neural Network Backpropagation (depth 3, cycle-free DAG):**
  `math.calculus_derivatives` → `math.partial_derivatives_chain_rule` (+ `ai.forward_pass_loss`) → `ai.backpropagation` → `ai.gradient_descent`
- **Fourier Series and Signal Reconstruction (depth 3, cycle-free DAG):**
  `math.periodic_function` → `math.orthogonality_sinusoids` → `math.fourier_series` → `eng.signal_reconstruction`
- **Spacetime Curvature & General Relativity (depth 2, cycle-free DAG):**
  `phys.equivalence_principle` → `phys.spacetime_metric` → `phys.geodesic_motion`
- **Photosynthesis & Cellular Energy Conversion (depth 2, cycle-free DAG):**
  `bio.chloroplast_pigments` → `bio.light_dependent_reactions` → `bio.calvin_cycle`
- **Synthetic Cycle Detection Test:** Passing `cycle.a -> cycle.b -> cycle.a` reliably sets `has_cycle: true`, populates `detected_cycles`, and triggers a `blocking_for_production: true` `GENUINE_KNOWLEDGE_GAP` in Phase H.
