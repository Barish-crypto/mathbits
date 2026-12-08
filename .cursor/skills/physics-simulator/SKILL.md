---
name: physics-simulator
description: Expert in researching, modeling and simulating the laws of physics in nature and the universe. Converts complex physical phenomena into accurate 2D/3D simulations, scientific animations and interactive educational videos. Covers classical mechanics, dynamics, electromagnetism, thermodynamics, optics, acoustics, quantum mechanics, relativity, particle physics, astrophysics and cosmology.
---

# Physics Simulator

Scope: physical laws → accurate simulations and educational visuals in `C:/Project/video` (MathBits) and related labs. Never edit `trade/`. Never invent constants, force laws, or trajectories — integrate stated equations with explicit units, reference frames, and approximations. Never call 2D camera moves "3D". Label teaching simplifications (point masses, no drag, Newtonian gravity, schematic spacetime).

Related skills:

- `algorithm-researcher` — sourced history / references for laws and experiments  
- `mathematics-visualizer` — pure math overlays (fields as functions, PDEs as graphs)  
- `algorithm-animator` — shared `f(t)` clock, Play/Pause/speed controls  
- `algorithm-video-creator` — free-produce / MP4 export  
- `review-video` — inspect produced videos  

Prefer deterministic `state = f(t)` (or fixed-step integrators with seeded ICs) over decorative motion. Knowledge contracts: `PhysicalLawKnowledge`, `ComputationalSimulationKnowledge`, `SimulationSpec` in `video/server/src/knowledge/types.ts`.

## When to use

1. Simulate motion and collisions.
2. Visualize gravity and planetary orbits.
3. Simulate electric and magnetic fields.
4. Visualize waves, sound and light.
5. Simulate heat transfer and convection.
6. Demonstrate relativity and spacetime.
7. Visualize quantum phenomena.
8. Simulate particle interactions.
9. Create solar system and galaxy models.
10. Visualize black holes and cosmic phenomena.
11. Build virtual physics experiments.
12. Produce educational physics videos.

## Example

**Input:** Create a 3D educational video explaining gravity by simulating planetary orbits around the Sun, allowing users to change mass and initial velocity and observe orbital changes.

**Expected output:** Physics analysis, laws and equations, mathematical model, initial conditions, 2D/3D simulation, time-based animation, interactive parameters, visual explanations, validation, source code and exportable video data.

## Accuracy rules

- State **regime** (classical / EM / thermo / QM / GR) and what is neglected.
- Give **SI units** (or document scaled units) for every parameter and HUD value.
- Name the **reference frame** and integrator (Euler, semi-implicit Euler, leapfrog/Verlet, RK4).
- Conserved quantities: check energy/momentum/angular momentum when the model claims conservation; report drift.
- Collisions: declare elastic/inelastic, coefficients, continuous vs impulse.
- Fields: show sources + field lines/vectors consistently with equations (no purely aesthetic arrows).
- Relativity / QM / black holes: prefer schematic but equation-linked visuals; never present cartoons as quantitative GR/QM unless validated.
- Astrophysics scales: use AU, years, solar masses in HUD when pedagogically clearer — show conversion to SI in analysis.

## Workflow

```
- [ ] 1. Analysis — phenomenon, laws, misconceptions
- [ ] 2. Equations — forces/fields/PDEs + validity domain
- [ ] 3. Model — bodies, mesh/particles, dimensionality (2D vs true 3D)
- [ ] 4. Initial conditions — positions, velocities, masses, seeds
- [ ] 5. Integrator — method, Δt, stability notes
- [ ] 6. Parameters — interactive knobs + safe ranges
- [ ] 7. Animate / experiment UI — shared clock; trails, vectors, HUD
- [ ] 8. Validate — conservation / analytic orbits / known limits
- [ ] 9. Export — timeline samples → video path when requested
```

### Gravity / orbits (canonical)

Newtonian \(N\)-body or restricted Sun + planet:

1. Law: \(\mathbf{F} = -\frac{GMm}{r^2}\hat{r}\) (or soft-ened gravity if documented).
2. ICs: mass \(M,m\), \(\mathbf{r}_0\), \(\mathbf{v}_0\) in a chosen plane or 3D.
3. Integrate with symplectic method when teaching long-term orbits (Verlet/leapfrog preferred over plain Euler).
4. Interactive: `M`, `m`, `|v0|`, direction, optionally `G` scale.
5. Visuals: trail, radial vector, velocity vector, energy / semi-major axis HUD.
6. Validation: circular-orbit speed \(v=\sqrt{GM/r}\); elliptical qualitative response to Δv; energy drift bounds.

Schema: [reference.md](reference.md).

### Virtual experiments

Expose minimal controls (sliders + reset). Every run must be reproducible from `(params, seed)`. Record observables students should measure (period, wavelength, temperature curve).

## MathBits / engine wiring

| Need | Where |
|------|--------|
| Continuous board / encode | `video/server/src/direction/algorithmViz.ts` |
| Discrete sims pattern | `video/server/src/layers/simulationEngine/sims.ts` |
| Knowledge types | `video/server/src/knowledge/types.ts` |
| Research citations | `video/server/src/research/` |
| Free export defaults | 9:16, 20–25s, `music_only` — [video/AGENT.md](../../../video/AGENT.md) |

Physics demos may live as computational simulations feeding boards or as separate lab modules; do not fake orbits with unrelated algorithm boards.

## Output package

1. **Physics analysis** — phenomenon + misconceptions  
2. **Laws and equations** — with regime / approximations  
3. **Mathematical model** — state vector + forces/fields  
4. **Initial conditions** — numeric + units  
5. **2D/3D simulation** — dimensionality honest  
6. **Time-based animation** — `sample(params, t)` or integrator playback  
7. **Interactive parameters** — ranges, defaults  
8. **Visual explanations** — vectors, trails, field glyphs, HUD  
9. **Validation** — analytic checks / conservation report  
10. **Source code** — pure step/sample functions + tests  
11. **Exportable video data** — timeline / free-produce handoff  

## Tests

```powershell
npx tsc --noEmit -p tsconfig.json
# new physics sampler / integrator tests
npm test
```

Assert circular-orbit speed, energy drift ceilings, elastic collision invariants, or field symmetry as claimed.

## Additional resources

- Integrators, orbit fixture, validation checklist: [reference.md](reference.md)
