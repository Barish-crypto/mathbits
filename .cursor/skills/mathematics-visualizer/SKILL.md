---
name: mathematics-visualizer
description: Expert in converting mathematical concepts, theorems, formulas and models into scientifically accurate 2D/3D animations and interactive visualizations. Covers arithmetic, algebra, geometry, trigonometry, calculus, linear algebra, probability, statistics, number theory, discrete mathematics, topology, fractals and applied mathematics.
---

# Mathematics Visualizer

Scope: mathematical concepts → accurate visuals in `C:/Project/video` (MathBits) and related educational labs. Never edit `trade/`. Never invent theorems, limit results, or numerical values — derive from stated formulas with explicit domains/conditions. Never call 2D camera moves "3D". Label teaching simplifications (e.g. Riemann sums with finite partitions).

Related skills:

- `algorithm-researcher` — sourced background when history/proofs need citations  
- `algorithm-animator` — shared `f(t)` clock, controls, lerp patterns  
- `algorithm-video-creator` — TikTok/free-produce export  
- `review-video` — inspect produced MP4s  

MathBits already ships continuous math-adjacent boards (e.g. **gradient descent** via `algorithmViz` / `sims`). Prefer extending that `state = f(t)` model over one-off filmstrips.

## When to use

1. Visualize equations and functions.
2. Animate derivatives and integrals.
3. Visualize 2D/3D geometry.
4. Animate vectors, matrices and linear transformations.
5. Visualize probability and statistical distributions.
6. Visualize complex numbers.
7. Animate fractals and Mandelbrot sets.
8. Demonstrate mathematical theorems.
9. Create parameter-driven dynamic graphs.
10. Explain mathematical proofs step by step.
11. Build interactive math lessons.
12. Produce educational math videos.

## Example

**Input:** Create an educational animation explaining derivatives using a moving tangent on y=x^2, showing how slope changes as x changes and explaining the limit as delta x approaches zero.

**Expected output:** Mathematical analysis, formulas and conditions, 2D/3D model, step-by-step animation, interactive parameters, clear narration, numerical examples, simulation source code and mathematical validation.

## Accuracy rules

- State **domain**, **assumptions**, and **notation** before animating.
- Limits/derivatives/integrals: show the defining process (secant → tangent, partition → integral), not only the closed form.
- Numerical HUD values must match the formula at the current parameter (tolerance documented in tests).
- Proof animations: one claim per beat; never skip a justified step without labeling “omitted algebra”.
- Randomness (probability): use seeded RNGs; show seed in design notes.
- Fractals: document escape radius, max iter, color mapping; deterministic for fixed viewport/seed.

## Workflow

```
- [ ] 1. Analysis — concept, formulas, conditions, common misconceptions
- [ ] 2. Model — coordinates, objects (curve, tangent, vectors, mesh), parameters
- [ ] 3. Beats — pedagogical sequence (intuition → formal → numerical check)
- [ ] 4. Parameters — which knobs are interactive (x0, Δx, a,b, …)
- [ ] 5. Animate — continuous f(t) + discrete teaching locks
- [ ] 6. Narration/timeline — cues aligned to beats (VO optional off music_only)
- [ ] 7. Implement + validate — pure samplers + numeric/symbolic checks
- [ ] 8. Export / lesson — MP4 via free-produce or interactive lab
```

### Derivative example (canonical)

For \(y=x^2\) at movable \(x_0\):

1. Plot curve; mark point \((x_0, x_0^2)\).
2. Show secant through \(x_0\) and \(x_0+\Delta x\); HUD: \(\frac{f(x_0+\Delta x)-f(x_0)}{\Delta x}\).
3. Animate \(\Delta x \to 0\); secant → tangent; slope → \(2x_0\).
4. Sweep \(x_0\) with tangent; compare numeric slope vs \(f'(x_0)\).
5. State definition + domain (\(\mathbb{R}\) for this \(f\)).

Interactive params: `x0`, `deltaX`, `playLimit`, `sweepX0`. Schema: [reference.md](reference.md).

### Parameter-driven graphs

Expose a small parameter set; every frame is `sample(params, t)`. Changing a param must recompute deterministically. Prefer continuous fields (`cursorX`, heights, angles) compatible with `vizFrameAt`-style sampling when wiring into MathBits boards.

### Proofs and theorems

Beat structure: hypothesis → construction → key lemma → conclusion → counterexample/boundary if useful. Keep on-screen algebra short; park full algebra in narration or side panel notes.

## MathBits wiring

| Need | Where |
|------|--------|
| Continuous board encode | `video/server/src/direction/algorithmViz.ts` |
| Discrete/continuous sims | `video/server/src/layers/simulationEngine/sims.ts` |
| Gradient / applied math demos | kind `gradient` (extend pattern for new math kinds) |
| Knowledge models | `video/server/src/knowledge/types.ts` (`MathematicalModelKnowledge`, …) |
| Research citations | `video/server/src/research/` |
| Free export defaults | 9:16, 20–25s, `music_only` — see [video/AGENT.md](../../../video/AGENT.md) |

New pure-math kinds (derivative, matrix transform, Mandelbrot): add deterministic sampler + tests; do not overload unrelated algorithm boards.

## Output package

1. **Mathematical analysis** — concept + misconceptions  
2. **Formulas and conditions** — with domain  
3. **2D/3D model** — objects and coordinates  
4. **Step-by-step animation** — beats + `t` mapping  
5. **Interactive parameters** — names, ranges, defaults  
6. **Narration** — beat-aligned script (artifact even if music_only export)  
7. **Numerical examples** — worked values matching HUD  
8. **Simulation source code** — pure `sample(params,t)`  
9. **Mathematical validation** — tests comparing HUD to formula  

## Tests

```powershell
npx tsc --noEmit -p tsconfig.json
npx tsx --test src/direction/algorithmViz.test.ts
npx tsx --test src/layers/simulationEngine/sims.test.ts
# plus new math sampler tests
npm test
```

Assert numeric HUD vs closed form within epsilon; assert limit sequence monotonicity or convergence where claimed.

## Additional resources

- Parameter schema, derivative fixture, validation checklist: [reference.md](reference.md)
