# M8.7 — Multi-Modal Experience Composer Architecture Audit

**Date:** 2026-12-10  
**Scope:** Pre-implementation audit of M7.9–M7.11, M8.1–M8.6, Audio (M7.8), Subtitles (`pipeline/subtitleTiming.ts`), and 17-Skill One-Click Create infrastructure.

---

## 1. Existing Architecture Inventory & Reusable Components

| Layer / Milestone | Canonical Modules | Reusable Capabilities for M8.7 |
|-------------------|-------------------|--------------------------------|
| **M7.9 / M7.10 / M8.1 Semantics** | `server/src/m81/semanticAdapter.ts`, `server/src/m79/`, `server/src/m710/` | `buildCanonicalSemanticContext(topic)` yields canonical `primaryDomain`, `knowledgeConcepts`, `conceptDependencies`, `scientificMechanisms`, `requiredObjects`, `excludedConcepts`, and `needsSemanticCorrection`. Prevents concept cross-contamination (e.g., Bitcoin NEVER becomes Neural Networks). |
| **M8.1 Interactive Visualization** | `server/src/m81/sceneBuilder.ts`, `typeRegistry.ts`, `validator.ts` | 15 distinct visualization types, semantic-validated scene graphs, forbidden-concept leak checks. |
| **M8.2 Interactive Simulation** | `server/src/m82/runtime.ts`, `engines.ts`, `registry.ts`, `visualSync.ts` | 15 real deterministic simulations (NIST SHA-256 Bitcoin PoW, Neural Network forward/backprop, Genetic Algorithm, A\* Pathfinding, Kinematics) with synced M8.1 `visualScene`. |
| **M8.3 2D/3D Experience Engine** | `server/src/m83/modePlanner.ts`, `engine.ts`, `sceneBuilders.ts`, `validator.ts` | Automatic 2D/3D spatial mode planning (`planM83ExperienceMode`), domain-isolated 3D scenes (DNA double helix, Solar System, 3D Neural Network, 3D Blockchain), WebGL fallback to 2D. |
| **M8.4 Algorithm & Math Lab** | `server/src/m84/algorithms.ts`, `mathEngine.ts`, `cryptoLab.ts`, `expressionEngine.ts` | 36 executable algorithms, zero-`eval` safe AST expression evaluator, exact math & crypto verification. |
| **M8.5 Science Lab** | `server/src/m85/scienceEngine.ts`, `physicsLab.ts`, `chemistryLab.ts`, `biologyAndSpaceLab.ts` | 4 domains / 17 real scientific models (RK4 Projectile, Ideal Gas `PV=nRT`, DNA Replication/Translation, Photosynthesis, Chemical Equation Balancer, Kepler Orbits, Climate Balance). |
| **M8.6 Real-Time Controller** | `server/src/m86/controller.ts`, `parameterRegistry.ts`, `presetsAndComparison.ts` | Schema-driven parameter registry across 33 models, strict model-boundary validation, 8-state execution machine, revision guard, Live vs Apply-to-Run, undo/redo, snapshots, presets, comparison. |
| **M7.8 Audio & Narration** | `server/src/m78/voiceSelector.ts`, `audioMixerSync.ts`, `audioEngine.ts` | `probeAudioCapabilities()`, `selectVoiceForRequest()`, `buildMixingProfile()`, capability-aware TTS provider selection without fabricating audio files when external/local TTS providers fail or are unavailable. |
| **Subtitle & Caption System** | `server/src/pipeline/subtitleTiming.ts`, `productionQa/subtitleQualityInspector.ts` | `buildVoiceSyncedSubtitles()`, `clampSubtitleCuesToMediaCap()`, `sanitizeSpokenScript()`, `enforceMinCueDwell()`. Reused directly so cues never exceed duration, never overlap, and preserve technical notation. |
| **One-Click Create & 17 Skills** | `server/src/m711/index.ts`, `server/src/m69/router.ts`, `openapi.ts`, `.cursor/skills/` | Canonical 17 Skills on disk (including Skill 16 `universal-debugger` & Skill 17 `universal-qa-engineer`), M6.9 API v1 contract & OpenAPI sync. |

---

## 2. Identified Integration Gaps (What M8.7 Must Deliver)

1. **No Unified Multi-Modal Experience Schema:** M8.1–M8.6 each have domain-specific session/result objects, but no typed `M87ComposedExperience` unifying semantic topic, learning objectives, ordered scene list, visual/2D/3D/simulation/algorithm bindings, audio tracks, narration segments, subtitle cues, interaction bindings, and traceability metadata.
2. **No Concept-to-Scene Semantic Planner:** Topics do not yet decompose into pedagogy-ordered scene graphs (e.g., Bitcoin PoW 8-stage progression vs Neural Network 7-stage progression vs DNA Replication 6-stage progression vs A\* Pathfinding vs Physics Projectile Motion) with explicit concept-to-scene-to-model traceability and template selection.
3. **No Unified Multi-Modal Timeline Engine:** Existing timelines are either FFmpeg video timelines (`m43`) or single-model step indices (`m82`/`m86`). M8.7 needs a live interactive timeline distinguishing `fixed_duration`, `algorithm_driven`, `simulation_driven`, and `user_controlled` scenes (so interactive scenes do not auto-advance prematurely), supporting Play/Pause/Resume/Stop/Seek/Speed/Scrub/Scene Navigation/Restart.
4. **No Scene-Aligned Narration + Audio Fallback + Subtitle Synchronization:** Narration segments and subtitles need per-scene binding using `subtitleTiming.ts` (`buildVoiceSyncedSubtitles` + `clampSubtitleCuesToMediaCap`) and `m78/voiceSelector.ts` with honest fallback (`text_caption_fallback`) when audio synthesis fails or no TTS key is configured.
5. **No Independent Subsystem Failure Isolation & One-Click Experience Composition Endpoint:** Need isolated failure diagnostics per subsystem (visualization, simulation, audio, narration, subtitles, timeline, model binding) and a one-click `POST /api/v1/composer/create` workflow orchestrating M7.9/M7.10 → Planner → Composer → M8.6 Controller → Audio/Subtitles → Validation.

---

## 3. Canonical Boundaries & Zero-Duplication Rules

- **NEVER** re-implement SHA-256, Neural Networks, A\*, RK4 Projectile, DNA Replication, or parameter validation in `m87/` — delegate 100% to `M86ExperimentController`, `M82`, `M83`, `M84`, `M85`.
- **NEVER** duplicate subtitle timing/clamping — reuse `buildVoiceSyncedSubtitles` and `clampSubtitleCuesToMediaCap` from `src/pipeline/subtitleTiming.ts`.
- **NEVER** fabricate `.mp3`/`.wav` files — probe real provider capability via `m78/voiceSelector.ts` and report explicit audio status (`ready` vs `fallback_text_only` vs `failed_with_fallback`).
- **NEVER** alter existing M8.1–M8.6, M7.9–M7.11, or M13–M15 behavior; add `/api/v1/composer/*` additively to M6.9.

---

## 4. Implementation Plan

1. `server/src/m87/types.ts` — Typed Experience Composition Schema, 8 composition templates, 7 layout modes, 4 scene execution policies, timeline state, audio/subtitle tracks, traceability chain, subsystem failure records.
2. `server/src/m87/templatesAndPlanner.ts` — 8 reusable domain composition templates + Semantic-to-Experience Concept-to-Scene Planner consuming `buildCanonicalSemanticContext` (supports Bitcoin PoW, Neural Networks, DNA Replication, A\* Pathfinding, Physics Projectile Motion, Ideal Gas, Photosynthesis, Chemistry, Mathematics, and general CS/science topics with zero cross-domain leakage).
3. `server/src/m87/audioAndSubtitles.ts` — Reuses `m78/voiceSelector.ts` and `pipeline/subtitleTiming.ts` for scene-specific narration segments, voice/audio mix config, honest fallback handling, and strictly validated non-overlapping, duration-clamped subtitle cues.
4. `server/src/m87/validator.ts` — Full learning-objective traceability & multi-modal validator (topic relevance, concept coverage & order, scientific/algorithm consistency, visual-semantic match, narration relevance, subtitle bounds & final-cue check, timeline sync, zero false mastery claims).
5. `server/src/m87/composerEngine.ts` — `M87ExperienceComposerEngine` unifying one-click composition (`composeFromTopic`), M8.6 live interactive bindings (`interactWithScene`), M8.3 2D/3D spatial mode metadata, unified Timeline Engine (Play/Pause/Resume/Stop/Seek/Speed/Navigate/Restart/Scrub + user-controlled scene gating), scene editing & reordering with automatic re-validation, and isolated failure handling.
6. `server/src/m69/router.ts` & `openapi.ts` — Additive `/api/v1/composer/*` endpoints.
7. `dashboard/src/components/M87MultiModalExperienceComposer.tsx` + mount in `dashboard/src/app/visual/page.tsx` — Live interactive multi-modal experience composer, scene preview/editor, timeline scrubber, narration/subtitle inspector, and real M8.6 interactive parameter controls.
8. `server/src/m87/m87.test.ts` & `server/scripts/m87-run-demos.mts` — Full automated tests + 4 real end-to-end demonstrations (Bitcoin PoW, Neural Network Forward Propagation, A\* Pathfinding, Physics Projectile Motion) + remaining docs (`M8_7_ARCHITECTURE.md`, `M8_7_IMPLEMENTATION_REPORT.md`, `M8_7_TEST_REPORT.md`).
