# M5 Existing System Architecture Snapshot (Phase A)

**Date:** 2026-12-09

## Layered Architecture (M1 → M4.5)

```
┌──────────────────────────────────────────────────────────────────────┐
│ Dashboard (Next.js 14, C:/Project/video/dashboard)                   │
│   /create (Evidence Mode), /m43 (Orchestrator), /m45 (AI Director)   │
└───────────────────────────────┬──────────────────────────────────────┘
                                │ proxyToBackend (/api/m43/*, /api/m45/*)
┌───────────────────────────────▼──────────────────────────────────────┐
│ Video Server (Node/TS, C:/Project/video/server)                      │
│   M4.5 AI Director (src/m45/): Plan · Narrative · Visual · Cinema    │
│        Adaptive Composer · Variants · Eval · Refinement · Comparison │
│   M4.3 Orchestrator (src/m43/): 16-stage SQLite pipeline · QC · M3   │
│   M4.4 Visual/Motion (src/m44/): SceneGraph · 2D RGBA · 3D Z-buffer  │
│   M4.2 Domain Plugins (src/domains/): Math · Physics · Bio · Algos   │
│   M4.1.1 Rendering/Audio: FFmpeg libx264 · AAC 48kHz · edge-tts/SAPI │
└───────────────────────────────┬──────────────────────────────────────┘
                                │ M3 KnowledgeService + 15 SKILL.md
┌───────────────────────────────▼──────────────────────────────────────┐
│ UEAI Package (C:/Project/.cursor/universal-education-ai)             │
│   M1 Registry/Router · M2/M2.1/M2.2 Orchestrator/Bridge/Host         │
│   M3 Knowledge Engine (Ontology · Graph · Sources · Claims · Ver.)   │
└──────────────────────────────────────────────────────────────────────┘
```

## Existing Artifact Storage

- `video/server/outputs/m43/` — M4.3 standalone production jobs & SQLite DB
- `video/server/outputs/m44/` — M4.4 standalone render benchmarks
- `video/server/outputs/m45/` — M4.5 multi-variant Director jobs (`director_job.json`, `m43_jobs/<id>/artifacts/{qc_report,traceability_manifest,m44_render_metrics}.v1.json`, `m45_live_experiments_summary.json`) — provides **real historical production records** for M5 Phase G Production Intelligence!
