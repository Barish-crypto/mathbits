# M4.4 Architecture Report — Universal Cinematic Visual & Motion Engine

**Date:** 2026-12-09  
**Package Path:** `C:/Project/video/server/src/m44/`  
**M4.3 Integration:** `C:/Project/video/server/src/m43/` (`config.renderEngine = "m44_cinematic"`)

## 1. Layered System Architecture

```
M4.2 DomainPlugin (DomainModel + DomainState[])
        │  authoritative scientific truth
        ▼
[scientificMotion.ts]  ──►  [cameraDirector.ts] (7-beat storytelling + shot selection)
        │  emits M44DynamicSceneSpec (M44SceneGraph + optional M44Scene3D)
        ▼
[sceneGraph.ts]  ──►  validateSceneGraph() + deterministic evaluateSceneAt(tSec)
        │
        ├──► [engine2d.ts]  RGBA 2D rasterizer + deterministic SVG 1.1 exporter
        ├──► [engine3d.ts]  Headless 3D Z-buffer perspective/ortho mesh renderer
        ├──► [designSystem.ts]  Domain themes, 9:16/16:9/1:1 safe zones, WCAG contrast
        └──► [assetManager.ts]  Stable IDs, SHA256, non-destructive versioning, invalidation
        │
        ▼
[renderer.ts]  Streaming RGBA rawvideo → FFmpeg stdin + Lanczos + native TrueType HUD
        │
        ▼
[qualityIntegration.ts]  M4.4 visual & scientific sync QC merged into M4.3 / M4.1.1 gates
```

## 2. Source Inventory

| File | Responsibility | Status |
|---|---|---|
| `server/src/m44/types.ts` | All typed M4.4 contracts | IMPLEMENTED |
| `server/src/m44/designSystem.ts` | Design tokens, aspect ratios, safe zones, domain themes, WCAG contrast, collision check | IMPLEMENTED |
| `server/src/m44/sceneGraph.ts` | Scene Graph validator, easing, keyframe interpolation, path following, hierarchy evaluator | IMPLEMENTED |
| `server/src/m44/cameraDirector.ts` | 7-beat educational storytelling, shot/camera composition selector, safe camera tracks | IMPLEMENTED |
| `server/src/m44/engine2d.ts` | Anti-aliased RGBA 2D primitive rasterizer + deterministic SVG 1.1 exporter | IMPLEMENTED |
| `server/src/m44/engine3d.ts` | Pure-TS 4×4 matrix 3D software engine, 8+ mesh builders, Z-buffer, Lambert/Blinn-Phong, planar shadows | IMPLEMENTED (software 3D; non-PBR) |
| `server/src/m44/scientificMotion.ts` | M4.2 DomainPlugin → M4.4 2D/3D dynamic scene builders + `verifyScientificMotionSync` | IMPLEMENTED |
| `server/src/m44/assetManager.ts` | SHA256 versioned asset store, dependency invalidation, integrity audit, temp cleanup | IMPLEMENTED |
| `server/src/m44/renderer.ts` | Streaming `rawvideo` FFmpeg pipe, frame caching, parallel queue, cancel/resume, real metrics | IMPLEMENTED |
| `server/src/m44/qualityIntegration.ts` | Automated visual/safe-zone/contrast/clipping/scientific-sync QC + human `NOT_VERIFIED` | IMPLEMENTED |
| `server/src/m44/m44.test.ts` | Comprehensive unit, determinism, 3D, rendering, cancel/resume & M4.3 integration tests | IMPLEMENTED |
| `server/src/m44/index.ts` | Module barrel export | IMPLEMENTED |

## 3. Compatibility & Non-Destructive Preservation
- M1–M4.2 untouched.
- M4.3 default `renderEngine` stays `"m42_lavfi"` for zero regression; passing `renderEngine: "m44_cinematic"` upgrades stage `animation_simulation` & `automated_qc` seamlessly while preserving M3 Knowledge, TTS, ASS subtitles, SQLite checkpoints, and SHA256 packaging.
