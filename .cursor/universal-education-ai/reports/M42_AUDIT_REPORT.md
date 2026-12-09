# M4.2 Audit Report — Universal Domain Visualization Engine

**Date:** 2026-12-09  
**Mode:** Audit first (no implementation in this document)  
**Scope:** `C:/Project/.cursor/universal-education-ai` + `C:/Project/video`  
**Stop boundary:** M4.2 only (no M4.3 / M5)

## Verdict

Video visualization today is **algorithm / discrete-CS board–centric and functional**. A reusable **f(t) → lavfi PNG → MP4** spine exists (`VizFrame`, `vizFrameAt`, `renderAlgorithmClipMp4`, M4.1 compose). **Natural-science domain producers (math functions, projectile physics, bio/chem, astronomy) are ABSENT** as MP4 engines. UEAI ontology lists 20 domains but is **not wired** into MathBits rendering.

## A. What already exists (FUNCTIONAL)

| Asset | Path | Notes |
|-------|------|-------|
| Algorithm boards (14 kinds) | `video/server/src/direction/algorithmViz.ts` | Detect → frames → lavfi → MP4 |
| Simulation engine | `video/server/src/layers/simulationEngine/sims.ts` | Deterministic CS sims |
| Engines merge/bubble/binary | `video/server/src/knowledge/algorithms/*` | Real step events |
| Educational clip encode | `renderAlgorithmClipMp4` | Silent board MP4 |
| M4.1 vertical producer | `scripts/m41-bfs-dfs-vertical.mts` | Voice + SRT + QC |
| Encode profiles / QC | `src/rendering/encodeProfiles.ts`, `m41QualityGate.ts`, `m41Subtitles.ts` | M4.1 / M4.1.1 |
| UEAI M1–M3 | `universal-education-ai/src/` | Registry, orchestrator, KnowledgeService |
| Ontology seed (20 domains) | `src/knowledge/ontology/ontology.ts` | Metadata only for video |

## B. Placeholders / ABSENT

| Claimed area | Reality |
|--------------|---------|
| Universal domain viz | ABSENT as product |
| Math function graphs / derivatives / integrals | ABSENT (only GD / Big-O CS boards) |
| Physics projectile / waves / circuits | ABSENT (`simulationCapable: false` taxonomy copy) |
| Biology / chemistry producers | ABSENT |
| Astronomy orbit producer | ABSENT |
| Scientific simulation kernel | Inventory status **E** (empty) |
| KnowledgeService → video bridge | ABSENT (no imports under `video/server`) |

## C. Reuse (do not rewrite)

1. `renderAlgorithmClipMp4` PNG-sequence + FFmpeg pattern (or thin twin for domain frames).  
2. `encodeProfiles` / `m41QualityGate` / `m41Subtitles` / edge-tts path from M4.1.  
3. `VizFrame` interpolation ideas — **do not force science frames into CS `array` layouts**.  
4. Skills contracts unchanged; host Tasks remain host-mediated.

## D. Must add (M4.2)

1. Domain registry + plugin contract with honest `IMPLEMENTED | PARTIAL | EXPERIMENTAL | UNSUPPORTED`.  
2. Parallel module (recommended): `video/server/src/domains/**` — avoid growing `algorithmViz.ts` monolith.  
3. Real producers: mathematics (quadratic), physics (projectile), biology or chemistry (≥1 each), astronomy (≥1), computer_science (≥1 beyond existing algo wrap).  
4. State-driven timeline + domain validators.  
5. Visual primitives (plane, vectors, curves, particles, labels).  
6. Live MP4 experiments A/B/C + reports.

## E. Risks of modifying existing modules

| Risk | Mitigation |
|------|------------|
| Break `detectAlgorithmVizKind` order | Do **not** fold natural-science detect into algo detector; separate domain router |
| `algorithmViz.test.ts` / `sims.test.ts` / M4.1.1 regressions | Leave algo path untouched; additive imports only |
| Free-produce 20–25s clamp | Educational producers call explicit `durationSec` like M4.1 |
| Claiming universal coverage | Capability matrix must mark unsupported domains |

## F. M4.1.1 debt (must stay visible — not PASS)

- Video bitrate ≪ 2.5 Mbps ABR target.  
- freezedetect long static intervals.  
- Narration/visual sync needs human review.  
- Voice pronunciation NOT_VERIFIED.  
- Pre-existing unrelated `tsc` errors (content/shotRenderer/freeLivePipeline/freePipeline tests).

## G. Implementation order (post-audit)

1. Domain types + registry + tests  
2. Primitives + math / physics / bio|chem / astro / CS plugins  
3. Domain clip encoder + live producer script  
4. Focused + full suite + live MP4s + reports  

**Audit complete. Implementation may begin.**
