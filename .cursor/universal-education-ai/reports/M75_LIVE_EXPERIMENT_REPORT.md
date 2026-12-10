# M7.5 Live Visual Experiment Report (8 / 8 Real MP4 Artifacts)

**Execution Script:** `C:/Project/video/server/scripts/m75-live-experiments.mts`  
**Evidence JSON:** `C:/Project/video/server/data/m75_live_experiments_evidence.json`  
**Renderer Reused:** Existing M4.4 `renderM44SceneToMp4` (`cpu_software_2d_3d_rgba_ffmpeg`, `libx264`, `1080x1920`, `30 fps`, `yuv420p`)

## All 8 Experiments Rendered, Probed (`ffprobe`), Hashed (`SHA256`) & Frame-Inspected

| Key | Topic | Representation | 3D Class | M4.4 Builder | MP4 Size | FFprobe (`w×h codec dur fps`) | Sync | SHA256 (prefix) | M6.4 MP4 Artifact |
|---|---|---|---|---|---|---|---|---|---|
| **Q-A** | **Fourier Series** | `MATHEMATICAL_PLOT` | `TRUE_3D_RENDER` | `m44_fourier_series_3d` | `3,053,710 B` | `1080×1920 h264 15s 30fps (1629 kbps)` | `PASS (15/15)` | `4637cc3cf47dded7...` | `uart-1796861367379-6965f9e0` |
| **Q-B** | **Spacetime Curvature** | `SPATIAL_VISUALIZATION` | `TRUE_3D_RENDER` | `m44_spacetime_curvature_3d` | `3,287,853 B` | `1080×1920 h264 15s 30fps (1754 kbps)` | `PASS (15/15)` | `bc62ebaf9ddb148f...` | `uart-1796861373292-3685abf2` |
| **Q-C** | **Photosynthesis** | `BIOLOGICAL_STRUCTURE` | `TRUE_3D_RENDER` | `m44_photosynthesis_3d` | `3,013,858 B` | `1080×1920 h264 15s 30fps (1607 kbps)` | `PASS (15/15)` | `a8370f433353487a...` | `uart-1796861378497-fd6cc9cc` |
| **Q-D** | **Neural Backpropagation** | `ALGORITHM_SIMULATION` | `TRUE_3D_RENDER` | `m44_neural_backprop_3d` | `2,597,007 B` | `1080×1920 h264 15s 30fps (1385 kbps)` | `PASS (15/15)` | `59862f06411bbe1c...` | `uart-1796861383027-1822ff93` |
| **Q-E** | **Molecular Orbitals** | `MOLECULAR_MODEL` | `PURE_2D` | `m44_molecular_orbitals_2d` | `3,045,833 B` | `1080×1920 h264 15s 30fps (1624 kbps)` | `PASS (15/15)` | `323b5d8794181489...` | `uart-1796861388431-ce77cc98` |
| **Q-F** | **Projectile Motion** | `PHYSICAL_SIMULATION` | `TRUE_3D_RENDER` | `m44_projectile_motion_3d` | `2,665,696 B` | `1080×1920 h264 15s 30fps (1422 kbps)` | `PASS (15/15)` | `b54cb2eb43cd8953...` | `uart-1796861393886-d257bff8` |
| **Q-G** | **Merge Sort** | `ALGORITHM_SIMULATION` | `PURE_2D` | `m44_merge_sort_2d` | `1,833,625 B` | `1080×1920 h264 15s 30fps (978 kbps)` | `PASS (15/15)` | `b54c8e759bc4e965...` | `uart-1796861398436-23946e3b` |
| **Q-H** | **Electromagnetic Induction** | `PHYSICAL_SIMULATION` | `TRUE_3D_RENDER` | `m44_em_induction_3d` | `2,703,859 B` | `1080×1920 h264 15s 30fps (1442 kbps)` | `PASS (15/15)` | `e767b69d594be1cf...` | `uart-1796861403252-c49c99b1` |

## Frame Visual Inspection Summary (All 8 Mid-Frames Directly Inspected)

- **3+ Genuinely Distinct Visual Approaches Verified:**
  1. True CPU Z-Buffer 3D Spatial Simulations (Q-A, Q-B, Q-C, Q-D, Q-F, Q-H)
  2. 2D Quantum Wavefunction Interference & Nodal-Plane Diagram (Q-E Molecular Orbitals)
  3. 2D Deterministic Algorithm Recursion Tree & Bar State Board (Q-G Merge Sort)
- Every inspected PNG frame (`outputs/m75_experiments/*/*_frame_mid.png`) exhibits clean typography, zero HUD/subtitle overlap, intact visual hierarchy, and an explicit on-screen scientific limitation strip.
- Peak measured RAM across all 8 renders: `202–353 MB`; render speed: `34.5–47.6 fps`; `gpu_used: false`.
- Full SHA256 hashes, SVG paths, PNG paths, and FFprobe payloads are recorded in `server/data/m75_live_experiments_evidence.json`.
