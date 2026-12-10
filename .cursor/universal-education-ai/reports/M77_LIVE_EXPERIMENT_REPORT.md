# M7.7 Live Validation Experiment Report (8 Topics · 17 Variants · 4 Real MP4s)

**Execution Script:** `C:/Project/video/server/scripts/m77-live-experiments.mts`  
**Evidence JSON:** `C:/Project/video/server/data/m77_live_experiments_evidence.json`  
**Output Directory:** `C:/Project/video/server/outputs/m77_experiments/`

## 1. All 8 Live Experiments Summary

| Exp | Topic | Variants Compared | Validation Status | Eval (`PASS/16`) | Bound Real Computation | Real MP4 Output |
|---|---|---|---|---|---|---|
| **A** | **Fourier Series** | 3 (`Mathematical Discovery`, `Visual Mystery`, `Scientific Documentary`) | `VALIDATED` | `16/16` | `deterministic_fourier_partial_sum_evaluator` | `fourier_series.mp4` (`3,287,336 B`) |
| **B** | **Spacetime Curvature** | 2 (`Investigation & Analogy Limits`, `Cinematic Science Documentary`) | `VALIDATED` | `15/16` (`1 N/A`) | Conceptual (no GR tensor sim) | `spacetime_curvature.mp4` (`3,439,344 B`) |
| **C** | **Photosynthesis** | 2 (`Journey Through Chloroplast`, `Mechanism-First Explainer`) | `VALIDATED` | `15/16` (`1 N/A`) | Conceptual biological journey | Script/Storyboard only |
| **D** | **Neural Network Backpropagation** | 2 (`Failure->Debugging->Learning`, `Technical Deep Dive`) | `VALIDATED` | `16/16` | `deterministic_backprop_with_central_fd_check` | `neural_learning.mp4` (`2,681,449 B`) |
| **E** | **Molecular Orbitals** | 2 (`Conceptual Quantum Mystery`, `Bonding vs Antibonding`) | `VALIDATED` | `15/16` (`1 N/A`) | Conceptual 2D LCAO schematic | Script/Storyboard only |
| **F** | **Evolution** | 2 (`Observation, Inference & Timescale`, `Myth vs Evidence Documentary`) | `VALIDATED` | `15/16` (`1 N/A`) | Conceptual (obs vs inference) | Script/Storyboard only |
| **G** | **Electromagnetic Induction** | 2 (`Prediction->RK4 Simulation->Verification`, `Observation->Law->Consequence`) | `VALIDATED` | `16/16` | `m76/numericalMethods.ts:stepFixedOde(RK4)` | `electromagnetic_induction.mp4` (`2,911,251 B`) |
| **H** | **Merge Sort** | 2 (`Problem->Mechanism->Solution`, `Simple to Complex Recursion`) | `VALIDATED` | `16/16` | `deterministic_merge_sort_trace` | Script/Storyboard only |

## 2. Verified Real MP4 Artifacts (FFprobe + SHA256 + M6.4 Artifact IDs)

| Exp | MP4 File (`outputs/m77_experiments/...`) | Size | FFprobe (`w×h codec dur fps bitrate`) | Sync | SHA256 (prefix) | M6.4 Artifact ID |
|---|---|---|---|---|---|---|
| **A** | `a_fourier_series/fourier_series.mp4` | `3,287,336 B` | `1080×1920 h264 15.0s 30fps 1753 kbps` | `PASS` | `ab0db1ad407b20dc...` | `uart-1796863812291-0ef899ce` |
| **B** | `b_spacetime_curvature/spacetime_curvature.mp4` | `3,439,344 B` | `1080×1920 h264 15.0s 30fps 1834 kbps` | `PASS` | `2a51c9b34ac2b6d5...` | `uart-1796863818959-1ed702f4` |
| **D** | `d_neural_backpropagation/neural_learning.mp4` | `2,681,449 B` | `1080×1920 h264 15.0s 30fps 1430 kbps` | `PASS` | `44a3077c59dbf44b...` | `uart-1796863824471-60842e1f` |
| **G** | `g_electromagnetic_induction/electromagnetic_induction.mp4` | `2,911,251 B` | `1080×1920 h264 15.0s 30fps 1553 kbps` | `PASS` | `687fa31e4edc61f8...` | `uart-1796863830635-24df454b` |

*(Representative PNG frames for Experiments A, D, and G were directly inspected visually via the Read tool: crisp typography, zero HUD overlap, and explicit on-screen scientific limitation footers.)*
