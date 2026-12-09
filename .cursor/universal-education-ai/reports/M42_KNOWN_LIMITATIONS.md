# M4.2 Known Limitations

## Architecture

1. Domain engine is **parallel** to AlgorithmViz — free-produce Create UX still algorithm/music_only by default.  
2. UEAI M3 `KnowledgeService` is **not** wired into MathBits domain rendering.  
3. Lavfi boards use drawbox polylines — not GPU/3D; curves are sampled dots/segments.  
4. Header status + legend can overlap on dense frames (math/physics) — typography debt.

## Domain coverage (honest)

- **Not universal:** engineering, geography, economics = UNSUPPORTED.  
- Many concepts EXPERIMENTAL/UNSUPPORTED inside PARTIAL domains (waves, circuits, galaxy, Dijkstra, …).  
- Biology DNA / Chemistry H₂O are **conceptual** models — not molecular dynamics.  
- Astronomy orbit is **circular teaching** — not full Kepler ellipses / real AU scale.  
- Physics projectile is **vacuum idealization**.

## Media / QC (includes M4.1.1 debt)

- Live A/B/C container bitrate ~227–252 kbps ≪ 2.5 Mbps target.  
- freezedetect still reports long static intervals on educational boards.  
- Voice pronunciation and fine narration↔board sync = NOT_VERIFIED.  
- Live duration landed at **45s** (band minimum) when voice was shorter than 55s target.

## TypeScript

Pre-existing errors outside `src/domains/` remain (content / shotRenderer / freeLivePipeline / freePipeline tests). Domains package typechecks clean.

## Out of scope / STOP

No M4.3, M5, deploy, publish, or git push in this milestone.
