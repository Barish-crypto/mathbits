# M7.4 Live Experiment & MP4 Production Report

**Execution Script:** `C:/Project/video/server/scripts/m74-live-experiments.mts`  
**Evidence JSON:** `C:/Project/video/server/data/m74_live_experiments_evidence.json`  
**Live Server:** `http://127.0.0.1:3000` (real M6.9 API v1 + real M7.1/M7.3/M6.2/M6.4/M6.5/M6.7.1/M4.3 backend)

## 1. Eight Phase R Scientific Topics (19 / 19 Live ExplanationPlans PASSED)

All 19 runs passed M7.3 scientific accuracy hard gates (`19/19`), passed M6.2 workflow DAG validation (`19/19`), registered real immutable M6.4 artifacts, and recorded M6.5 source->evidence->claim provenance:

| Topic | Runs | Audiences / Strategies Tested | Quality Scores | M6.4 Artifact IDs |
|---|---|---|---|---|
| **A. Entropy** | `R-A1..A4` (4) | `BEGINNER` (`INTUITIVE_FIRST`), `HIGH_SCHOOL` (`QUESTION_DRIVEN`), `UNIVERSITY` (`MECHANISM_FIRST`), `EXPERT` (`MATHEMATICAL_DERIVATION`) | `0.94..0.95` | `uart-1796860101942-515ef551`, `uart-1796860101996-1cf38fee`, `uart-1796860102035-383ca701`, `uart-1796860102071-5ea14dc6` |
| **B. General Relativity** | `R-B1..B3` (3) | Intuitive (`BEGINNER`), Mathematical (`UNIVERSITY`), Visual (`GENERAL_PUBLIC`) + rubber-sheet limitations | `0.93..0.95` | `uart-1796860102111-6c38b34a`, `uart-1796860102168-ac9706f2`, `uart-1796860102204-386408f1` |
| **C. Photosynthesis** | `R-C1..C2` (2) | Simple overview (`INTUITIVE_FIRST`) & Light/Calvin mechanism (`MECHANISM_FIRST`) | `0.95`, `0.95` | `uart-1796860102244-5df1c37b`, `uart-1796860102283-e3ef17b7` |
| **D. Fourier Series** | `R-D1..D2` (2) | Signal decomposition (`VISUAL_DISCOVERY`) & Harmonics/Gibbs (`MATHEMATICAL_DERIVATION`) | `0.94`, `0.95` | `uart-1796860102321-f47379bb`, `uart-1796860102355-e83a995f` |
| **E. Backpropagation** | `R-E1..E2` (2) | Beginner analogy (`INTUITIVE_FIRST`) & Chain rule/Gradients (`MATHEMATICAL_DERIVATION`) | `0.95`, `0.95` | `uart-1796860102391-d1ebd3ea`, `uart-1796860102426-8b5538d1` |
| **F. Molecular Orbitals** | `R-F1..F2` (2) | Bonding intuition (`CONCRETE_TO_ABSTRACT`) & Wavefunctions/LCAO (`MECHANISM_FIRST`) | `0.95`, `0.95` | `uart-1796860102460-ade70527`, `uart-1796860102494-3ee0dcbb` |
| **G. Natural Selection** | `R-G1..G2` (2) | Systems/Population (`SYSTEMS_THINKING`) & Experimental inquiry (`EXPERIMENTAL_INQUIRY`) | `0.95`, `0.95` | `uart-1796860102531-7cc848b3`, `uart-1796860102565-c65fd9ba` |
| **H. Electromagnetic Induction** | `R-H1..H2` (2) | Everyday intuition (`QUESTION_DRIVEN`) & Faraday/Lenz (`MECHANISM_FIRST`) | `0.95`, `0.95` | `uart-1796860102599-941532b2`, `uart-1796860102633-e0a9f8a1` |

## 2. Three Real Playable MP4 Videos Produced via Existing M6.7.1 -> M4.3 Pipeline (`ffprobe`-Verified)

| # | Topic | Create Job ID | Output MP4 Path | Size | Duration | Video Stream | Audio Stream | M6.4 Video Artifact |
|---|---|---|---|---|---|---|---|---|
| 1 | **Fourier Series** | `create-1796860102911-ce3d04` | `C:/Project/video/server/outputs/m43/m43-1796860103210-82aee4/final.mp4` | `867,084 B` | `24.0s` | `h264 1920x1080` | `aac` | `uart-1796860119459-8624c706` |
| 2 | **Photosynthesis** | `create-1796860120557-78feab` | `C:/Project/video/server/outputs/m43/m43-1796860120810-891b91/final.mp4` | `919,382 B` | `24.0s` | `h264 1920x1080` | `aac` | `uart-1796860136334-9ef5d220` |
| 3 | **Projectile Motion & Energy** | `create-1796860138224-a2f5d4` | `C:/Project/video/server/outputs/m43/m43-1796860138481-90dbd2/final.mp4` | `897,015 B` | `24.0s` | `h264 1920x1080` | `aac` | `uart-1796860154737-f11c5e61` |

Zero fabricated comprehension metrics; zero synthetic videos; all 3 MP4s exist on disk and pass `ffprobe` validation.
