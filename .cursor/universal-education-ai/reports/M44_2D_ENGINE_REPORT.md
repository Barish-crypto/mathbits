# M4.4 2D Motion Graphics Engine Report

**Source Paths:** `C:/Project/video/server/src/m44/engine2d.ts`, `C:/Project/video/server/src/m44/designSystem.ts`, `C:/Project/video/server/src/m44/cameraDirector.ts`  
**Status:** **IMPLEMENTED**

## 1. Reusable 2D Primitives (`M44Primitive2DKind`)
Implemented in both RGBA framebuffer rasterization (`CanvasBuffer` / `render2DNodesToBuffer`) and SVG 1.1 export (`renderSceneToSvg`):
- Shapes: `rect`, `rounded_rect`, `panel`, `circle`, `ellipse`
- Lines & curves: `line` (solid/dashed), `arrow`, `polyline`, `curve` (with glow & draw-on), `bezier` (cubic Bezier sampling `sampleCubicBezier`), `area_fill`
- Scientific/educational widgets: `grid`, `axes` (arrows + tick marks), `flowchart_node`, `label`, `equation`, `icon`, `particle_emitter` (deterministic seeded sparks), `progress_bar`, `timeline_bar`, `bar_chart`

## 2. Animation Capabilities
- **Draw-on** (`drawProgress` 0→1 on polylines, curves, arrows, area fills, bars)
- **Fade-in / fade-out** (`opacity` tracks & segment `transitionAlpha`)
- **Move, Scale, Rotate** (hierarchical 2D transforms + keyframes + 9 easing curves)
- **Follow path** (`pathProgress` + `samplePolylineAt`)
- **Highlight & Reveal** (`highlight` intensity + `activeWindow`)
- **Camera pan / zoom / focus** (`camera2D` applied to stage layers `< 80`, HUD layers `>= 80` stay screen-locked)
- **Morphing**: **PARTIAL** — parametric curve/shape morphing is supported via dynamic per-frame geometry updates (`evaluateDynamicAt`), while arbitrary SVG path-topology morphing is not implemented.

## 3. Dual Rendering Integration
1. **SVG 1.1 Vector Output**: Deterministic `<svg>` exported for start/mid/end keyframes per scene and SHA256-tracked by `M44AssetManager`.
2. **Continuous RGBA → FFmpeg Integration**: Streams 24–30 FPS RGBA frames directly to FFmpeg `rawvideo` pipe with native 1080×1920 TrueType Segoe UI text & equation overlays (`expansion=none`).

## 4. Visual Design System
- Aspect ratios supported: `vertical_9x16` (`1080×1920`), `landscape_16x9` (`1920×1080`), `square_1x1` (`1080×1080`).
- 10 domain-aware visual themes (`M44_DOMAIN_THEMES`) — all verified `>= 7.0:1` WCAG primary text contrast (`Euclidean Blueprint` 17.06:1, `Orbital Mechanics Lab` 16.89:1, `Molecular Bio-Fluorescence` 16.17:1).
- Automated safe-zone containment & bounding-box collision checks prevent text overlap and subtitle collision.
