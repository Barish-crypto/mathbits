# Physics Simulator — reference

## Regime map

| Domain | Typical state | Watch-outs |
|--------|---------------|------------|
| Classical mechanics | \(\mathbf{r},\mathbf{v}\) | Units; friction models |
| Collisions | impulses / contacts | Elasticity; tunneling if Δt large |
| Gravity / orbits | N-body | Softening; barycenter; integrator drift |
| EM | E/B on grid or analytic | Gauge not needed for intro; divergence sources |
| Waves / acoustics / optics | fields on 1D–2D grid | CFL condition; dispersion |
| Thermodynamics | T, Q, phases | Idealizations labeled |
| QM | potentials, |\ψ|² | Interpretations; schematic vs numeric Schrödinger |
| Relativity / GR / BH | metric cartoons + limits | Never fake quantitative GR without model |
| Particles / astro / cosmo | scaled N-body / FLRW sketches | Scale bars mandatory |

## Integrator notes

| Method | Use when | Notes |
|--------|----------|-------|
| Semi-implicit Euler | Simple demos | Better than explicit Euler for orbits |
| Velocity Verlet / leapfrog | Orbits, MD-style | Near-symplectic; good energy behavior |
| RK4 | Short accurate clips | Not symplectic; energy may drift long-term |
| Fixed Δt + substeps | Stiff contacts | Document `dt` and max force clamp |

Always record `dt`, method name, and whether positions are 2D or 3D.

## Gravity orbit fixture (Sun + planet)

```json
{
  "conceptId": "newtonian-orbit-sun-planet",
  "regime": "classical-gravity",
  "equations": ["F = -G*M*m / r^2 * r_hat"],
  "approximations": ["point masses", "no other planets", "no relativity"],
  "units": { "length": "m", "time": "s", "mass": "kg", "G": 6.6743e-11 },
  "params": {
    "M": { "default": 1.989e30, "role": "centralMass" },
    "m": { "default": 5.972e24, "role": "planetMass" },
    "r0": { "default": [1.496e11, 0, 0] },
    "v0": { "default": [0, 29780, 0] },
    "Gscale": { "default": 1, "min": 0.25, "max": 4 }
  },
  "integrator": { "method": "velocityVerlet", "dt": 3600 },
  "hud": ["r", "speed", "specificEnergy", "L"],
  "visuals": ["bodyMeshes", "trail", "velocityArrow", "radialArrow"],
  "interactive": ["M", "m", "speedScale", "reset"],
  "validation": [
    "circular: abs(speed - sqrt(G*M/r)) / speed < 1e-3 at t=0 for circular IC",
    "energy relative drift over 1 orbit < agreed epsilon for Verlet",
    "increasing speed at periapsis raises apoapsis qualitatively"
  ]
}
```

Scaled classroom units (AU, year, M☉) are allowed if `G` is adjusted consistently and SI mapping appears in analysis.

## Field / wave checklist

- [ ] Source terms match equations  
- [ ] Color scale / legend for magnitude  
- [ ] CFL or stability bound stated for grid sims  
- [ ] Boundary conditions named (reflecting, absorbing, periodic)

## Collision checklist

- [ ] Momentum balance (and energy if elastic)  
- [ ] Coefficients of restitution documented  
- [ ] 2D vs 3D contact normals correct  

## Quantum / relativity honesty

- Label **schematic** vs **numeric**.  
- For spacetime demos: show what quantity is plotted (embedding diagram ≠ full metric).  
- For |\ψ|²: normalize; show potential V(x); state ħ convention.

## Validation report template

```markdown
### Validation
- Regime / approximations: …
- Integrator / dt: …
- Analytic checks: …
- Conservation: ΔE=…, ΔP=…, ΔL=… over T=…
- Pass/fail vs tolerances: …
```

## Export handoff

1. Sample poses at encode FPS from integrator playback or closed-form `f(t)`.  
2. Map to board/scene assets (true 3D mesh only if depth exists).  
3. Pass timeline to `algorithm-video-creator` / free-produce when MP4 requested.  
4. Keep interactive lab on the **same** stepper as export.

## Knowledge object hooks

When persisting in MathBits knowledge:

- `PhysicalLawKnowledge` — formulation + variables + validityDomain  
- `ComputationalSimulationKnowledge` — underlyingModelIds, numericalMethod, stochastic flag  
- `SimulationSpec` — shared interactive + video export contract (no LLM-invented states)
