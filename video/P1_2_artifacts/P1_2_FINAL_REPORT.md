# P1.2 — Creative Direction Execution Integrity & Renderer Maintenance

**Project:** `C:/Project/video`  
**Baseline:** P1.1 — PASS (scope-limited)  
**Mode:** Autonomous Engineering Audit + Minimal Safe Corrections  
**Priority:** P0 correctness, P1 execution integrity  
**Do NOT start P2.**  
**Final verdict:** **PARTIAL** — core P1 execution integrity works and is verified; documented architectural gaps remain, and one M8.9 environment test is blocked by a missing Python dependency.

---

## 1. Executive summary

P1.2 audited the actual P1.1 implementation instead of trusting the prior report. The audit confirmed the P1.1 baseline and found one real execution-integrity defect: an unknown camera instruction was silently mapped to a default subtle push-in, and unsupported lighting could also disappear without an explicit UNSUPPORTED classification. P1.2 replaces that implicit behavior with explicit channel analysis, adds an internal field-execution contract and per-scene export sidecar, and preserves a supported no-op for static camera / neutral lighting.

The controlled experiment isolates four cases:

1. camera treatment vs neutral,
2. lighting treatment vs neutral,
3. medium accent vs another medium,
4. missing P1 direction vs legacy rendering.

Camera produced the largest measured pixel difference (mean PSNR 19.586, SSIM 0.757118), lighting 38.402 / 0.988170, and the medium accent 35.460 / 0.984326. The missing-direction/legacy pair produced 30.199 / 0.982687 and, importantly, the legacy arm has no P1 execution sidecar. These are engineering difference metrics, not video-quality scores.

Relevant targeted tests pass for P1.2/P1.1, M8.7, M8.10, M8.11, and M8.9 target-duration resolution. M8.9’s full suite is 16/17: test 15 fails only because the test invokes `python`, whose Hermes environment lacks `numpy`; the same stress snippet run with `python3` (which has numpy/Pillow) prints `OK_ALL_30_MODES_916_169`. TypeScript compilation and `git diff --check` pass.

The verdict is **PARTIAL**, not PASS, because `creativeApproach`, `visualIdentity`, `visualMetaphors`, `colorGrade`, `transitions`, and `pacing` remain metadata-only or explicitly unsupported, medium composition/renderer selection is unsupported, camera is 2D zoompan rather than true 3D, and the export sidecar marks executed filters as EXECUTED rather than VERIFIED because it does not run frame-level measurement.

---

## 2. Initial Git state

Recorded before any edit in `P1_2_artifacts/initial_git_state.txt`.

- HEAD: `2bbc6f18a83c4cb82108663cdd0f426401ee62a7`
- Branch: `main`
- Initial working tree: 1,043 status entries, including many pre-existing user modifications and runtime/data files.
- P1.1 implementation files were untracked (`server/src/m89/p1CreativeFilters.ts`, `server/src/m89/p1CreativeFilters.test.ts`, and `server/src/p1/*`), so they were not in HEAD.
- `server/src/m89/videoExporter.ts` and `server/src/m89/motionGraphics.ts` were already modified before P1.2; their diff includes prior uncommitted work, not only P1.2.
- No `git reset`, `git clean`, `git checkout`, blanket restore, destructive overwrite, commit, or push was used.

`AGENT.md` was read. No `AGENTS.md` was present.

---

## 3. Files inspected

- `AGENT.md`
- `P1_1_CREATIVE_EXECUTION_REPORT.md`
- `server/src/p1/creativeDirector.ts` (planning/contract layer; explicitly does not claim cinematic rendering)
- `server/src/p1/validation.ts`
- `server/src/p1/benchmark.ts`
- `server/src/p1/types.ts`
- `server/src/m87/composerEngine.ts` (`applyP1CreativeDirection` attaches global direction and extends/scenes)
- `server/src/m87/types.ts`
- `server/src/m89/p1CreativeFilters.ts`
- `server/src/m89/p1CreativeFilters.test.ts`
- `server/src/m89/p1ExecutionContract.ts` (new)
- `server/src/m89/motionGraphics.ts` (calls `buildP1CreativeFilters` at the end of the filter chain)
- `server/src/m89/videoExporter.ts` (P1 path bypass, scene rendering, sidecar addition)
- `server/src/m89/types.ts`
- Relevant M8.7, M8.9, M8.10, and M8.11 tests and modules.

The audit distinguished P1.1 changes from pre-existing work by inspecting the working tree and the P1.1 report. P1.1 introduced the small filter module and its test plus the M8.9 P1-path bypass. P1.2 adds the contract, the detailed analyzer, the sidecar integration, and new tests; it does not rewrite the domain renderers or the M8.9 pipeline.

---

## 4. Files modified / added and exact changes

| File | Status | P1.2 change |
|---|---|---|
| `server/src/m89/p1CreativeFilters.ts` | Modified (P1.1 untracked file) | Replaced the implicit default push-in with explicit camera analysis; added static/neutral supported no-ops; added lighting keyword matching with UNSUPPORTED for unknown keywords; added `buildP1CreativeFiltersDetailed` and `P1CreativeFilterAnalysis`; `buildP1CreativeFilters` now delegates to it. Unknown camera/lighting emits no filter and is not substituted. |
| `server/src/m89/p1ExecutionContract.ts` | New | Internal `p1.execution.v1` report with statuses GENERATED/VALIDATED/ATTACHED/EXECUTED/VERIFIED/METADATA_ONLY/UNSUPPORTED/FAILED, source, target module, handler, supported operation, execution result, verification, and failure reason. No public schema change. |
| `server/src/m89/p1ExecutionContract.test.ts` | New | Four tests: executed camera/lighting/accent vs metadata-only/unsupported dimensions; no default push-in for unsupported camera; static/neutral supported no-ops; no filters for missing scene direction. |
| `server/src/m89/videoExporter.ts` | Modified (tracked, includes prior uncommitted work) | Imports `buildP1ExecutionReports`; adds optional `p1ExecutionReportPath` to `VideoExportOutput`; after successful MP4/frame-preview/size checks, writes `p1_execution_report.json` when `experience.creativeDirection` exists and returns its path. Non-P1 renders do not get the sidecar. |
| `server/src/m89/p1CreativeFilters.test.ts` | Modified (P1.1 untracked test) | Test 7 now asserts the M8.9 exporter writes a P1 execution report sidecar and marks `medium.accent` EXECUTED. |
| `P1_2_artifacts/scripts/p12_experiment.ts` | New | Controlled four-pair experiment using M811/M8.9, identical controls, ffprobe, frame hashes, mean PSNR/SSIM, and sidecar evidence. |
| `P1_2_artifacts/experiment/**` | New | MP4s, per-pair `metrics.json`, PSNR/SSIM logs, `experiment_metrics.json`, and `experiment_summary.md`. |
| `P1_2_artifacts/logs/**`, `typecheck_final.log`, `final_git_state.txt`, `initial_git_state.txt` | New | Raw logs and state evidence. |

No new dependencies, no CREATE UI changes, no publish/deploy, no commit/push. The full `videoExporter.ts` diff stat is 403 lines because it includes prior uncommitted work; the P1.2 additions are the import, interface field, sidecar block, and return property described above.

---

## 5. Complete P1 field execution matrix

Status meanings follow the task: GENERATED = valid Creative Director value; VALIDATED = schema/semantic validation passed; ATTACHED = reached downstream scene; EXECUTED = renderer consumed and applied the operation; VERIFIED = output evidence demonstrates it; METADATA_ONLY = retained but does not control rendering; UNSUPPORTED = renderer explicitly does not support it; FAILED = expected execution failed.

| Field / aspect | Source | Target module / handler | Status | Evidence / limitation |
|---|---|---|---|---|
| `sceneDirections` (scene attachment/projection) | `P1CreativeDirection.sceneDirections` | M8.7 `applyP1CreativeDirection`; M8.9 `buildP1CreativeFiltersDetailed` | EXECUTED when a scene has a direction; METADATA_ONLY/legacy when missing | Contract tests and exporter sidecar. Missing scene direction emits no P1 filters. |
| `cameraMovement` / `camera` | `P1CreativeDirection.cameraMovement`, `P1SceneDirection.camera` | M8.9 `analyzeCamera` → `zoompan` | EXECUTED for static no-op, pull-back/zoom-out, orbit, lateral/track/pan, push-in/zoom-in; UNSUPPORTED for unknown camera | 2D crop/scale, not genuine 3D camera. Experiment 01: mean PSNR 19.586, SSIM 0.757118. Unsupported camera no longer defaults to push-in. |
| `lighting` / `lightingColor` | `P1CreativeDirection.lighting`, `P1SceneDirection.lightingColor` | M8.9 `analyzeLighting` → `colorbalance` + `eq` | EXECUTED for warm/amber/cool/cyan/violet/magenta/green and neutral no-op; UNSUPPORTED for unknown keywords | Limited keyword palette; not a full color grade. Experiment 02: 38.402 / 0.988170. |
| `medium` / `visualMedium` (global metadata) | `P1CreativeDirection.medium` | M8.7 metadata only | METADATA_ONLY | Does not select a renderer or medium-specific composition. |
| `medium.accent` | `P1SceneDirection.visualMedium` | M8.9 `analyzeMedium` → 4px `drawbox` accent | EXECUTED | Stylistic indicator only. Experiment 03: 35.460 / 0.984326; accent `#f6b73c` vs `#7ee0ff`. |
| `medium.composition` | `P1SceneDirection.visualMedium` | None | UNSUPPORTED | No medium-specific composition path. |
| `medium.rendererSelection` | `P1SceneDirection.visualMedium` | None | UNSUPPORTED | Domain renderer remains domain/model-based. |
| `creativeApproach` | `P1CreativeDirection.creativeApproach` | P1 Director / M8.7 metadata | METADATA_ONLY | Does not control M8.9 composition. |
| `visualIdentity` | `P1CreativeDirection.visualIdentity` | P1 Director / M8.7 metadata | METADATA_ONLY | Palette/typography/motif are retained but do not control M8.9 rendering. |
| `visualMetaphors` / `visualMetaphor` | `P1CreativeDirection.visualMetaphors`, `P1SceneDirection.visualMetaphor` | M8.7 attachment only | METADATA_ONLY | Attached for traceability; not consumed by M8.9 into a visual element. |
| `colorGrade` | `P1CreativeDirection.colorGrade` | None | UNSUPPORTED | No global color-grade handler; only the scene `lightingColor` keyword is consumed. |
| `transitions` | `P1CreativeDirection.transitions`, `P1SceneDirection.transition` | M8.9 fixed 0.35s xfade | UNSUPPORTED | Scene transition field is not read; fixed xfade remains. |
| `pacing` | `P1CreativeDirection.pacing`, `P1SceneDirection.pacing` | M8.10/M8.7 scene durations | UNSUPPORTED by the P1 pacing field | Durations come from M8.10/M8.7, not from pacing. |
| Failed render / failed filter | Export params | M8.9 `renderExperienceToMp4` | FAILED if FFmpeg/render fails; no sidecar on failure | Sidecar is written only after successful MP4, frame preview, and size checks. The contract defines FAILED but no injected failure test was added. |

Aliases (`camera`, `lighting`, `visualMedium`) are the same underlying scene/global values; they are not separate executable channels.

---

## 6. End-to-end data-flow trace

1. **P1 Creative Director** (`server/src/p1/creativeDirector.ts`) produces a `P1CreativeDirection` with global fields and three `P1SceneDirection` entries. It is a planning/contract layer; it does not claim cinematic output.
2. **M8.11** builds the P1 semantic/creative objects and passes them into M8.10; M8.10 composes the experience.
3. **M8.7** `applyP1CreativeDirection` clones the experience, sets `creativeDirection`, maps scene directions by index, extends extra scenes, and revalidates. This is the ATTACHED point.
4. **M8.8** quality validation runs on the composed experience; it does not consume creative fields for rendering.
5. **M8.9** `renderExperienceToMp4` selects the lavfi path when `experience.creativeDirection` exists and bypasses the viral shortcut (which ignores P1 direction). For each scene, `buildSceneMotionGraphics` builds the lavfi source and filter chain, then calls `buildP1CreativeFilters`.
6. **`buildP1CreativeFiltersDetailed`** analyzes camera, lighting, and medium; emits only supported filters; records UNSUPPORTED/no-op status. The old `buildP1CreativeFilters` delegates to it.
7. **FFmpeg** renders each scene segment with the filter chain, concatenates with fixed 0.35s xfade, adds audio/subtitles when requested, and produces the MP4.
8. **Sidecar** after successful MP4/frame-preview/size checks: `buildP1ExecutionReports` builds per-scene reports and writes `p1_execution_report.json`; the return value exposes `p1ExecutionReportPath`.
9. **MP4** is the output. The sidecar records EXECUTED/UNSUPPORTED/METADATA_ONLY; it does not claim VERIFIED unless the caller supplies output evidence. This export path does not.

Where execution stops:

- `cameraMovement`/`lighting` stop at the renderer filter for supported keywords; unknown camera/lighting stop before any filter and are UNSUPPORTED.
- `medium` stops at M8.7 metadata; only `medium.accent` continues to a 4px filter.
- `creativeApproach`, `visualIdentity`, `visualMetaphors` stop at M8.7 metadata; no M8.9 consumer.
- `colorGrade`, `transitions`, and `pacing` stop before any renderer handler; M8.9 uses fixed xfade and M8.10/M8.7 durations.

---

## 7. Renderer behavior

- Camera is implemented with FFmpeg `zoompan` crop/scale: static is a supported no-op; pull-back, orbit, lateral/track/pan, and push-in use 2D crop expressions. Orbit uses a sine x offset. These are **not** genuine 3D camera movement, dolly, or parallax.
- Lighting is a subtle `colorbalance` plus `eq=contrast=1.02:saturation=1.04` for recognized warm/cool/violet/green keywords; neutral is a supported no-op. Unknown keywords are UNSUPPORTED and emit no filter.
- Medium is a 4px full-width accent line at the top, color-mapped by medium. It is a stylistic indicator, not medium-specific composition or renderer selection.
- Transitions are a fixed 0.35s `xfade` (alternating smoothleft/fade), not scene-specific P1 transitions.
- Scene durations come from M8.10/M8.7 (with M8.9 `targetDurationSec` scaling); the P1 `pacing` field is not read.
- The P1 exporter bypass is deliberate: if `experience.creativeDirection` exists, the viral engine is not used, because the viral shortcut ignores P1 creative direction. Non-P1 experiences retain the legacy viral path.
- Unsupported instructions do not silently substitute an unrelated effect. Unknown camera/lighting emit no filter.
- A failed FFmpeg render throws; no sidecar is written. The sidecar is metadata generated after a successful render, not a substitute for render success.
- The export sidecar marks executed filters EXECUTED, not VERIFIED, because this exporter does not run frame-level measurements. The controlled experiment supplies external verification evidence for camera/lighting/medium in this report.

---

## 8. Unsupported operations

Explicitly reported, not silently executed:

- 3D orbit/dolly/parallax or genuine camera rig movement; current orbit/lateral are 2D crop motions.
- Full global `colorGrade` treatment; only scene `lightingColor` keyword mapping exists.
- Scene-specific `transitions`; M8.9 uses fixed 0.35s xfade.
- P1 `pacing`-driven scene duration/rhythm/motion intensity; M8.10/M8.7 durations are used.
- Medium-specific composition and medium-based renderer selection.
- Rendering `creativeApproach`, `visualIdentity`, or `visualMetaphors` as visual elements.
- Unknown camera/lighting keywords (UNSUPPORTED, no filter).
- Any claim that a field is EXECUTED merely because it exists in JSON; any claim that VERIFIED follows from FFmpeg exit code 0.

---

## 9. Controlled regression experiment

Script: `P1_2_artifacts/scripts/p12_experiment.ts`  
Summary: `P1_2_artifacts/experiment/experiment_summary.md`  
Raw metrics: `P1_2_artifacts/experiment/experiment_metrics.json` and per-pair `metrics.json`.

Setup: one M811 Merge Sort experience, 3 scenes, 9s target duration (8.30s actual after xfade), 540x960, 30 FPS, 1200 kbps, H.264/yuv420p, no audio, no subtitles, identical encoding settings. Each pair changes one dimension; all other creative dimensions are held constant.

| Pair | A arm | B arm | PSNR (mean) | SSIM (mean) | Frame hash A / B | P1 sidecar A/B |
|---|---|---:|---:|---:|---|---|
| `01_camera_vs_neutral` | static camera + neutral lighting + algorithm accent | push-in + warm lighting + algorithm accent | 19.586 | 0.757118 | `9f11957531370412` / `d74cd49e16690a5f` | yes / yes |
| `02_lighting_vs_neutral` | static camera + neutral lighting + algorithm accent | static camera + warm lighting + algorithm accent | 38.402 | 0.988170 | `6e7e261f483ff815` / `274d9876851009ef` | yes / yes |
| `03_medium_accent_vs_algorithm` | static + neutral + algorithm accent `#f6b73c` | static + neutral + abstract accent `#7ee0ff` | 35.460 | 0.984326 | `9c81781f29de756b` / `36957757d753c403` | yes / yes |
| `04_missing_direction_vs_legacy` | P1 neutral direction (lavfi path, sidecar) | no P1 direction (legacy viral engine, no sidecar) | 30.199 | 0.982687 | `02e01f754298a377` / `7433935a7c6f1454` | yes / no |

Filter evidence from sidecars:

- Camera A: 1 filter (accent only); B: 3 filters (`zoompan`, `colorbalance`, accent).
- Lighting A: 1 filter (accent only); B: 2 filters (`colorbalance`, accent).
- Medium A: accent `#f6b73c`; B: accent `#7ee0ff`; camera/lighting no-ops.
- Missing/legacy A: 1 accent filter and a P1 sidecar; B: no P1 sidecar (legacy engine).

Interpretation:

- Camera/lighting treatment produces a clear pixel difference, with camera larger than lighting as expected from the stronger transform.
- Medium-only difference is localized to the accent line; PSNR/SSIM show a smaller global difference.
- Missing direction vs legacy shows the legacy path difference and the absence of a P1 sidecar. It does **not** show that the missing direction was executed.
- PSNR/SSIM are engineering difference metrics, not quality scores. Frame hashes are SHA-256 hashes of a 2s PNG frame. RGB statistics do not prove semantic correctness. Contact sheets were generated at `P1_2_artifacts/experiment/frames/*_contact.jpg`, but automated vision analysis was unavailable because the vision model account has insufficient credits; no semantic visual verification was claimed and no external semantic judge was used.

Limitations: one domain/experience, three scenes, no audio/subtitles, no transitions/pacing/colorGrade/visualMetaphors/creativeApproach/visualIdentity execution, and no paid vision model.

---

## 10. MP4 metadata

All experiment MP4s are 540x960, 30 FPS, H.264/yuv420p, 8.30s, no audio, no subtitles. Per-pair output directories:

- `P1_2_artifacts/experiment/01_camera_vs_neutral/{a,b}/experience.mp4`
- `P1_2_artifacts/experiment/02_lighting_vs_neutral/{a,b}/experience.mp4`
- `P1_2_artifacts/experiment/03_medium_accent_vs_algorithm/{a,b}/experience.mp4`
- `P1_2_artifacts/experiment/04_missing_direction_vs_legacy/{a,b}/experience.mp4`

Sizes are recorded in `experiment_metrics.json` and `experiment_summary.md` (roughly 579 KB–1.11 MB per file). P1 renders also include `p1_execution_report.json`, `frame_preview.png`, and temporary segment files are cleaned up. The legacy arm has no P1 sidecar. Contact sheets for the 2s/4s/6s frames are in `P1_2_artifacts/experiment/frames/*_contact.jpg`; automated vision analysis was unavailable due insufficient credits, so these are frame artifacts, not a semantic visual verdict.

---

## 11. Test commands and results

Targeted tests only. Full `npm test` was not run, so this is not a full-regression claim.

| Command | Result | Log |
|---|---|---|
| `npx tsx --test src/m89/p1ExecutionContract.test.ts` | 4/4 pass | `P1_2_artifacts/logs/p12-final-targeted-tests.log` |
| `npx tsx --test src/m89/p1CreativeFilters.test.ts` | 7/7 pass, including exporter sidecar assertion | same log |
| `npx tsx --test src/m89/videoExporter.targetDuration.test.ts` | 4/4 pass | same log |
| `npx tsx --test src/m810/m810.test.ts` | 4/4 pass | `P1_2_artifacts/logs/m810-test.log` |
| `npx tsx --test src/m87/m87.test.ts` | 13/13 pass | `P1_2_artifacts/logs/m87-test.log` |
| `npx tsx --test src/m811/m811.test.ts` | 23/23 pass | `P1_2_artifacts/logs/m811-test.log` |
| `npx tsx --test src/m89/m89.test.ts` | 16/17 pass; test 15 fails because `python` lacks `numpy` | `P1_2_artifacts/logs/m89-test.log` |
| Manual same stress snippet with `python3` (numpy/Pillow available) | `OK_ALL_30_MODES_916_169` | `P1_2_artifacts/logs/m89-test15-python3-stress.log` |

M8.9 test 15 is an environment gap, not a P1.2 code failure: the test invokes `python`, which resolves to the Hermes venv without `numpy`; `python3` has numpy/Pillow and the same assertions pass. Installing numpy into that venv was not done because it would add an environment dependency and is outside P1.2.

The P1.2/P1.1 creative test suite also covers legacy filter-free output, static/neutral no-ops, medium-only pixel change, orbit expression validity, and end-to-end exporter treatment vs neutral.

---

## 12. TypeScript results

- `npm run typecheck` (`tsc --noEmit -p tsconfig.json`): **exit 0**, no errors. Log: `P1_2_artifacts/typecheck_final.log`.
- `git diff --check` on the P1.2 files: **exit 0**, no whitespace errors.

No new TypeScript errors were introduced. Pre-existing unrelated type/config issues were not introduced by P1.2.

---

## 13. Remaining architectural gaps

These are backlog items, not speculative implementations:

1. **Global creative identity** — `creativeApproach`, `visualIdentity` (palette/typography/motif), and `visualMetaphors` need scene-level composition/asset/motif systems. Dependency: a visual planning/composition engine or asset library; M8.9 currently only has filters and domain renderers.
2. **Global color grade** — `colorGrade` needs a color pipeline/LUT or grading metadata consumed after the scene filters. Dependency: a color management/grading stage; only `lightingColor` keywords currently map to `colorbalance`/`eq`.
3. **Transitions** — per-scene transition tokens need to be consumed by the M8.9 concat/xfade chain, including duration/transition type validation. Dependency: a transition registry and scene-boundary planner; fixed 0.35s xfade remains.
4. **Pacing** — P1 pacing needs to influence scene durations/rhythm/motion intensity in M8.10/M8.7, not just metadata. Dependency: a timing/pacing planner and scene-duration contract; M8.9 `targetDurationSec` currently scales authored durations.
5. **Medium composition/renderer selection** — medium-specific composition and renderer selection need a compatibility analysis and domain renderer integration. Dependency: a renderer capability matrix; only the 4px accent is executed.
6. **True 3D camera** — genuine orbit/dolly/parallax needs a 3D scene/camera rig or a documented 2D parallax approximation with explicit semantics. Current zoompan is a crop/scale.
7. **Full lighting/grade palette** — the current keyword mapping is limited; a lighting/grade model with validated presets and unknown-keyword rejection is needed.
8. **VERIFIED status in exports** — the sidecar writes EXECUTED, not VERIFIED. A frame-measurement/verification service would be needed to promote executed fields to VERIFIED with measurable evidence; the controlled experiment is external evidence, not part of every export.
9. **FAILED integration coverage** — the contract defines FAILED, but no test injects an FFmpeg/filter failure to prove no sidecar/false success. Add a failure-injection test when the verification harness is extended.

---

## 14. Git state after work

- HEAD remains `2bbc6f18a83c4cb82108663cdd0f426401ee62a7`; branch `main`.
- Final status has 1,066 entries, including the pre-existing dirty tree plus the new P1.2 artifacts/files. No commit, push, reset, clean, checkout, or blanket restore was run.
- P1.2-relevant status:
  - `M server/src/m89/videoExporter.ts`
  - `?? server/src/m89/p1CreativeFilters.ts`
  - `?? server/src/m89/p1CreativeFilters.test.ts`
  - `?? server/src/m89/p1ExecutionContract.ts`
  - `?? server/src/m89/p1ExecutionContract.test.ts`
  - `?? P1_2_artifacts/`
- `P1_2_artifacts/final_git_state.txt` records the final state.
- Pre-existing user modifications and runtime/data changes were preserved; no destructive overwrite was used.

---

## 15. Acceptance criteria and verdict

| Criterion | Result | Notes |
|---|---|---|
| 1. Every P1 field has an explicit execution classification | PASS | Internal contract covers all fields/aspects; export sidecar writes per-scene reports. |
| 2. No metadata-only field falsely marked EXECUTED | PASS | Contract tests assert metadata-only fields remain METADATA_ONLY; unsupported camera no longer defaults to push-in. |
| 3. Executed fields have identifiable renderer handlers | PASS | Camera → `zoompan`; lighting → `colorbalance`/`eq`; medium accent → `drawbox`. |
| 4. Verified fields have measurable output evidence | PARTIAL | Experiment verifies camera/lighting/medium with PSNR/SSIM/frame hashes, but the export sidecar remains EXECUTED, not VERIFIED, because it does not run frame measurement. |
| 5. Unsupported instructions explicitly reported | PASS | UNSUPPORTED statuses and reasons; no silent substitution. |
| 6. Failed operations distinguishable from successful execution | PARTIAL | Failed render throws and writes no sidecar; contract defines FAILED, but no failure-injection test was added. |
| 7. Non-P1 rendering remains compatible | PASS | M8.9 legacy export and M8.10/M8.11/M8.7 tests pass; P1 path bypass only when a P1 direction exists. |
| 8. Relevant regression tests pass | PARTIAL | P1.2/P1.1, M8.7, M8.10, M8.11, target-duration pass; M8.9 full suite 16/17 with a missing-numpy environment failure in test 15, while the same stress passes under `python3`. |
| 9. TypeScript compilation passes | PASS | `npm run typecheck` exit 0. |
| 10. No unrelated user work is lost | PASS | No destructive git operations; dirty tree preserved; no commit/push. |

**Verdict: PARTIAL.** The P1.2 core — explicit execution contract, removal of silent unsupported-camera substitution, accurate sidecar metadata, controlled pixel-difference evidence, and preserved non-P1 behavior — is implemented and tested. It does not pass the full P1 bar because global creative identity/metaphors/color grade/transitions/pacing remain metadata-only or unsupported, medium composition/renderer selection and true 3D camera remain unimplemented, export verification is EXECUTED rather than VERIFIED, and one M8.9 environment test is blocked by a missing Python dependency. No P2 or subsequent campaign was started.

**Final report:** `P1_2_artifacts/P1_2_FINAL_REPORT.md`