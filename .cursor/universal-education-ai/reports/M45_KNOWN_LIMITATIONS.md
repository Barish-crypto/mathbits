# M4.5 Known Limitations & Honest Capability Boundaries

**Date:** 2026-12-09
**Milestone:** M4.5 — AI Director & Adaptive Video Intelligence Engine

1. **Human Review Strictly `NOT_VERIFIED`:** Automated evaluation validates scientific model consistency, timeline/subtitle synchronization, and FFprobe/FFmpeg technical specifications. Viewer retention, engagement, Vietnamese pronunciation naturalness, visual aesthetics, and pedagogical efficacy for real human learners remain `NOT_VERIFIED` until reviewed by humans.
2. **Execution Mode Boundary (`deterministic_rule_engine`):** Server-side Node.js code cannot natively invoke live Cursor IDE Task subagents. M4.5 therefore executes deterministically via local rule engines + M4.2/M4.3/M4.4 modules and reports `executionMode: "deterministic_rule_engine"` transparently.
3. **Refinement Granularity (Full Clip Re-render vs Partial Splicing):** Bounded refinement currently re-renders the affected variant through M4.3+M4.4 with updated `directorOverrides` (`motionBoost`, `cameraZoomScale`, `simplifyVisuals`) rather than splicing only a single sub-clip inside an existing MP4 stream.
4. **Exp A 2D Freeze-Detect Warning (`freezedetect segments=8`):** On the 2D `derivative_tangent` canvas (`Exp A`), static dark background + coordinate grid occupy most pixels while the thin tangent line & point move, causing FFmpeg `freezedetect` (`d=2.0s`) to emit a `WARNING` (`0` critical failures). Both 3D experiments (`Exp B` and `Exp C`) passed with `0` warnings (`37/37 PASS`).
5. **Domain Coverage Boundaries:** `engineering`, `geography`, and `economics` remain explicitly `UNSUPPORTED` (zero verified M4.2 models); `chemistry`, `astronomy`, and `computer_science` are `PARTIAL`.
6. **Teaching Approximations Disclosed:**
   - `physics/spacetime_curvature` (`PARTIAL`): 2D Flamm-like spatial embedding $z(r)=-k/\sqrt{r^2+r_s^2}$ is a visual analogy only and does not simulate full 4D Lorentzian Einstein field equations $G_{\mu\nu}=8\pi G/c^4 T_{\mu\nu}$.
   - `biology/protein_synthesis` (`PARTIAL`): Simplified Central Dogma codon-to-AA sequence (`AUG-GCC-UUC-GAG-UAA`) without eukaryotic intron splicing, chaperone folding, or stochastic kinetics.
7. **CPU Software Rendering & TTS Fallback:** Rendering runs on CPU (`gpuUsed: false`, `gpuTimeMs: null`); `edge-tts` occasionally falls back to local Windows SAPI Vietnamese TTS (`voice.mp3`) when the free Edge TTS endpoint returns exit code 1, preserving `$0.00` local-first execution.
8. **Preserved Technical Debt:** All pre-existing M1–M4.4 debt documented in `M45_TECHNICAL_DEBT.md` remains intact and unhidden (no unrelated subsystems were rewritten).
