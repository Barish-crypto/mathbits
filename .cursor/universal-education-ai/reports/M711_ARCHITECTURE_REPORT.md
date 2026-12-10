# M7.11 — Unified One-Click Architecture Report
**Date:** 2026-12-10

## 1. Zero-Duplication Authoritative Architecture
M7.11 connects the existing verified subsystems behind **one canonical entry point** (`POST /api/v1/jobs` & `/api/create/jobs` -> `M671UnifiedCreateService` -> `CreateUnifiedStudio.tsx` & `/jobs/[id]`) without creating a second job-control plane, workflow engine, scheduler, renderer, artifact registry, or competing Create page.

```text
USER (Topic -> Single Click "CREATE VIDEO")
   │
   ▼
CreateUnifiedStudio.tsx (/create — One-Click Hero + Optional Collapsed Preferences)
   │  POST /api/create/jobs  (or canonical POST /api/v1/jobs)
   ▼
M6.10 Security & Abuse Limits (JWT, RBAC, Prompt-Injection Sanitizer, Idempotency)
   │
   ▼
M6.7.1 Unified Create Service (M671UnifiedCreateService)
   ├── M6.1 Job Control Plane + M6.6 Multi-Job + M6.3 Resource Scheduler + M6.7 Template Engine
   └── M6.2 Executable 23-Node DAG (wf-m671-unified-create)
         ├── TOPIC_UNDERSTANDING ──► M7.11 Bridge ──► M7.10 Production Brain (M7.1–M7.8) + Disk-Verified M1 Skills
         │                           └── Persisted to M6.4 Artifact Registry (m710_production_intelligence_plan)
         ├── DOMAIN_DETECTION -> RESEARCH -> EVIDENCE_VALIDATION -> Conditional Domain Checks -> SCRIPT -> STORYBOARD -> VISUALS -> AUDIO -> SUBTITLES -> RENDER
         │                           └── Executed by M6ToM4ProductionAdapter -> M4.2/M4.3/M4.4 + FFmpeg + live Edge-TTS
         ├── QUALITY_CONTROL ──────► M7.11 Bridge ──► M7.9 Educational Quality Optimization & Hard Gate
         │                           └── Evaluates actual rendered MP4 + claims + script + subtitles; bounded repair; blocks on BLOCKED
         │                           └── Persisted to M6.4 Artifact Registry (m79_educational_quality_report)
         └── ARTIFACT_REGISTRATION & FINAL_PACKAGE ──► M6.4 SHA256 + FFprobe Verify + M6.5 10-Link Provenance
   │
   ▼
Unified Result (/create live card + /jobs/[id] M69UnifiedJobDetail)
(Playable MP4 · Download · SHA256 · FFprobe · Subtitles · Script · Storyboard · Sources · M7.9 Quality · M7.10 Plan · 4-Bucket Verification)
```

## 2. Ownership Boundaries Preserved
- **M7.1–M7.10:** Decides topic understanding, strategy, explanation, narrative, visual/simulation routing, audio profile, and educational quality optimization.
- **M6.1–M6.10:** Authoritative owner of jobs, DAG workflows, resource scheduling, CAS artifacts, traceability, observability/recovery, API v1, and security.
- **M4.1–M4.5:** Authoritative owner of domain visuals, script/storyboard assembly, audio synthesis/mixing, subtitles, and FFmpeg MP4 rendering.
- **M1–M3 & 15 Skills:** Skills resolved from real disk (`C:/Project/video/.cursor/skills/*/SKILL.md`); Node runtime never fabricates Cursor host-agent receipts (`LOCAL_ENGINE_EXECUTION_NO_FABRICATED_CURSOR_AGENT_RECEIPTS`).
