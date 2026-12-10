# M31 — TikTok Video Production Lifecycle Capability Matrix (Sections A–F + M28–M30)

**Date:** 2026-12-10  
**Purpose:** Map every required TikTok production lifecycle capability to its exact existing codebase implementation, current verification status, and honest production readiness on the active `CREATE` -> MP4 path.

> **Honesty Rule:** Generating a valid 9:16 MP4 does NOT mean "TikTok viral/production-ready." External TikTok posting and real post-publication performance analytics are strictly `NOT_CONNECTED` / `BLOCKED` without authorized TikTok credentials.

---

## Section A — Content Intelligence & Topic Governance

| Capability | Existing Implementation(s) | Status on Active M8.11 Path | Overall Status |
|---|---|---|---|
| Autonomous topic discovery & priority queue | `m811/topicAndResearch.ts` (`selectAutonomousTopic`: User Queue -> Backlog -> Series -> Curated Catalog -> Brand Niche) + `content/topicIntelligence.ts` | Active & wired | `IMPLEMENTED_AND_VERIFIED` |
| Audience relevance & niche alignment | `content/brands/brandSettings.ts`, `content/brands/registry.ts`, `m22` `strategy/` | Brand niche read in M8.11; M22 not invoked per run | `IMPLEMENTED_AND_VERIFIED` |
| Differentiation & cross-domain diversity | `m811/topicAndResearch.ts` (domain diversity bonus across 5+ domains) + `autopilot/contentDiversityGovernor.ts` | Active in M8.11 | `IMPLEMENTED_AND_VERIFIED` |
| Angle selection & series planning | `content/multiScript.ts`, `creatorStudio/series`, `m811/topicAndResearch.ts` (`configuredSeries`) | Series queue supported; multi-angle selection only in M15 `contentEngine` | `PARTIALLY_IMPLEMENTED` |
| Research & fact verification | `m811/topicAndResearch.ts` (`conductAutonomousResearch`), `research/` (M30.2 OpenAlex/Crossref/local corpus), `m88/validators.ts` (scientific/algorithm validators), `content/factCheck.ts` | Local fact bank + canonical ontology + M8.8 executable model verification active (`fabricatedCitations: false`) | `IMPLEMENTED_AND_VERIFIED` |
| Duplicate detection | `content/topicIntelligence.ts::topicSimilarity` (Jaccard ≥ 0.65) + normalized topic dedup in `m811/topicAndResearch.ts` | Active & tested | `IMPLEMENTED_AND_VERIFIED` |
| Copyright & provenance tracking | `audio/musicLibrary.ts` (`pixabay/ATTRIBUTION.json`, `commercialUse: true`), `m811/autonomousCreator.ts` (`quality_and_provenance.json` with SHA-256 + sourceProvenance), `m65` traceability | Active & verified | `IMPLEMENTED_AND_VERIFIED` |

---

## Section B — Retention Scripting & Pedagogical Storytelling

| Capability | Existing Implementation(s) | Status on Active M8.11 Path | Overall Status |
|---|---|---|---|
| 1–3s Hook opening | `content/hookEngine.ts` (`generateHooks`, `selectBestHook`) | **NOT WIRED** into M8.11; M8.7 scenes start directly with "1. Block Data..." | `PARTIALLY_IMPLEMENTED` -> **INTEGRATE** |
| Curiosity gap & open loops | `content/multiScript.ts`, `content/storyArchitect.ts`, `m77/narrativeEngine.ts` | **NOT WIRED** into M8.11 | `PARTIALLY_IMPLEMENTED` -> **INTEGRATE** |
| Pattern interrupts & visual change cues | `content/retentionEngine.ts` (`analyzeRetention`: visual change cues, flat pacing, filler, repetition) | **NOT WIRED** into M8.11 | `PARTIALLY_IMPLEMENTED` -> **INTEGRATE** |
| Emotional/educational engagement without misinformation | `content/hookEngine.ts` (`misleadingRisk` penalty), `m88/validators.ts` (semantic/scientific hard gate) | M8.8 hard gate active; M15 hook anti-clickbait not evaluated on M8.11 | `PARTIALLY_IMPLEMENTED` -> **INTEGRATE** |
| Clear educational ending & CTA | `content/storyArchitect.ts` (CTA beat) | **NOT WIRED** into M8.11 / M8.9 final scene overlay | `PARTIALLY_IMPLEMENTED` -> **UPGRADE** |

---

## Section C — Visual Direction, Motion Graphics & Mobile Readability

| Capability | Existing Implementation(s) | Status on Active M8.11 Path | Overall Status |
|---|---|---|---|
| Shot-level visual direction | `direction/director.ts` (M30.1), `m75/visualDirectorEngine.ts`, `m87/templatesAndPlanner.ts` (per-scene layout & `primaryVisualElement`) | M8.7 scene blueprints active; shot-level metadata not surfaced in M8.11 provenance | `PARTIALLY_IMPLEMENTED` -> **UPGRADE** |
| Scene variety & anti-repetition | `m89/motionGraphics.ts`, `visual/visualScore.ts` | **GAP:** All scenes of a topic draw nearly identical centerpiece boxes; A* uses bar chart instead of grid; Bitcoin uses hardcoded hash string | `PARTIALLY_IMPLEMENTED` -> **UPGRADE** |
| Camera movement & motion graphics | `m89/motionGraphics.ts` (animated cursors, pulses, orbits, fades), `m24/cinematic/`, `direction/shotRenderer.ts` | Animated FFmpeg primitives active; needs per-scene visual phase progression & real model telemetry | `PARTIALLY_IMPLEMENTED` -> **UPGRADE** |
| 2D/3D visual capabilities | `m83/` (2D/3D engine), `m44/` (software 3D rasterizer), `virtualProduction/` (M15.6V/M19), `m89/motionGraphics.ts` | M8.3 plans 2D/3D mode; M8.9 renders clean 2D procedural motion graphics (fast, zero GPU req) | `IMPLEMENTED_AND_VERIFIED` |
| Transitions & continuity | `m89/motionGraphics.ts` (`fade=t=in/out`), global timeline progress bar, consistent domain theme & `MathBits` brand | Active & verified | `IMPLEMENTED_AND_VERIFIED` |
| Typography & mobile readability | `m89/motionGraphics.ts` (Segoe UI Bold/Regular + Consolas, UTF-8 `textfile=`, Vietnamese diacritics, auto-wrap, shadow) | Active & verified | `IMPLEMENTED_AND_VERIFIED` |
| TikTok 9:16 Safe Zones | `m89/motionGraphics.ts`, `audio/audioMixEngine.ts` (safe subtitle margins) | **GAP:** Portrait captions at `y = 0.80*h` overlap TikTok's bottom UI bar (~bottom 20%); right margin doesn't protect right-side TikTok action buttons (~right 12%) | `PARTIALLY_IMPLEMENTED` -> **UPGRADE** |

---

## Section D — Audio Engineering & Synchronization

| Capability | Existing Implementation(s) | Status on Active M8.11 Path | Overall Status |
|---|---|---|---|
| Background music selection & rotation | `audio/musicLibrary.ts` (`resolveTrendEpicMusic`: local Pixabay MP3s -> Epidemic -> lavfi) + recent track exclusion in `m811/autonomousCreator.ts` | Active & verified (`music_only` policy preserved per MathBits config) | `IMPLEMENTED_AND_VERIFIED` |
| Natural narration / pronunciation / voice-music balance | `audio/audioEngine.ts`, `voicePlanner.ts`, `pronunciation.ts`, `audioMixEngine.ts`, `m78/voiceSelector.ts` | Implemented & tested in M14/M7.8; intentionally **disabled** (`audioMode: "music_only"`, `voiceUsed: false`) on MathBits M8.11 default per product spec | `IMPLEMENTED_AND_VERIFIED` (inactive under `music_only` policy) |
| Loudness normalization (`-14 LUFS`) & smooth fades | `audio/audioMixEngine.ts` (`loudnorm=I=-14`, `alimiter`, `afade`) | **GAP:** M8.9 `videoExporter.ts` did not apply `loudnorm` or `afade` when muxing music track | `PARTIALLY_IMPLEMENTED` -> **INTEGRATE / UPGRADE** |
| Music-to-motion synchronization | `audio/musicMotionSync.ts` | Active on `free-produce`; not yet wired into M8.9 music muxing | `PARTIALLY_IMPLEMENTED` |
| Audio quality verification (silence, clipping, A/V sync) | `audio/audioScore.ts` (`runAudioGates`, `detectSilenceRatio`, `detectClipping`, `probeDurationSec`) | **GAP:** Not run on M8.11 exported MP4s | `PARTIALLY_IMPLEMENTED` -> **INTEGRATE** |

---

## Section E — Editing, Captions & TikTok Export Validation

| Capability | Existing Implementation(s) | Status on Active M8.11 Path | Overall Status |
|---|---|---|---|
| 9:16 Vertical aspect ratio & H.264/AAC encoding | `m89/videoExporter.ts` (`720x1280` 9:16, `libx264`, `yuv420p`, `aac 192k`, `+faststart`) + M28 `ASPECT_PROFILES.vertical_9x16` (`1080x1920`) | Active at `720x1280 @ 24fps` (upgrade fps to 30fps for TikTok smoothness while keeping 9:16 H.264/AAC compatibility) | `IMPLEMENTED_AND_VERIFIED` -> **UPGRADE (30fps)** |
| Pacing & duration bounds | `m89/videoExporter.ts` (proportional scene durations, ~18–30s total for 3–5 scenes) + `pipeline/durationIntegrity.ts` | Active & verified | `IMPLEMENTED_AND_VERIFIED` |
| Dynamic / synced captions & companion SRT | `m89/videoLocalization.ts` (Vietnamese `buildVoiceSyncedSubtitles` + `clampSubtitleCuesToMediaCap`), `m89/motionGraphics.ts` (timed `enable='between(t,...)'`), `buildExperienceSrt` | Active & verified; needs safe-zone lift & M15.3 subtitle sync audit | `IMPLEMENTED_AND_VERIFIED` -> **UPGRADE** |
| Ending / CTA framing | `m89/motionGraphics.ts` | **GAP:** Final scene has no visual takeaway / educational CTA cue | `PARTIALLY_IMPLEMENTED` -> **UPGRADE** |
| Full MP4 integrity & frame decode | `m89/videoExporter.ts::validateExportedMp4` (FFprobe + 1 frame PNG) + `analysis/mp4DeepInspect.ts` (multi-timestamp decode, black/freeze/dup/A-V mismatch) | Basic FFprobe + 1 frame active; M15.3 multi-frame deep inspect not yet wired | `PARTIALLY_IMPLEMENTED` -> **INTEGRATE** |
| TikTok-ready export validation checklist | `m28/platformCapabilityRegistry.ts`, `m89/videoExporter.ts` | **GAP:** No unified TikTok export readiness validator checking 9:16 ratio, duration window, H.264 `yuv420p`, AAC audio, loudness, safe-zone compliance, and SRT bounds | `PARTIALLY_IMPLEMENTED` -> **INTEGRATE / UPGRADE** |

---

## Section F — Quality Gates, Analytics, M28 Distribution, M29 BI & M30 Autopilot

| Capability | Existing Implementation(s) | Status on Active M8.11 Path | Overall Status |
|---|---|---|---|
| Semantic & scientific accuracy gate | `m88/qualityEngine.ts` (15 modular validators, hard critical release gate, bounded self-repair) | Active & non-bypassable in M8.11 | `IMPLEMENTED_AND_VERIFIED` |
| Visual / audio / subtitle / hook / story / retention quality evaluation | M8.8 + M14 `audioScore.ts` + M15 `contentScore.ts` + M15.3 `mp4DeepInspect.ts` + `subtitleCalibrated.ts` | M8.8 active; M14/M15/M15.3 **NOT WIRED** into M8.11 | `PARTIALLY_IMPLEMENTED` -> **INTEGRATE** |
| M28 Distribution (TikTok packaging, metadata, format check, approval gate, ZERO auto-publish) | `server/src/distribution/` (`distributionCore`, `platformMetadataEngine`, `platformCapabilityRegistry`, `publishingAdapterFramework`) | **NOT WIRED** to M8.11; TikTok live auth = `AUTH_REQUIRED` / `NOT_CONNECTED`; `publishingDisabledByDefault: true` | `PARTIALLY_IMPLEMENTED` -> **INTEGRATE (packaging only)**; live posting `BLOCKED` |
| M29 Business Intelligence (production telemetry + real post-pub analytics) | `server/src/businessIntelligence/` (`businessIntelligenceCore`, `businessIntelligenceDataLayer`, `videoPerformanceAnalyzer`, `revenueIntelligenceEngine`) | **NOT WIRED** to read M8.11 jobs; real TikTok analytics = `NOT_CONNECTED` (`null` counters, `Missing ≠ zero`) | `PARTIALLY_IMPLEMENTED` -> **INTEGRATE (read-only M8.11 telemetry)**; live TikTok data `BLOCKED` / `NOT_CONNECTED` |
| M30 Creative Autopilot (single autonomous controller + feedback) | `server/src/autopilot/` (`autopilotCore`, `continuousProductionLoop`, `m28DistributionGovernance`, `m29FeedbackBridge`) | **NOT WIRED** to M8.11 job provenance/feedback; 1 pre-existing ASSISTED tick test failure | `IMPLEMENTED_NOT_VERIFIED` -> **INTEGRATE (feedback link only, no duplicate autopilot)** |
