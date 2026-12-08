# Mathematics Visualizer — reference

## Domain coverage (teaching map)

| Area | Typical objects | Parameters |
|------|-----------------|------------|
| Functions / algebra | graphs, roots, asymptotes | coeffs, window |
| Calculus | secant/tangent, area strips | `x0`, `Δx`, `a`,`b`, `n` |
| Geometry / trig | polygons, unit circle | angles, radii |
| Linear algebra | vectors, basis, matrix image | matrix entries, `t` morph |
| Probability / stats | pdf/cdf, samples | μ, σ, seed, `n` |
| Complex | Argand point, multiplication | `z`, powers |
| Fractals | escape-time set | center, zoom, maxIter |
| Discrete / number theory | lattices, modular clock | modulus, generators |
| Topology / applied | deformations, phase line | homotopy `t`, params |

## Sampler contract

```text
frame = sample(params, t01)  // pure, deterministic
```

Required properties:

- Same `(params, t)` → identical frame  
- HUD numerics derived from formulas, not hard-coded decoration  
- Discrete proof locks optional via step list + shared clock (see `algorithm-animator`)

## Derivative demo fixture (`y = x^2`)

```json
{
  "conceptId": "derivative-tangent-x2",
  "formula": "f(x)=x^2",
  "derivative": "f'(x)=2x",
  "domain": "R",
  "params": {
    "x0": { "default": 1, "min": -3, "max": 3 },
    "deltaX": { "default": 1.5, "min": 0.02, "max": 2 },
    "mode": ["secant", "limit", "sweep"]
  },
  "beats": [
    { "id": "curve", "t": [0, 0.15], "show": ["graph", "point"] },
    { "id": "secant", "t": [0.15, 0.45], "show": ["secant", "slopeHud"] },
    { "id": "limit", "t": [0.45, 0.75], "animate": "deltaX->eps", "show": ["tangent"] },
    { "id": "sweep", "t": [0.75, 1], "animate": "x0", "show": ["tangent", "fprimeHud"] }
  ],
  "hud": {
    "secantSlope": "(f(x0+dx)-f(x0))/dx",
    "tangentSlope": "2*x0"
  },
  "validation": [
    "abs(secantSlope - (2*x0+dx)) < 1e-9",
    "abs(tangentSlope - 2*x0) < 1e-9",
    "as dx decreases, abs(secantSlope - tangentSlope) decreases for this f"
  ]
}
```

## Linear transform morph

- Animate \(A_t = (1-t)I + tA\) or column-wise image of a unit square/grid.
- Show determinant sign / area scaling when relevant; label orientation flip if \(\det<0\).

## Probability distributions

- Plot analytic pdf/cdf when available; overlay seeded histogram separately.
- State support (e.g. \(x\in\mathbb{R}\) vs \([0,1]\)).

## Fractals (Mandelbrot)

```text
params: centerRe, centerIm, scale, maxIter, escapeR
color: continuous iter or histogram — document mapping
tests: known point membership (e.g. 0 in set; 2+0i escapes quickly)
```

## Validation checklist

- [ ] Formulas on-screen match analysis section  
- [ ] Domain / undefined points handled (holes, asymptotes)  
- [ ] Numeric HUD vs formula within epsilon  
- [ ] Limit/integral animations show process, not only result  
- [ ] Parameter ranges prevent silent NaN (clamp or show undefined)  
- [ ] Seeded stochastic demos  
- [ ] 3D only when a true third axis/mesh exists  
- [ ] Export path declared (interactive only vs MathBits MP4)

## MathBits extension pattern

1. Pure sampler module + unit tests (formula identities)  
2. Map samples → board frames (`bars`/`cells`/`graph` or new math board)  
3. Optional kind in `detectAlgorithmVizKind` / sim registry if free-produce topic should hit it  
4. Produce + contact-sheet when video requested  

Existing analog: `gradient` board uses continuous `cursorX` / `lossValue` — reuse that pattern for calculus cursors and sweeps.
