# M8.11 — Architecture

## Overview

M8.11 wraps the verified M7.9–M7.10, M8.1–M8.10, M13–M15, and 17-Skill platform in a **zero-configuration autonomous creation layer** without creating any duplicate engines.

```
Normal User Website (/ and /create)
   └── EXACTLY ONE button: CREATE (M811AutonomousCreator.tsx)
           │  POST /api/v1/autonomous-creator/create (body: {}, Idempotency-Key)
           ▼
Next.js API v1 Proxy (/api/v1/[...path]/route.ts) ──► Express M6.9 Router (/api/v1/autonomous-creator/*)
           │
           ▼
M811AutonomousCreatorService (server/src/m811/autonomousCreator.ts)
   ├── Atomic Per-Tenant Creation Lock + Idempotency Index + Crash Recovery Sweep
   ├── Autonomous Topic Selector (topicAndResearch.ts -> readBrandPreference, brandTopicCandidates, topicSimilarity)
   ├── Autonomous Research & Fact Verification (topicAndResearch.ts -> nicheSpokenFacts, domain checks)
   ├── M810UniversalExperienceCreator (11-stage orchestrator, M7.9/M7.10 semantics, 17 Skills on disk)
   │      ├── M8.1–M8.6 Visualizations, Simulations, 2D/3D Planner, Math/Algo/Science Labs, Controller
   │      ├── M8.7 Multi-Modal Experience Composer
   │      └── M8.8 15-Validator Quality Engine & Bounded Self-Repair Loop
   ├── M8.9 Real FFmpeg 9:16 Video Renderer + FFprobe & Frame Decode Validator (M13–M15 infra)
   ├── M8.9 Standalone Offline Experience Packager
   └── Immutable Job-Linked Artifact Store (SHA-256 verified, tenant-isolated)
```

## Preserved Developer / Admin Interfaces

- `/studio` — Full multi-engine developer Create Studio (`CreateUnifiedStudio`, `M810OneClickExperienceCreator`, M4/M6 form)
- `/studio-home` — Legacy MathBits home console
- `/visual`, `/m6`, `/m5`, `/m45`, `/m43`, `/dashboard`, `/jobs`, `/knowledge`, `/settings` — Preserved unchanged for engineering/ops teams.
