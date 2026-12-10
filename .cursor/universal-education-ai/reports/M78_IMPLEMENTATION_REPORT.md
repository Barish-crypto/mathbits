# M7.8 Implementation Report

**Milestone:** M7.8 — Universal Adaptive Audio Intelligence Engine  
**Schema Version:** `m7.8.v1`  
**Status:** **COMPLETE** (with explicit honest reporting of `UNSUPPORTED` / `NOT_VERIFIED` capabilities such as Whisper ASR, lip-sync, and human listening review).

---

## 1. Files Created & Modified

### Created (`C:/Project/video/server/src/m78/`)
- `types.ts` — Canonical `AudioDirectionPlan`, 10 narration delivery profiles, voice metadata & fallback log, scientific pronunciation contracts, pacing segments, 10 music profiles (`no_music` included), 11 SFX/sonification categories with `sonification` vs `illustrative_non_literal` disclosure, 8 audio layers, 7 mixing profiles, synchronization report, accessibility profile, audio QC evaluator (`PASS|WARNING|FAIL|NOT_VERIFIED|NOT_AVAILABLE|NOT_APPLICABLE`), bounded refinement history, and Create audio controls.
- `pronunciationEngine.ts` — Extends existing `audio/pronunciation.ts` with scientific, mathematical, Greek-letter, chemical-formula, SI-unit, algorithm & heteronym ambiguity detection (`m78-sci-lexicon-1.0.0`).
- `voiceSelector.ts` — Capability-aware voice selection & synthesis bridge strictly reusing `edgeTtsAdapter.ts` and `sapiTtsAdapter.ts`, enforcing no silent language switches, bounded timeout, cancellation, and logged provider fallbacks.
- `audioMixerSync.ts` — Real FFmpeg/FFprobe audio measurement (`ebur128`, `volumedetect`, `silencedetect`), project-owned procedural lavfi music & SFX/sonification synthesis, 7-profile adaptive FFmpeg mixer (`sidechaincompress` ducking, `loudnorm`, `alimiter=...:level=false`), authoritative timeline AV/subtitle synchronization validator, and Audio Quality Evaluator.
- `audioEngine.ts` — `AdaptiveAudioEngine` with SQLite persistence (`m78_audio_plans`), measured-duration timeline refinement, bounded adaptive audio refinement loop (max retries, preserves previous versions, never alters script meaning, never bypasses QC), duplicate request deduplication, timeline-change invalidation, bounded TTS concurrency (`maxConcurrentTtsJobs = 2`), M6.4/M6.5 provenance, and optional real MP4 muxing.
- `index.ts` — Barrel exports.
- `m78.test.ts` — Full unit, contract, API v1, and all 22 Section 21 adversarial/regression tests.
- `C:/Project/video/server/scripts/m78-live-experiments.mts` — Live validation harness executing all 8 Section 20 experiments + 4 real muxed audio+video MP4s.

### Modified (Integration Only — Zero Duplicate Engines)
- `C:/Project/video/server/src/m69/router.ts` — Wired `/api/v1/audio-intelligence/{capabilities,plan,execute,plans,plans/:id}` with RBAC (`viewer` blocked from `/execute`).
- `C:/Project/video/server/src/m69/openapi.ts` — Added all 5 M7.8 routes to `M69_V1_ROUTE_CATALOG`.
- `C:/Project/video/dashboard/src/components/CreateUnifiedStudio.tsx` — Added M7.8 Adaptive Audio Controls (`data-testid="m78-audio-controls"`) and live plan preview panel (`data-testid="m78-audio-panel"`), strictly exposing only implemented backend capabilities.
- `C:/Project/video/dashboard/src/lib/dashboardSmoke.test.ts` — Added M7.8 Create UI integration smoke assertion.

---

## 2. Reused Components
- `providers/adapters/edgeTtsAdapter.ts` (`edgeTtsHealth`, `pickEdgeVoice`, `edgeTtsSynthesize`)
- `providers/adapters/sapiTtsAdapter.ts` (`sapiTtsSynthesize`)
- `audio/pronunciation.ts` (`expandPronunciation`)
- `audio/audioScore.ts` (`detectSilenceRatio`, `probeDurationSec`)
- `utils/srtTime.ts` (`formatSrtTimestamp`), `utils/platform.ts` (`getFFmpegCommand`, `getFFprobeCommand`)
- `m64/index.js` & `m65/index.js` (provenance & traceability)
- `m69/router.ts` & `m69/openapi.ts` (API v1 & RBAC)
