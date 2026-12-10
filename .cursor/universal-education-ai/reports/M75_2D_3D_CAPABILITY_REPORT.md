# M7.5 2D & 3D Capability Classification Report

**Source:** `C:/Project/video/server/src/m75/capabilitiesAndResources.ts`, `representationAndComposition.ts`, `server/src/m44/engine3d.ts`

## Honest 4-Category 3D Classification

Every scene carries an explicit `M75Render3DClassification`:
- `TRUE_3D_RENDER` — M4.4 pure-TS CPU Z-buffer triangle rasterizer (`engine3d.ts`: 4x4 matrices, perspective/ortho projection, Lambert/Blinn-Phong shading, planar shadows). Used for 6 of 8 Phase Q experiments (Fourier, Spacetime, Photosynthesis, Backpropagation, Projectile Motion, EM Induction).
- `PURE_2D` — M4.4 2D RGBA + SVG analytical engine (`engine2d.ts`). Used for Molecular Orbitals and Merge Sort where 2D clarity outperforms 3D.
- `2.5D_LAYERED_COMPOSITION` / `2D_RENDERED_3D_STYLE` / `STATIC_3D_ASSET` — supported in schema and never mislabeled as `TRUE_3D_RENDER`.

## GPU 3D Blocker Documented Honestly

Although host has `NVIDIA GeForce GTX 1660 (6144 MiB VRAM)`, **GPU WebGL / Three.js / Blender / Playwright are NOT installed** (`gpu_webgl_3d_available: false`, `gpu_used: false`). M7.5 executes true 3D via M4.4 CPU software rasterization and falls back cleanly to `PURE_2D` under low-RAM constraints (`m75.test.ts` test #3).
