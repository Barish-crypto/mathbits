# M7.10 — Live End-to-End Experiment Report (10 Topics, 6 Real FFprobe MP4s)
**Date:** 2026-12-10  
**Evidence JSON:** `C:\Project\video\server\data\m710_live_experiments_evidence.json`  
**Runner:** `C:\Project\video\server\scripts\m710-live-experiments.mts`

## 1. Execution Summary
- **Total Section 20 Topics Executed:** **10 / 10** (`A` through `J`)
- **Real FFprobe-Verified Audio+Video MP4s Rendered:** **6 / 10** (`A`, `C`, `D`, `F`, `H`, `I`) — exceeds minimum requirement of 5 real MP4s.
- **TTS Engine Used Live:** `edge_tts` (`en-US-JennyNeural`, measured EBU R128 loudness `-16.4` to `-16.6 LUFS`, zero clipping).
- **M7.9 Bounded Repair Verified:** **10 / 10** experiments diagnosed and repaired 2 real defects (`MISSING_ESSENTIAL_CAVEAT`, `MISSING_SUMMARY_RECAP`) with `netImprovementVerified: true` and `newDefectCodes: []`.
- **Honest Non-Rendered Reporting:** Experiments `B`, `E`, `G`, `J` ran with `renderRealMp4: false` and explicitly reported `PARTIAL` (never falsely claimed `COMPLETED` without a rendered MP4).
- **Production Memory Recorded:** **10** verified observations (`6 MEASURED_METRIC` + `4 VERIFIED_OBSERVATION`), all `mutatesActiveRules: false`.

## 2. Complete 10-Experiment Evidence Table
| Code | Topic | Mode | Domain | Template | Sim Req | Run Status | Audio LUFS | MP4 Duration / Size | M7.9 Before -> After | Elapsed |
|---|---|---|---|---|---|---|---|---|---|---|
| **A** | Fourier Series | `VISUAL_EXPLORATION` | `mathematics` | `math_derivation_and_wave_viz` | `true` (`PARTIAL`) | `COMPLETED` | `-16.4` | `16.6s` / `454,019 B` | `NEEDS_REVISION` -> `APPROVED_WITH_WARNINGS` | `8,408 ms` |
| **B** | Spacetime Curvature | `DEEP_RESEARCH` | `physics` | `physics_documentary_with_analogy_guards` | `false` | `PARTIAL` | `n/a` | Not rendered | `NEEDS_REVISION` -> `PARTIAL` (HR `PENDING`) | `56 ms` |
| **C** | Photosynthesis | `SCIENTIFIC_DOCUMENTARY` | `biology` | `biology_process_diagram_sequence` | `false` | `COMPLETED` | `-16.6` | `15.6s` / `431,650 B` | `NEEDS_REVISION` -> `APPROVED` | `8,986 ms` |
| **D** | Neural Network Backpropagation | `FULL_AUTONOMOUS` | `ai_ml` | `ai_computational_graph_sim` | `true` (`PARTIAL`) | `COMPLETED` | `-16.4` | `17.3s` / `490,346 B` | `NEEDS_REVISION` -> `APPROVED_WITH_WARNINGS` | `8,793 ms` |
| **E** | Molecular Orbitals | `DEEP_RESEARCH` | `chemistry` | `chemistry_quantum_orbital_explainer` (`no_music`) | `false` | `PARTIAL` | `n/a` | Not rendered | `NEEDS_REVISION` -> `PARTIAL` (HR `PENDING`) | `56 ms` |
| **F** | Electromagnetic Induction | `VISUAL_EXPLORATION` | `physics` | `physics_experiment_and_simulation` | `true` (`PARTIAL`) | `COMPLETED` | `-16.5` | `16.9s` / `480,313 B` | `NEEDS_REVISION` -> `APPROVED_WITH_WARNINGS` | `8,653 ms` |
| **G** | Evolution | `SCIENTIFIC_DOCUMENTARY` | `biology` | `biology_evidence_documentary` | `false` | `PARTIAL` | `n/a` | Not rendered | `NEEDS_REVISION` -> `PARTIAL` | `55 ms` |
| **H** | Merge Sort | `FAST` | `algorithms` | `cs_algorithm_state_visualizer` | `true` (`PARTIAL`) | `COMPLETED` | `-16.5` | `15.1s` / `411,962 B` | `NEEDS_REVISION` -> `APPROVED_WITH_WARNINGS` | `7,241 ms` |
| **I** | Projectile Motion | `STANDARD` | `physics` | `physics_kinematics_trajectory_sim` | `true` (`PARTIAL`) | `COMPLETED` | `-16.4` | `15.7s` / `431,993 B` | `NEEDS_REVISION` -> `APPROVED_WITH_WARNINGS` | `7,781 ms` |
| **J** | Information Theory and Entropy | `FULL_AUTONOMOUS` | `mathematics` | `math_information_theory_explainer` | `false` | `PARTIAL` | `n/a` | Not rendered | `NEEDS_REVISION` -> `PARTIAL` | `55 ms` |

## 3. Verified Real MP4 Artifacts (FFprobe H.264 + AAC, 1280×720)
| Code | Artifact Path | Size (Bytes) | Duration | SHA256 |
|---|---|---|---|---|
| **A** | `video/server/data/m710_live_experiments/A_fourier_series/audio/final_with_audio.mp4` | `454,019` | `16.6s` | `f93da22826e5f9dfe2e50aa958c63b4afab310e658e1c0525ae3c34b302d4067` |
| **C** | `video/server/data/m710_live_experiments/C_photosynthesis/audio/final_with_audio.mp4` | `431,650` | `15.6s` | `2369fa62e75687b85fcde016381175baf043daa22099062588178a7c122cf34b` |
| **D** | `video/server/data/m710_live_experiments/D_neural_network_backpropagation/audio/final_with_audio.mp4` | `490,346` | `17.3s` | `707cc768d42649b16bb8bf684a620cf537378e2ce33d626db3153235cc0434a9` |
| **F** | `video/server/data/m710_live_experiments/F_electromagnetic_induction/audio/final_with_audio.mp4` | `480,313` | `16.9s` | `557f73a86e929762254313f3441973caa4bacc409cba0ef3383c947b89d09ae8` |
| **H** | `video/server/data/m710_live_experiments/H_merge_sort/audio/final_with_audio.mp4` | `411,962` | `15.1s` | `ce932f50276689a847e0564adfc968bfed416ebb8cc7155fab57acca523a182a` |
| **I** | `video/server/data/m710_live_experiments/I_projectile_motion/audio/final_with_audio.mp4` | `431,993` | `15.7s` | `e02cb49fc7d010f04f50994d3fb6d2bc891ad3baad3c17bb8edb8de535b8e407` |
