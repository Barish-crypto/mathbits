# M5 Prerequisite Matrix (Phase A)

**Date:** 2026-12-09

| Requirement | Existing Capability | Status | Exact Source / Gap |
|-------------|---------------------|--------|--------------------|
| M1 Canonical 15-Skill Registry | `universal-education-ai/src/registry.ts` + `cli-audit.ts` | `IMPLEMENTED` | `15/15` canonical `SKILL.md` verified on disk |
| M2/M2.1/M2.2 Multi-Agent Contracts & Honest Receipts | `universal-education-ai/src/{orchestrator,bridge,host}/*` | `IMPLEMENTED` | Node cannot invoke Cursor Task natively; honest receipts required |
| M3 Knowledge, Sources, Claims, Contradictions, Versioning | `universal-education-ai/src/knowledge/*` | `IMPLEMENTED` | JSON persistence + immutable claim revisions |
| M4.1.1 FFmpeg Encode, TTS, Subtitles, FFprobe QC | `video/server/src/{rendering,audio,m43/qualityGates}.ts` | `IMPLEMENTED` | CPU libx264 1080×1920@30fps, AAC 48kHz, free edge-tts/SAPI |
| M4.2 Exp A (`derivative_tangent`) | `video/server/src/domains/plugins/mathematics.ts` | `IMPLEMENTED` | Verified secant-to-tangent + `f'(x)=2x-2` |
| M4.2 Exp B (`energy_conservation`) | `video/server/src/domains/plugins/physics.ts` | `PARTIAL` | Exists in M4.2 (`E=mgh+½mv²`); needs M4.4 dedicated motion builder |
| M4.2 Exp C (`photosynthesis`) | `video/server/src/domains/plugins/biology.ts` | `UNSUPPORTED` (gap to add) | Missing concept in `biology.ts`; add `PARTIAL` chloroplast + light/Calvin model |
| M4.3 16-Stage Pipeline, SQLite, Resume, Cancel, SHA256 | `video/server/src/m43/*` | `IMPLEMENTED` | Persists 31+ artifacts/job including `qc_report.v1.json` & `traceability_manifest.v1.json` |
| M4.4 Scene Graph, 2D/3D Render, Sync Check | `video/server/src/m44/*` | `IMPLEMENTED` | CPU RGBA 2D + Z-buffer 3D; add `energy_conservation` + `photosynthesis` builders |
| M4.5 AI Director, Multi-Variant, Refinement, Comparison | `video/server/src/m45/*` | `IMPLEMENTED` | Persisted live jobs in `outputs/m45/` usable as real historical dataset for Phase G |
| Non-LMS Video Platform Boundary | `video/dashboard/src/app/*` | `IMPLEMENTED` | Zero student/classroom/grading modules |
| Real Audience Engagement Analytics | None connected | `UNSUPPORTED` | Must never fabricate views/retention/learning effectiveness |
