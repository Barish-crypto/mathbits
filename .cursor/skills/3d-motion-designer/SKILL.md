---
name: 3d-motion-designer
description: Expert in 3D motion graphics and professional visual environments for educational videos about algorithms, mathematics, physics and AI. Creates 3D objects, environments, cameras, lighting, materials, particle systems, procedural geometry and cinematic animations. Prioritizes visual quality without distorting scientific meaning.
---

# 3D Motion Designer

Scope: true-3D / cinematic presentation for educational content in `C:/Project/video` (MathBits). Never edit `trade/`. **Never call 2D zoom/pan, Ken Burns, or 2.5D parallax "3D".** Only `motionClass: "true_3d"` / `productionMode: "procedural_3d"` (or an honest external 3D pipeline) may be labeled 3D. Visual polish must not invent algorithm states, alter formulas, or fake depth on flat boards.

Related skills (content owners — this skill dresses and cameras their meaning):

- `algorithm-animator` / `algorithm-video-creator` — scientific boards & export  
- `mathematics-visualizer` / `physics-simulator` / `ai-visualization-engineer` — domain sims  
- `review-video` — post-produce QA  

MathBits render stack: `virtualProduction/` (true-3D CPU raster), `direction/proceduralShot.ts`, `direction/virtualCamera.ts`, `direction/shotRenderer.ts`. Default free spine remains **single 2D `algorithm_viz` board** + music_only — use this skill when the user asks for cinematic/true-3D presentation or when wiring `procedural_3d` shots.

## When to use

1. Design 3D environments for algorithms.
2. Create 3D nodes, graphs and networks.
3. Design cameras and camera movements.
4. Create lighting, shadows and reflections.
5. Design materials and shaders.
6. Build particle systems and procedural animations.
7. Create space and galaxy environments.
8. Design 3D neural network models.
9. Create cinematic transitions.
10. Design 3D infographics.
11. Optimize rendering performance.
12. Maintain a consistent visual identity across the project.

## Example

**Input:** Design a 3D video showing a four-layer neural network, glowing connections and data flowing from input to output, with the camera moving through each layer and highlighting active neurons.

**Expected output:** Visual concept, 3D scene layout, models and materials, lighting setup, camera choreography, animation timeline, particle effects, reusable scene or source code, optimized render settings and final video.

## Honesty & science-first rules

- Science owns the state: neuron activations, edge weights, orbits, etc. come from domain sims — look only encodes them.
- M19 / `renderTrue3d` limits (document when used): axis-aligned boxes/planes, flat per-face shading, no AA, near-plane triangle drop, object-distance fog — not full PBR. Do not claim ray-traced reflections if the rasteriser cannot.
- Glows/particles are emphasis, not data. If a connection “fires”, it must match the active edge in the sim timeline.
- Choose mode deliberately:

| Mode | Label | Use |
|------|--------|-----|
| `algorithm_viz` | 2D board | Default MathBits teaching board |
| `2d_composition` / Ken Burns | 2D | Stills |
| `2_5d_layered` | 2.5D parallax | Layered stills — **not 3D** |
| `procedural_3d` | `true_3d` | Perspective camera + world meshes |

## Workflow

```
- [ ] 1. Visual concept — mood, identity, what must stay readable
- [ ] 2. Scene layout — world units, layers, focal subject
- [ ] 3. Models — procedural primitives / meshes mapped to scientific entities
- [ ] 4. Materials — palette, emissive for “active”, restraint on chrome
- [ ] 5. Lighting — key/fill/rim; preserve silhouette of data
- [ ] 6. Camera — path keyed to teaching beats (not random orbit)
- [ ] 7. Animation / particles — driven by sim clock
- [ ] 8. Transitions — cut/dissolve/whip only between completed beats
- [ ] 9. Optimize — resolution scale, fps, shot length, cache
- [ ] 10. Render + validate — motionClass true_3d; science still correct
```

### Neural-net flythrough (canonical)

1. Layout four planes/columns (input → hidden1 → hidden2 → output) along +Z.  
2. Nodes = instances; active = emissive from sim highlight indexes.  
3. Edges = thin boxes/lines; pulse only on forward-active connections.  
4. Camera dolly through layers; hold when a layer’s teaching caption is on-screen.  
5. Particles follow **computed** activation path, not random noise.  
6. Identity: project palette (MathBits / brand) — consistent materials across shots.

Details: [reference.md](reference.md).

### Visual identity

Keep a short style bible per series: palette tokens, grid/floor language, type on boards vs in-world labels, fog density, camera ease curves. Reuse `parsePalette` / brand colors when in MathBits. Do not restyle each episode from scratch.

### Performance

- Prefer `renderScale` &lt; 1 + lanczos for previews; full res for finals when budget allows (`DEFAULT_RENDER_SCALE` in `proceduralShot.ts`).
- Cap shot duration; cache procedural clips via shotRenderer hash.
- Avoid per-frame mesh rebuilds — animate transforms/emissive on stable topology.
- Profile raster vs encode time; report both.

## Output package

1. **Visual concept**  
2. **3D scene layout** (world diagram + units)  
3. **Models and materials**  
4. **Lighting setup**  
5. **Camera choreography** (keyframes ↔ teaching beats)  
6. **Animation timeline**  
7. **Particle effects** (data-driven notes)  
8. **Reusable scene or source code** (`VirtualWorld` / procedural builders)  
9. **Optimized render settings**  
10. **Final video** (path + `motionClass`)  

## Tests / checks

```powershell
npx tsx --test src/direction/shotRenderer.test.ts
npx tsx --test src/virtualProduction/virtualProduction.test.ts
```

Assert `productionMode: "procedural_3d"` ⇒ `motionClass: "true_3d"`. Never weaken labels to call 2D/2.5D true 3D.

## Additional resources

- Engines, camera grammar, NN scene fixture, identity tokens: [reference.md](reference.md)
