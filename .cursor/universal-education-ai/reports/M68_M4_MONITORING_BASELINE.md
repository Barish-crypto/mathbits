# M6.8 — M4 Production Engine Monitoring Baseline

**Date:** 2026-12-10  
**Audited Paths:** `server/src/domains/`, `server/src/m43/`, `server/src/m44/`, `server/src/m45/`, `server/src/m5/`, `server/src/m671/m4Adapter.ts`

## Current M4 Monitoring Coverage (Pre-M6.8)

| M4 Production Capability | Actual Runtime Mechanism | Observable Today? | Baseline Gap |
|---|---|---|---|
| **Research & Evidence** | `m5/researchEngine.ts` + `m43/knowledgeBridge.ts` | Partial (count stored on job JSON) | No centralized duration/failure/source metrics or trace spans |
| **Scientific Validation** | `m42` invariants + `m43` scientific gate | Yes (on job record) | Not emitted as structured telemetry events or P1/P2 scientific incidents |
| **Script & Storyboard** | `m43/orchestrator.ts` + `m45/aiDirector.ts` | Partial (stage timings in M4.3 SQLite) | No revision count, unsupported-claim metric, or cross-job aggregation |
| **Domain Plugins & Visualization** | `domains/index.ts` + `m44/` scene graph | Partial (per-job stage status) | Unsupported domain occurrences not tracked as metrics/diagnostics |
| **Animation** | `m44/` frame synthesis | Partial | Frame count / motion validation failures not recorded in unified metrics |
| **Audio & Subtitles** | Local TTS + FFmpeg mix + SRT/ASS writer | Partial (`subtitles_srt` parsed on result) | No silence/decoding failure counter or out-of-range cue metric aggregation |
| **FFmpeg Rendering & FFprobe** | `child_process` FFmpeg/FFprobe in `m43` + `m64` | Per-artifact probe only | No FFmpeg exit-code metric, bitrate/codec history, or live subprocess count |
| **Quality Control** | Separate Scientific QC + Technical QC + Human `NOT_VERIFIED` in `m671/service.ts` | Yes (per Create job) | No cross-job QC dashboard aggregation or failed-gate telemetry stream |
