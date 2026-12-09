# M4.4 Live Video Production Experiments Report

**Date:** 2026-12-09  
**Runner Script:** `C:/Project/video/server/scripts/m44-live-experiments.mts`  
**Output Directory:** `C:/Project/video/server/outputs/m44/`  
**Summary JSON:** `C:/Project/video/server/outputs/m44/m44_live_summary.json`

All three MP4s were freshly generated through the new **M4.4 Universal Cinematic Visual & Motion Engine** (`cpu_software_2d_3d_rgba_ffmpeg` — genuinely distinct from legacy M4.2 `domainLavfi`), integrated end-to-end inside M4.3's 16-stage pipeline with Edge-TTS Vietnamese narration (`vi-VN-HoaiMyNeural`), local background music mixing, ASS bottom subtitles, M3 Knowledge traceability, and SHA256 verification.

## Experiment A — Mathematics: Quadratic Function (`y = x² - 2x - 3`)
- **Job ID:** `m43-1796817329893-521bc5` (`COMPLETED`)
- **Rendering Path:** M4.4 2D Motion Graphics Engine (Euclidean Blueprint theme · coordinate plane · animated parabola draw-on · moving point `P(x,y)` · vertex `I(1,-4)` · roots `x₁=-1, x₂=3` · live rotating tangent line `y'=2x-2` · negative region area shading · 7-beat camera zoom/pan)
- **MP4 Path:** `C:\Project\video\server\outputs\m44\m43-1796817329893-521bc5\final.mp4`
- **SHA256:** `5a170f5676b58e0c3289546d67d377cc8f2e23d22893974a3d53ba190d6bc95d`
- **Size:** `6,048,675 bytes` (`5.77 MiB`)
- **FFprobe:** `1080×1920`, `30 fps`, `h264`, `1560 frames`, `52.00 s`, `aac 48000 Hz`, `931 kbps`, AV skew `0.00 s`
- **Render Metrics:** `1,248` rendered frames, `0` dropped, `55.50 render FPS`, `22.49 s` render time, `136 MB` peak RAM, `gpuUsed: false`
- **Automated QC:** `WARNING` (`0` failures; `1` warning: `video_freeze_segments: freezedetect(d=2.0s) segments=6` under unweakened M4.1.1 threshold); `overallVerdict: NOT_VERIFIED` (6 human checks)
- **Visual Frame Verified:** `C:\Project\video\server\outputs\m44\_inspect_v2\math_v2.png`

## Experiment B — Physics: Projectile Motion (3D Spatial Arena)
- **Job ID:** `m43-1796817370836-16a091` (`COMPLETED`)
- **Rendering Path:** M4.4 Headless 3D Software Scene Engine (`projectile-3d`, 21 3D objects, perspective camera orbit/tracking, Z-buffered Lambert/Blinn-Phong lighting, planar ground shadow, 3D trajectory tube, 3D velocity component arrows `v`/`vx`/`vy` + gravity `g`, vacuum assumptions disclosed)
- **MP4 Path:** `C:\Project\video\server\outputs\m44\m43-1796817370836-16a091\final.mp4`
- **SHA256:** `ab6480b4750b87c23947b3ea6e8c55eda7eb05a51240765567960eef1f9ab6ba`
- **Size:** `4,794,082 bytes` (`4.57 MiB`)
- **FFprobe:** `1080×1920`, `30 fps`, `h264`, `1560 frames`, `52.00 s`, `aac 48000 Hz`, `738 kbps`, AV skew `0.00 s`
- **Render Metrics:** `1,248` rendered frames, `0` dropped, `40.37 render FPS`, `30.91 s` render time, `186 MB` peak RAM, `gpuUsed: false`
- **Automated QC:** `WARNING` (`0` failures; `1` warning: `video_freeze_segments: freezedetect(d=2.0s) segments=10`); `overallVerdict: NOT_VERIFIED`
- **Visual Frame Verified:** `C:\Project\video\server\outputs\m44\_inspect_v2\physics_v2.png`

## Experiment C — Biology: DNA Replication (3D Conceptual Double Helix)
- **Job ID:** `m43-1796817420510-9e670e` (`COMPLETED`)
- **Rendering Path:** M4.4 Headless 3D Software Scene Engine (`dna-replication-3d`, 70 3D objects, rotating double helix backbones, yellow Helicase fork unzipping strands, color-coded A-T / C-G base pairing, semi-conservative synthesis of 2 daughter strands, explicit non-MD conceptual simplification disclaimer)
- **MP4 Path:** `C:\Project\video\server\outputs\m44\m43-1796817420510-9e670e\final.mp4`
- **SHA256:** `d2d41e98ea3580fdc0c9e5dd2144f98465114b6d78d40e42f55245b8eacf912b88`
- **Size:** `7,679,958 bytes` (`7.32 MiB`)
- **FFprobe:** `1080×1920`, `30 fps`, `h264`, `1560 frames`, `52.00 s`, `aac 48000 Hz`, `1182 kbps`, AV skew `0.00 s`
- **Render Metrics:** `900` rendered + `348` cached frames, `0` dropped, `61.51 render FPS`, `20.29 s` render time, `200 MB` peak RAM, `gpuUsed: false`
- **Automated QC:** **`PASS`** (`0` warnings, `0` failures); `overallVerdict: NOT_VERIFIED`
- **Visual Frame Verified:** `C:\Project\video\server\outputs\m44\_inspect_v2\biology_v2.png`
