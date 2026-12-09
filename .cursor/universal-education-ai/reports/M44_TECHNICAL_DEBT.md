# M4.4 Technical Debt Register

**Date:** 2026-12-09

| ID | Area | Severity | Description | Recommended Follow-up (Post-M4.4) |
|---|---|---|---|---|
| TD-M44-01 | 3D Shading & Materials | Medium | `engine3d.ts` uses CPU flat-triangle Lambert + Blinn-Phong shading without UV texture mapping, normal interpolation (Phong per-pixel), or PBR/shadow maps. | Add optional Gouraud/barycentric normal interpolation or opt-in WebGL/headless-Chromium backend only when photorealism is needed. |
| TD-M44-02 | `freezedetect` Sensitivity on Sparse 2D/3D Dark Boards | Low | Under strict M4.1.1 `freezedetect(n=0.003, d=2.0s)` (kept unweakened), Mathematics (6 segments) and Physics (10 segments) trigger warnings when large dark HUD margins surround localized motion, while Biology (large rotating 3D helix) gets 0 freeze segments. | Increase active stage fill ratio and subtle continuous background motion cues rather than weakening `freezedetect`. |
| TD-M44-03 | Render Scale Default (`0.5` → Lanczos `1.0`) | Low | Live 3D/2D software rasterizer defaults to `renderScale=0.5` (540×960 upscaled via Lanczos to 1080×1920) with native 1080×1920 TrueType HUD overlays to keep CPU render time at ~20–31s/video. | Add optional worker-thread tile/frame parallelism to run `renderScale=1.0` (native 1080×1920) at >=30 render FPS. |
| TD-M44-04 | Generic M4.2 Adapter Richness | Medium | Specialized rich M4.4 scenes are implemented for `mathematics/quadratic_function`, `physics/projectile_motion`, and `biology/dna_replication`; Chemistry, Astronomy, CS, and Algorithms currently route through `buildGenericDomainScene`. | Author dedicated M4.4 2D/3D builders for Chemistry (3D H2O/bonds), Astronomy (3D planetary orbits), and CS (memory/pipeline). |
| TD-M44-05 | GPU Acceleration (`nvenc` / WebGL) | Low | GTX 1660 + `h264_nvenc` detected on host, but M4.4 runs CPU `libx264` + CPU rasterizer for strict determinism (`gpuUsed: false`). | Add opt-in hardware encoder profile only after deterministic cross-GPU QC parity testing. |
| TD-M44-06 | Unsupported Domains | Info | `engineering`, `geography`, and `economics` remain `UNSUPPORTED` in M4.2/M4.3 and are honestly rejected rather than fabricated. | Implement verified DomainPlugins before building M4.4 scenes for these domains. |
