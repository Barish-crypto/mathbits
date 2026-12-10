# M7.8 Architecture Audit Report (Phase 0)

**Audit Date:** 2026-12-10  
**Audited Roots:** `C:/Project/video/` & `C:/Project/.cursor/universal-education-ai/`

---

## 1. Existing Audio Infrastructure Audited

| Component | Actual Source Path | Actual Capabilities | Status | Reuse in M7.8? |
|---|---|---|---|---|
| **Edge TTS Adapter** | `video/server/src/providers/adapters/edgeTtsAdapter.ts` | Python `edge_tts` synthesis (`vi-VN-HoaiMyNeural`, `en-US-JennyNeural`, chunking, rate control, VTT timestamps) | `IMPLEMENTED` (`edge_tts` installed) | **YES** (primary neural TTS when online) |
| **Windows SAPI Adapter** | `video/server/src/providers/adapters/sapiTtsAdapter.ts` | Offline Windows `System.Speech` WAV->MP3 synthesis (`Microsoft David Desktop` en-US Male, `Microsoft Zira Desktop` en-US Female) | `IMPLEMENTED` (offline local fallback) | **YES** (guaranteed local fallback) |
| **Pronunciation Prep** | `video/server/src/audio/pronunciation.ts` | Basic VI/EN IT acronym expansion + pause insertion | `PARTIAL` (no scientific/math/chemistry/Greek dictionary) | **YES** (extended by M7.8 scientific pronunciation engine) |
| **Local Music & SFX Library** | `video/server/src/audio/musicLibrary.ts` | Procedural FFmpeg `lavfi` beds & SFX with explicit project-owned free license attribution | `IMPLEMENTED` | **YES** (zero scraped copyrighted audio) |
| **Audio Mix Engine** | `video/server/src/audio/audioMixEngine.ts`, `rendering/audioMix.ts` | FFmpeg `sidechaincompress` ducking, `loudnorm`, limiter, fade-in/out | `IMPLEMENTED` | **YES** (extended by M7.8 7-profile adaptive mixer & EBU R128 verifier) |
| **Audio Quality & Score** | `video/server/src/audio/audioScore.ts`, `productionQa/audioQualityInspector.ts` | FFprobe duration, FFmpeg `silencedetect`, `volumedetect` clipping check; ASR marked `NOT_CONNECTED` | `IMPLEMENTED` | **YES** (extended with EBU R128 integrated LUFS & AV/subtitle sync verifier) |
| **M7.4 / M7.5 / M7.7** | `server/src/m74/`, `m75/`, `m77/` | `ExplanationPlan`, `VisualDirectionPlan`, `NarrativePlan` + M4.3 `M43EducationalScript` & `M43Storyboard` | `COMPLETE` | **YES** |
| **M7.6 Simulation** | `server/src/m76/types.ts`, `numericalMethods.ts` | Deterministic solvers only (no `simulationEngine.ts` yet) | **`PARTIAL`** | **PARTIAL** (honestly reported) |
| **M6.2–M6.10 OS Spine** | `server/src/m62/`..`m610/` | DAG validator, M6.3 scheduler, M6.4 CAS registry, M6.5 traceability, M6.9 API v1, `CreateUnifiedStudio.tsx` | `COMPLETE` | **YES** |

---

## 2. Actual Probed Host Audio Runtime & Providers (2026-12-10)

- **FFmpeg / FFprobe:** `9.1-full_build`
  - Encoders verified: `aac`, `aac_mf`, `libmp3lame`, `libopus`, `pcm_s16le`
  - Filters verified: `amix`, `ebur128`, `loudnorm`, `sidechaincompress`, `silencedetect`, `volumedetect`, `afade`, `adelay`
- **Python `edge_tts`:** Installed (`True`) — supports `en-US-*`, `vi-VN-*`, etc. when network is reachable.
- **Windows SAPI (`System.Speech`):** Installed offline (`Microsoft David Desktop [en-US, Male]`, `Microsoft Zira Desktop [en-US, Female]`).
- **Uninstalled / Unsupported TTS & ASR:** `pyttsx3`, `gtts`, `piper`, `kokoro`, `soundfile`, `whisper`, `elevenlabs` (`NOT_INSTALLED` / `NOT_CONFIGURED`).
- **Lip-Sync Validation:** `UNSUPPORTED` (never claimed).

---

## 3. Architectural Integration Decision

Create `C:/Project/video/server/src/m78/` as the canonical **Universal Adaptive Audio Intelligence Engine (`m7.8.v1`)** that:
1. Reuses `edgeTtsAdapter.ts`, `sapiTtsAdapter.ts`, `musicLibrary.ts`, `audioScore.ts`, `m44/renderer.ts`, M7.7 `NarrativePlan`, M7.5 `VisualDirectionPlan`, M6.2/M6.3/M6.4/M6.5/M6.9.
2. Never creates a duplicate TTS engine, timeline engine, or video renderer.
3. Enforces strict provenance, license gating (`LICENSE_UNKNOWN` blocked from distribution approval), real FFmpeg/FFprobe EBU R128 loudness + peak + clipping + silence measurement, authoritative timeline AV/subtitle synchronization, bounded adaptive audio refinement, and honest `NOT_VERIFIED` separation for human listening & ASR naturalness.
