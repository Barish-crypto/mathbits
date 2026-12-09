# M6.5 Visual Validation Report

**Version:** M6.5  
**Date:** 2026-12-09  
**Source:** `video/server/src/m65/analyzers.ts` (`validateDomainVisualization`), `video/server/src/domains/plugins/physics.ts`

## 1. Integration with M4.2 & M4.4 Domain Engines

`validateDomainVisualization` directly executes the real `DomainPlugin` pipeline from `video/server/src/domains/registry.ts`:
1. `plugin.validateInput(input)`
2. `plugin.buildModel(input)`
3. `plugin.generateStates(model)`
4. `plugin.buildVisualization(model, states)`
5. `plugin.buildTimeline(model, frames, durationSec)`
6. `plugin.validateScientificConsistency(model, states, frames)`

Checks enforced:
- Deterministic monotonic state transitions (`tSec` non-decreasing & finite).
- Finite geometry coordinates across every primitive `(x, y)` and every polyline curve vertex `points[i].(x, y)`.
- Non-empty labels matching modeled quantities.
- Presence of documented assumptions, units, and simplification notes (`simplificationNote`).
- Persisted into `m65_visual_validations` with `model_id`, `input_parameters`, `assumptions`, `units`, `state_generator_version`, `validation_rules`, `known_limitations`, and `verdict`.

## 2. Real Scientific Defect Discovered & Fixed by M6.5 Phase G

During M6.5 Phase G verification on **Physics — Electromagnetic induction**:
- **Root cause found:** `video/server/src/domains/plugins/physics.ts` generated Faraday/Lenz states (`phi`, `dPhiDt`, `emf`, `turnsN`) in `generateStates()`, but `buildVisualization()` lacked an `electromagnetic_induction` branch and fell through into `projectile_motion`, emitting `NaN` geometry coordinates (`plane`, `traj`, `body`, `v`, `vx`, `vy`, `g`). Additionally, `buildTimeline()` divided `t ∈ [0, 2.0]` by `flightTime || 1`, causing state timestamps to exceed `durationSec`.
- **Fix applied:** Implemented a dedicated finite Faraday/Lenz visualization branch in `physics.ts` (coil panel, `Φ_B(t)` curve, `ε(t)` curve, Lenz induced current direction vector, explicit simplification note) and normalized `buildTimeline()` over `[0, durationSec]`.
- **Re-verification:** `physics:electromagnetic_induction` now passes all 6 plugin stages with `verdict: "VERIFIED"`, `states_match_model: true`, `geometry_consistent: true`, `labels_match_quantities: true`, `issues: []`, and all 19 M4.2 domain tests pass.

## 3. Live Experiment Visual Validation Matrix

| Experiment | Domain & Model ID | Verdict | States Match | Geometry Valid | Assumptions | Units |
|---|---|---|---|---|---|---|
| A — Mathematics | `mathematics:fourier_series` | `VERIFIED` | `true` | `true` | 3 | `x: 1, y: 1` |
| B — Physics | `physics:electromagnetic_induction` | `VERIFIED` | `true` | `true` | 3 | `Phi: Wb, emf: V, N: turns, omega: rad/s` |
| C — Biology | `biology:photosynthesis` | `PARTIALLY_VERIFIED` | `true` | `true` | 4 | `co2/h2o/o2/glucose: mol` |
