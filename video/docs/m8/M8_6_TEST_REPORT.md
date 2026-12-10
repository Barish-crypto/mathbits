# M8.6 — Automated Test, Real Demonstration & Performance Report

**Date:** 2026-12-10  
**Verdict:** **107 / 107 PASS (0 fail, 0 skipped)** · Dashboard `tsc --noEmit`: **0 errors**

---

## 1. Automated Test Suite Results

Command executed in `C:\Project\video\server`:

```powershell
npx tsx --test src/m86/m86.test.ts src/m85/m85.test.ts src/m84/m84.test.ts src/m83/m83.test.ts src/m82/m82.test.ts src/m81/m81.test.ts src/m69/m69.test.ts src/m79/m79.test.ts src/m710/m710.test.ts src/m711/m711.test.ts src/domains/domains.test.ts
```

- **Total tests:** `107`
- **Passed:** `107`
- **Failed:** `0`
- **Cancelled / Skipped:** `0`
- **Duration:** `6366.0 ms`

### M8.6 Test Coverage Breakdown (`src/m86/m86.test.ts` — 14 / 14 PASS)

| Scenario | Verified Behavior | Result |
|----------|-------------------|--------|
| Parameter Registry & Model-Boundary Validation | Discovers >= 30 models dynamically from M8.2/M8.4/M8.5; rejects unsupported params, out-of-range bounds & A\* `start == goal` dependency violations | **PASS** |
| 1. Bitcoin Proof of Work | Changing `nonce`, `difficultyZeros`, and `miningAttemptLimit` updates real 64-hex SHA-256 digest & PoW mining execution | **PASS** |
| 2. Neural Network | Changing weights (`w11`) and bias (`b1`) updates real forward-pass output `yHat` | **PASS** |
| 3. Genetic Algorithm | Changing `populationSize` and `mutationRate` alters real evolutionary execution | **PASS** |
| 4. A\* Pathfinding | Changing `obstacles` layout alters real A\* path exploration and path metrics | **PASS** |
| 5. Physics (Projectile RK4) | Changing `g` (Earth -> Moon), `mass` (linear kinetic energy scaling), and `v0` (quadratic `v0²` range scaling) produces exact physical deltas | **PASS** |
| 6. Ideal Gas Law (`PV = nRT`) | Doubling `temperatureK` doubles `pressurePa`; halving `volumeL` doubles `pressurePa`; `PV == nRT` holds to `< 0.01 J` | **PASS** |
| 7. Photosynthesis | Increasing `lightIntensity` and `co2Ppm` monotonically raises `glucoseMolarRate` | **PASS** |
| 8. State Management & Stale Rejection | Rejects stale revision 1 result when active revision is 3 (`staleResultsRejected === 1`); blocks invalid transition `IDLE -> PAUSED`; validates full `IDLE -> PREPARING -> RUNNING -> PAUSED -> RUNNING -> CANCELLED -> IDLE` lifecycle | **PASS** |
| 8b. Modes, Undo/Redo & Snapshots | `apply_to_run` stages changes until `start`; `undo`/`redo` restore exact parameter history; `capture_snapshot`/`restore_snapshot` restore captured state | **PASS** |
| 8c. Presets & Multi-Run Provenance | Save, overwrite guard (`confirmOverwrite`), duplicate, export/import, multi-run diff table & overlay series, and incompatible `modelVersion` rejection | **PASS** |
| 9. Stress Test & Memory Cleanup | 150 rapid slider updates complete in `65.9 ms`, timeline stays capped `<= 200`, `disposeSession` releases session cleanly | **PASS** |
| 9b. Live M6.9 API v1 Router | Live `GET /models`, `POST /sessions` (`201`), `POST /sessions/{id}/parameters`, `POST /compare`, `DELETE /sessions/{id}` + zero phantom routes in M6.9 OpenAPI test | **PASS** |

Dashboard typecheck (`C:\Project\video\dashboard`):
```powershell
npx tsc --noEmit
```
- **Exit code:** `0` (0 TypeScript errors)

---

## 2. Real Demonstration Evidence (`scripts/m86-run-demos.mts`)

Artifact: `video/server/data/m86_demos/m86_demos_manifest.json`

1. **Bitcoin Proof of Work (`sim_bitcoin_pow`)**
   - Initial (`nonce=0, difficultyZeros=1, miningAttemptLimit=100`): `doubleSha256 = 823f303a06ccd39f80e2f9a6857558426764d884a6da8cd3535ef74388f632f6`
   - Modified (`nonce=42, difficultyZeros=2, miningAttemptLimit=500`, 3 steps): `nonce=45`, `doubleSha256 = 1cf71315c1ce2702b0ace4f74ceafe619955f65d6c20d551780c6407c62d706c`, `avalancheBitsChanged = 117`, `visualizationSynced = true`, `durationMs = 2.389 ms`.
2. **Neural Network (`sim_neural_network_ff`)**
   - Initial (`w11=0.4, b1=0`): `yHat = 0.547358`, `zOut = 0.19`, `mseLoss = 0.102442`
   - Modified (`w11=1.9, b1=0.8`): `yHat = 0.858149`, `zOut = 1.8`, `mseLoss = 0.010061`, `visualizationSynced = true`, `durationMs = 0.751 ms`.
3. **Physics Simulation (`phys_projectile_motion` — Multi-Run Comparison + Overlay SVG)**
   - Earth (`g=9.81, drag=0`): `range = 63.7105 m`, `maxHeight = 15.92762 m` (`3.66 ms`)
   - Mars (`g=3.71, drag=0`): `range = 168.46249 m`, `maxHeight = 42.11549 m` (`2.565 ms`)
   - Earth + Drag (`g=9.81, drag=0.4`): `range = 42.27778 m`, `maxHeight = 12.90517 m` (`0.748 ms`)
   - `provenanceVerified = true`
   - Rendered multi-run overlay SVG inspected: `video/server/data/m86_demos/physics_comparison_overlay.svg` (3 distinct trajectory curves + axes + legend).
4. **A\* Pathfinding (`sim_astar_pathfinding`)**
   - Initial (clear grid): `searchStatus = path_found`, `pathLength = 11`, `pathCost = 11`, `closedSetCount = 12`
   - Modified (`obstacles = "2:0,2:1,2:2,2:3,2:4,4:2,4:3,4:4,4:5"`): `searchStatus = path_found`, `pathLength = 13`, `pathCost = 13`, `closedSetCount = 20`, `visualizationSynced = true`, `durationMs = 2.297 ms`.

---

## 3. Measured Performance

- **150 rapid slider updates (`phys_ideal_gas`):** `65.98 ms` total (**`0.44 ms` / update**), final revision `151`, bounded timeline `151 / 200`.
- **Single interactive model recomputation latency:** `0.75 ms – 3.66 ms` across SHA-256, Neural Network, RK4 Projectile, and A\* Pathfinding.
- **Dashboard client debounce:** `120 ms` continuous slider debounce + `requestSeqRef` stale-response drop + `DELETE /api/v1/controller/sessions/{id}` unmount cleanup.
