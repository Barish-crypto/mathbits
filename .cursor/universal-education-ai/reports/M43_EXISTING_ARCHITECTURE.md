# M4.3 Existing Architecture Snapshot (Pre-M4.3)

Date: 2026-12-09

## 1. Two-Repository Layout

1. **UEAI Core (`C:/Project/.cursor/universal-education-ai/`)**
   - **M1**: `src/registry.ts` (15 canonical skills), `src/router.ts`, `src/contract.ts`, `src/execution.ts`.
   - **M2 / M2.1 / M2.2**: `src/orchestrator/` (DAG task decomposition, skill loading, artifact handoff, supervisor gates), `src/bridge/` (honest execution receipts), `src/host/` (host-mediated protocol).
   - **M3**: `src/knowledge/` (`KnowledgeService`, `KnowledgeStore`, ontology, graph, sources, evidence, versioned claims, contradiction detection).
   - **M4 (Merge Sort prototype)**: `src/video/` (file-based JSON job store + Merge Sort 16:9 script delegation).

2. **MathBits Video Application (`C:/Project/video/`)**
   - **Backend (`video/server/`)**:
     - `src/db/`: `node:sqlite` (`data/reel_factory.db`) storing `video_jobs`, `workflows`, `render_jobs`, `provider_quota`, `daily_video_output`, etc.
     - `src/domains/` (**M4.2**): Single `DomainPlugin` registry (`registry.ts`) with 10 domain plugins and lavfi-based `renderDomainClipMp4()`.
     - `src/rendering/` (**M4.1 / M4.1.1**): Encode profiles (`1080x1920@30fps`), ASS bottom subtitles (`m41Subtitles.ts`), voice/music mixing (`audioMix.ts`), quality gates (`m41QualityGate.ts`, `sharedFfprobeGate.ts`).
     - `src/direction/`: `shotRenderer.ts` (with `@xnct.official` bottom watermark), `algorithmViz.ts`, `cinematicQa.ts` (ffprobe + signalstats + blackdetect + freezedetect + scdet).
     - `src/audio/`: `AudioIntelligenceEngine` (edge_tts / sapi_tts + local Pixabay music rotation), `audioScore.ts` (silencedetect + volumedetect).
     - `src/workflows/freeLivePipeline.ts`: Existing MathBits vertical reel producer (`music_only` default, 15–120s).
     - `src/api/routes.ts`: HTTP API with Bearer JWT authentication.
   - **Frontend (`video/dashboard/`)**:
     - Next.js App Router on `:3002`, proxying to backend `:3000` via `src/lib/backend.ts` (`proxyToBackend`).

## 2. Disconnected Seams Identified Before M4.3

1. **Knowledge ↔ Video Seam**: M3 `KnowledgeService` existed only inside `C:/Project/.cursor/universal-education-ai/src/knowledge/` and was not wired into `video/server` domain video generation or claim-to-scene traceability manifests.
2. **Unified Stage Orchestration Seam**: `video/server` had `freeLivePipeline.ts` (monolithic async function) and `UEAI` had `src/video/pipeline.ts` (Merge-Sort-only JSON state machine). Neither provided a 17-stage dependency-aware topic-to-video orchestrator with per-stage timestamps, retry policy, resume-from-checkpoint, cancellation, and SHA256-versioned artifacts in SQLite.
3. **Authoritative Timeline Seam**: Domain states (`DomainTimeline`), narration segments, and subtitle cues were generated independently in separate modules rather than derived from a single authoritative scene timeline contract.
4. **Cross-Domain Live Production Seam**: M4.2 validated domain clip renders via standalone scripts; there was no persistent job API (`/api/m43/jobs`) or dashboard view to create, start, cancel, resume, and inspect full evidence-traced universal topic-to-video jobs.
