# M8.7 — Multi-Modal Experience Composer Architecture

**Schema Version:** `m8.7.v1`  
**Status:** Implemented & Verified

---

## 1. Unified Multi-Modal Composition Architecture

M8.7 orchestrates semantic understanding, 2D/3D spatial planning, real model execution, real-time parameter controls, audio capabilities, synchronized subtitles, and timeline playback into a single coherent educational experience (`M87ComposedExperience`) with **zero duplicate engines**.

```
One-Click Topic Input (POST /api/v1/composer/create)
        │
        ▼
Semantic-to-Experience Planner (templatesAndPlanner.ts)
 ├── M7.9 / M7.10 / M8.1 Canonical Semantic Adapter (buildCanonicalSemanticContext)
 ├── M8.3 Automatic 2D/3D Mode Planner (planM83RenderMode)
 ├── M8.5 Science Topic Detector (detectScienceExperimentForTopic)
 └── 8 Reusable Composition Templates (M87_TEMPLATE_REGISTRY)
        │
        ▼
M87ExperienceComposerEngine (composerEngine.ts)
 ├── Real Model Binding -> M8.6 M86ExperimentController (-> M8.2, M8.4, M8.5)
 ├── Audio Capability Resolution -> M7.8 voiceSelector (probeAudioCapabilities + selectVoiceForRequest)
 ├── Synchronized Subtitles -> pipeline/subtitleTiming.ts (buildVoiceSyncedSubtitles + clampSubtitleCuesToMediaCap)
 ├── Unified Timeline Engine (IDLE / PLAYING / PAUSED / WAITING_FOR_USER / COMPLETED / STOPPED)
 ├── Scene Editing & Reordering (preserves stable sceneIds + automatic re-validation)
 └── Independent Failure Isolation (M87SubsystemFailure per subsystem)
        │
        ▼
Traceability & Pedagogical Validator (validator.ts)
 └── Topic -> Concepts -> Objectives -> Scenes -> Models -> Visuals -> Narration -> Subtitles -> Evidence
```

---

## 2. Experience Composition Schema (`types.ts`)

Every `M87ComposedExperience` carries:
- Stable `experienceId`, `title`, `description`, `topic`, `domain`, `audienceLevel`, `templateId`.
- Canonical `semanticContext` (`M81SemanticContext`), typed `learningObjectives[]` (explicitly enforcing `masteryClaimAllowed: false`), and ordered `scenes[]`.
- Each `M87ComposedScene` carries: stable `sceneId`, `purpose`, `learningObjectiveId`, `conceptsCovered[]`, `executionPolicy` (`fixed_duration | algorithm_driven | simulation_driven | user_controlled`), `durationSec`, `layout` (7 supported layouts), `visualComposition` (2D/3D/hybrid + explicit WebGL 2D fallback), `modelBinding`, `narrationSegments[]`, `subtitleCues[]`, `interactionPoints[]`, `entryCondition`, `exitCondition`, and transitions.
- Synchronized `timeline`, `audioTracks[]`, live `controllerSessions`, `parameterBindings[]`, `orchestrationSkillsUsed[]` (reusing canonical 17 Skills), `failures[]`, and `validation`.

---

## 3. Unified Timeline & Execution Policy Model

| Scene Execution Policy | Timeline Advancement Behavior |
|------------------------|-------------------------------|
| `fixed_duration` | Advances smoothly across `[startSec, endSec]` according to `playbackSpeed`. |
| `algorithm_driven` | Synchronized with real algorithm steps; transitions when steps or dwell complete. |
| `simulation_driven` | Synchronized with real simulation execution and live parameter updates. |
| `user_controlled` | **Blocks automatic advancement** at the scene boundary (`playbackState = "WAITING_FOR_USER"`, `waitingForUserInteraction = true`) until the learner interacts or explicitly advances via `next_scene` / `forceAdvanceUserControlled`. |

Supported timeline controls: `play`, `pause`, `resume`, `stop`, `seek` (scrubbing), `tick`, `next_scene`, `prev_scene`, `goto_scene`, `restart_scene`, and `set_speed` (`0.25x – 4x`).

---

## 4. Audio & Subtitle Integration (Zero Duplication)

- **Audio:** Probes actual host capabilities via M7.8 `probeAudioCapabilities()` and selects voices via `selectVoiceForRequest(caps, { language })`. Never fabricates `.mp3`/`.wav` file paths (`audioFilePath: null` until explicitly synthesized). When audio synthesis fails or is unavailable, emits a structured `M87SubsystemFailure` (`AUDIO_PROVIDER_FAILED_FALLBACK_ACTIVE`) and continues cleanly in `fallback_text_only` mode with full synchronized narration text and captions.
- **Subtitles:** Reuses `sanitizeSpokenScript`, `buildVoiceSyncedSubtitles`, and `clampSubtitleCuesToMediaCap` from `server/src/pipeline/subtitleTiming.ts`, normalized to guarantee `0` overlapping cues, `0` cues overflowing scene duration, and verified coverage of final narration phrases.

---

## 5. Independent Subsystem Failure Isolation

Subsystem failures (`semantic_planner`, `visualization`, `simulation`, `spatial_3d`, `audio_narration`, `subtitles`, `timeline`, `model_binding`) are captured independently in `exp.failures[]` with explicit `code`, `severity`, `fallbackApplied`, and `recoverable` flags so unaffected parts of the experience keep running without substituting fake results.
