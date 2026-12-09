# M6.7 — Adaptive Selection Engine Report

**Date:** 2026-12-09
**Source:** `C:/Project/video/server/src/m67/templateEngine.ts` (`selectTemplate`)

## 1. 10-Step Selection Pipeline (Never Name-Only)

1. Normalize topic, learning objective, complexity, audience, aspect ratio, duration, and constraints.
2. Call real M4.2 `detectDomain(topic)` to obtain verified domain & concept classification.
3. Extract concept/mechanism keywords beyond surface template names.
4. Determine required visual representation (plot, vector field, pathway diagram, network graph, etc.).
5. Determine scientific validation & disclaimer requirements from domain policy.
6. Inspect actual template `capability_status` and M4.2 plugin availability.
7. Inspect local host resource availability via M6.3 `measureHostResources()`.
8. Score and rank all candidate templates across domain match, exact topic/concept match, M4.2 `conceptId` alignment, keyword overlap, and verified capability status.
9. Classify match tier strictly into `EXACT_MATCH`, `COMPATIBLE_ADAPTATION`, `PARTIAL_SUPPORT`, or `UNSUPPORTED`.
10. Produce human-readable `explanation`, missing capability list, and ranked `alternatives`.

## 2. Verified Live & Test Selection Results

| Input Topic | Selected Template | Version | Match Tier | Capability | Top Alternative |
|---|---|---|---|---|---|
| Mathematics — Fourier series harmonic decomposition | `tpl-math-fourier-signal` | `1.0.0` | `EXACT_MATCH` | `IMPLEMENTED` | `tpl-math-calculus-derivatives` (`COMPATIBLE_ADAPTATION`) |
| Physics — Electromagnetic induction Faraday law and Lenz law | `tpl-phys-electromagnetism` | `1.0.0` | `EXACT_MATCH` | `IMPLEMENTED` | `tpl-math-proof-explainer` (`PARTIAL_SUPPORT`) / `tpl-phys-classical-mechanics` (`COMPATIBLE_ADAPTATION`) |
| Biology — Photosynthesis light reactions and Calvin cycle | `tpl-bio-photosynthesis` | `1.0.0` | `EXACT_MATCH` | `IMPLEMENTED` | `tpl-bio-ecosystems` (`PARTIAL_SUPPORT`) / `tpl-bio-protein-synthesis` (`COMPATIBLE_ADAPTATION`) |
| Computer Science — Neural network backpropagation chain rule gradients | `tpl-cs-neural-networks` | `1.0.0` | `EXACT_MATCH` | `IMPLEMENTED` | `tpl-math-calculus-derivatives` (`PARTIAL_SUPPORT`) / `tpl-cs-computer-networks` (`PARTIAL_SUPPORT`) |
| Supply and demand equilibrium elasticity (`domain_hint: economics`) | `tpl-econ-supply-demand` | `1.0.0` | `UNSUPPORTED` | `UNSUPPORTED` | `executable: false`, explicit missing capability list |
