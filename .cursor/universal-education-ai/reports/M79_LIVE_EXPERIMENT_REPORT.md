# M7.9 Live Experiment Report

**Date:** 2026-12-10  
**Evidence File:** `C:/Project/video/server/data/m79_live_experiments_evidence.json`  
**Summary:** **10/10 experiments verified net improvement (`0` new defects)**; **4/4 real MP4 containers verified end-to-end via FFprobe + M7.8 EBU R128**.

---

## 10 Live Educational Quality Experiments

| Exp | Topic | Before Status | After Status | Defects Detected & Repaired | New Defects | Real MP4 Evaluated (SHA256) |
|---|---|---|---|---|---|---|
| **A** | Fourier Series | `BLOCKED` | `APPROVED` | `MISSING_ESSENTIAL_LEARNING_OBJECTIVE`, `MISSING_ESSENTIAL_CAVEAT`, `MISSING_SUMMARY_RECAP` | 0 | `A_fourier_series/final_with_audio.mp4` (`f8ab6e818323…`) |
| **B** | Spacetime Curvature | `BLOCKED` | `PARTIAL` *(no MP4)* | `MISLEADING_ANALOGY`, `MISSING_ESSENTIAL_CAVEAT`, `UNANSWERED_CENTRAL_QUESTION`, `MISSING_SUMMARY_RECAP` | 0 | Audio-only (honestly `PARTIAL`) |
| **C** | Photosynthesis | `NEEDS_REVISION` | `APPROVED` | `MISSING_ESSENTIAL_CAVEAT`, `SUBTITLE_TOO_SHORT_TO_READ`, `MISSING_SUMMARY_RECAP` | 0 | `C_photosynthesis/final_with_audio.mp4` (`fb3c14353ae7…`) |
| **D** | Neural Network Backpropagation | `NEEDS_REVISION` | `PARTIAL` *(no MP4)* | `NARRATION_TOO_FAST` (196→142 WPM) | 0 | Audio-only |
| **E** | Molecular Orbitals | `NEEDS_REVISION` | `PARTIAL` *(no MP4)* | `MISSING_ESSENTIAL_CAVEAT`, `UNREADABLE_VISUAL_LABELS` | 0 | Audio-only |
| **F** | Electromagnetic Induction | `NEEDS_REVISION` | `APPROVED_WITH_WARNINGS` *(M7.6 PARTIAL)* | `MISSING_PHYSICAL_UNIT` | 0 | `F_electromagnetic_induction/final_with_audio.mp4` (`7fc9a8df71f9…`) |
| **G** | Evolution by Natural Selection | `NEEDS_REVISION` | `PARTIAL` *(no MP4)* | `SUBTITLE_TOO_SHORT_TO_READ`, `MISSING_SUMMARY_RECAP` | 0 | Audio-only |
| **H** | Merge Sort | `BLOCKED` | `APPROVED_WITH_WARNINGS` *(M7.6 PARTIAL)* | `VISUAL_CONTRADICTS_NARRATION` | 0 | `H_merge_sort/final_with_audio.mp4` (`909702e40c21…`) |
| **I** | Projectile Motion | `NEEDS_REVISION` | `PARTIAL` *(no MP4)* | `MISSING_PHYSICAL_UNIT`, `MISSING_ESSENTIAL_CAVEAT` | 0 | Text/sim spec only |
| **J** | Information Theory and Entropy | `NEEDS_REVISION` | `PARTIAL` *(no MP4)* | `ENTROPY_DOMAIN_AMBIGUITY` | 0 | Text/scene spec only |
