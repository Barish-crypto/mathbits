# M4.4 Known Limitations & Honest Capability Matrix

**Date:** 2026-12-09

| Capability | Status | Honest Limitation |
|---|---|---|
| Universal Scene Graph (`sceneGraph.ts`) | **IMPLEMENTED** | Typed hierarchy, keyframes, 9 easings, deterministic evaluation |
| 2D Motion Graphics + SVG 1.1 (`engine2d.ts`) | **IMPLEMENTED** | Anti-aliased RGBA + SVG; arbitrary SVG path-topology morphing is **PARTIAL** (parametric updates only) |
| Headless 3D Software Engine (`engine3d.ts`) | **IMPLEMENTED (Educational 3D)** | Perspective/ortho, Z-buffer, Lambert/Blinn-Phong, planar ground shadows, 8+ procedural meshes. **UNSUPPORTED**: PBR textures, GPU WebGL shaders, raytracing, `.glb`/`.obj` import, photorealism |
| Scientific Motion Engine (`scientificMotion.ts`) | **IMPLEMENTED (3 flagship) / PARTIAL (other M4.2)** | Deep specialized M4.4 scenes for Math Quadratic (2D), Physics Projectile (3D), Biology DNA (3D). Chemistry/Astronomy/CS/Algorithms use generic M4.2 2D adapter. Engineering/Geography/Economics are **UNSUPPORTED** |
| Camera & 7-Beat Storytelling (`cameraDirector.ts`) | **IMPLEMENTED** | Wide/medium/close-up/detail/establishing/tracking + pan/tilt/zoom/dolly/orbit; depth-of-field optical blur is **UNSUPPORTED** |
| Visual Design System (`designSystem.ts`) | **IMPLEMENTED** | `9:16`, `16:9`, `1:1`, 10 domain themes, WCAG contrast, safe zones, collision checks |
| Asset & Resource Management (`assetManager.ts`) | **IMPLEMENTED** | Stable IDs, SHA256, non-destructive versioning, invalidation, integrity audit, cleanup |
| Performance & Streaming Renderer (`renderer.ts`) | **IMPLEMENTED** | `rawvideo` pipe, frame caching, cancel/resume, parallel queue. GPU acceleration (`nvenc`/WebGL) is **NOT_VERIFIED / UNUSED** (`gpuUsed: false`) |
| M4.1.1 + M4.3 + M4.4 QC (`qualityIntegration.ts`) | **IMPLEMENTED** | Automated checks pass/warn honestly (`freezedetect` unweakened); human voice, pronunciation, aesthetics, peer review, and educational effectiveness remain **NOT_VERIFIED** |
| Deployment / Publishing / M4.5 / M5 | **OUT OF SCOPE** | Explicitly stopped after M4.4; no deploy, no publish, no Git push |
