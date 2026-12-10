# M7.5 Actual Runtime Visual Capability Inventory

**Probed Live on Host:** `win32 x64` (2026-12-10) — zero package-file assumptions.

| Capability | Measured Runtime Status | Actual Measured Value / Evidence |
|---|---|---|
| **FFmpeg** | AVAILABLE | `ffmpeg version 9.1-full_build-www.gyan.dev` (libx264, h264_nvenc, libvpx, aac, libfreetype, libass, cairo) |
| **FFprobe** | AVAILABLE | `ffprobe version 9.1-full_build-www.gyan.dev` |
| **Node.js** | AVAILABLE | `v24.22.1` |
| **CPU** | AVAILABLE | `28` logical processors |
| **System RAM** | AVAILABLE | `68,547,887,104 bytes` (~63.8 GiB) |
| **Disk Free (`C:`)** | AVAILABLE | `654,959,161,344 bytes` (~610 GiB free) |
| **GPU Hardware** | DETECTED | `NVIDIA GeForce GTX 1660`, `6144 MiB` total VRAM (`4206 MiB` free), driver `617.42` |
| **GPU 3D Renderer (WebGL/WebGPU/Three.js/Blender)** | **UNSUPPORTED / NOT INSTALLED** | `three` not installed; `blender` not installed; `playwright` / `moderngl` / `pyvista` / `vtk` / `manim` not installed |
| **CPU True 3D Software Rasterizer** | **IMPLEMENTED (M4.4 `engine3d.ts`)** | Pure-TS 4x4 matrices, perspective/ortho cameras, Z-buffer, Lambert/Blinn-Phong shading, planar ground shadows |
| **2D RGBA + SVG Renderer** | **IMPLEMENTED (M4.4 `engine2d.ts`)** | Pure-TS `CanvasBuffer` + deterministic SVG keyframe export |
| **Python Runtime & Libs** | PARTIAL | `Python 3.13.14` (`numpy=True`, `PIL=True`; `matplotlib=False`, `scipy=False`, `cairo=False`, `manim=False`, `cv2=False`) |
| **TrueType Fonts** | AVAILABLE | `150` `.ttf` fonts in `C:\Windows\Fonts` (`segoeui.ttf`, `segoeuib.ttf`, `arial.ttf` verified) |
| **Paid Image / Video Gen APIs** | NOT REQUIRED / UNUSED | Free/local-first strictly enforced |

## Honest 3D Classification Policy

- M4.4 `engine3d.ts` Z-buffered perspective 3D scenes are classified as **`TRUE_3D_RENDER`** with explicit honesty note: *"CPU software triangle rasterizer (Z-buffer, Lambert/Blinn-Phong, planar shadows) — non-PBR, no GPU WebGL/raytracing."*
- Layered 2D projections / isometric cards are classified as **`2.5D_LAYERED_COMPOSITION`** or **`2D_RENDERED_3D_STYLE`** — NEVER mislabeled as `TRUE_3D_RENDER`.
