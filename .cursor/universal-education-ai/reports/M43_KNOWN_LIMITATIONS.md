# M4.3 Known Limitations & Remaining Debt

Date: 2026-12-09

## 1. Media & QC Debt (Preserved Honestly, Not Hidden)
1. **Low actual video bitrate on flat educational boards**: Live Experiments A/B/C encoded cleanly at CRF 18 `1080x1920@30fps` yet compressed to **283–299 kbps** (below the 350 kbps M4.1.1 soft floor). Surfacing as explicit QC `WARNING`.
2. **Freeze detection warnings**: Even with a continuous progress scrubber bar, holding each discrete M4.2 state for ~3.25s triggers 4–6 `freezedetect(d=2.0s)` warnings per 52s video. Higher intermediate interpolation density (more state keyframes) would reduce freeze warnings in a future milestone.
3. **Human review remains `NOT_VERIFIED`**: Automated checks cannot verify Vietnamese TTS voice naturalness, mathematical pronunciation accuracy, visual aesthetic polish, or learner comprehension. All 4 remain explicitly `NOT_VERIFIED`.

## 2. Scientific & Knowledge Engine Limitations
4. **Offline free-only source consultation**: Local mathematical/computational invariant verification is marked `consulted: true`; external textbooks/papers are NOT fetched automatically in offline free mode and remain explicitly `consulted: false` (zero fabricated DOIs or citations).
5. **Idealized domain models**: `projectile_motion` (vacuum, no air drag), `dna_replication` (schematic conceptual model), `h2o_structure`, `circular_orbit` remain idealized models whose assumptions are explicitly disclosed in claims and scripts.

## 3. Domain Coverage Limitations
6. **Not universally covering all topics**: `engineering`, `geography`, and `economics` remain **`UNSUPPORTED`** (returning structured unsupported results). The 7 active domains are **`PARTIAL`** overall, supporting only their listed implemented concepts.
7. **Legacy free-produce Create path**: Remains preserved and independent from `/m43` so existing MathBits workflows are never broken.

## 4. Scope Boundary (STOP)
- M4.3 implementation, verification, live experiments, and reports are complete.
- **STOP**: M4.4 and M5 are NOT started. No deployment, no publishing, no Git push performed.
