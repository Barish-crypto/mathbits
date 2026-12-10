# M7.5 Gap Analysis

| Requirement Area | Current State (M4.4 / M4.5 / M7.4) | Gap to Close in M7.5 |
|---|---|---|
| **Executable `VisualDirectionPlan`** | M4.5 `M45VisualStrategyPlan` only has 1 high-level decision per topic; no typed camera/lighting/color/motion/asset/accessibility/resource contract | Implement full `m7.5.v1` `VisualDirectionPlan` with every decision justified, versioned, and M4-executable |
| **22-Representation Selector** | M4.5 has 6 coarse visual methods | Implement full 22-representation selector grounded in real runtime capability probes |
| **Scene Composition & Continuity** | M4.4 has 7 fixed beats | Implement 10 adaptive composition patterns, object identity continuity tracking, and progressive disclosure |
| **Explicit 2D/3D Truthfulness** | M4.4 uses `uses3D: boolean` | Implement explicit 4-category 3D honesty enum (`TRUE_3D_RENDER`, `2D_RENDERED_3D_STYLE`, `2.5D_LAYERED_COMPOSITION`, `STATIC_3D_ASSET`) + 2D fallback |
| **16 Camera Ops & 10 Styles** | M4.4 has 6 camera moves, 7 domain themes | Implement full 16 camera operations, 10 visual styles, 7 lights, 7 materials, legend-bound color semantics |
| **14 Motion Types & Timeline Sync** | M4.4 keyframes only | Implement 14 motion types mapped to exact M4.3 timeline intervals + causality & validation refs |
| **15-Dim Visual Quality & Refinement** | M4.4 QC has 6 basic checks | Implement 15-dimension Visual Quality Evaluator with Scientific/Conceptual hard gate + bounded versioned refinement |
| **Resource-Aware Fallback** | M6.3 has host RAM/CPU lease only | Connect M6.3 real measurements to M7.5 resolution/FPS/3D->2D downgrade logging without changing scientific truth |
| **Phase Q Molecular Orbitals & Merge Sort Renderers** | M4.4 has dedicated builders for 6 of the 8 Phase Q topics; Molecular Orbitals & Merge Sort fall back to generic boxes | Add real dedicated M4.4 visual builders for **Molecular Orbitals** (2D/3D LCAO constructive/destructive orbital overlap + energy diagram) and **Merge Sort** (2D recursive split/merge algorithm state visualization) — using ONLY existing `m44/engine2d.ts` + `m44/engine3d.ts` + `m44/renderer.ts` |
| **Create UI Visual Controls** | Create UI has M7.4 explanation controls only | Add Auto/Custom M7.5 Visual Direction controls + live visual preview panel |
