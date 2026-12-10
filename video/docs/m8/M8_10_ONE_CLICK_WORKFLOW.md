# M8.10 — One-Click Create Workflow & Unified Workspace

## 1. Zero-Friction User Flow

Available directly on both `/create` (`dashboard/src/app/create/page.tsx`) and `/visual` (`dashboard/src/app/visual/page.tsx`) via `<M810OneClickExperienceCreator />`:

1. User enters a single **Topic** (e.g., `"Bitcoin Proof of Work"`, `"Thuật toán Bitcoin"`, `"Genetic Algorithm"`, `"DNA Replication"`).
2. User clicks **Create** once (optional Language, Audience Level, Experience Type, Depth, and Immediate Export live cleanly inside the collapsible **Advanced Options** drawer).
3. UI displays real **Stage Progress** (`completedStageCount / 11`), per-stage statuses, duration, cache hits, and warnings.
4. Once M8.8 approves the experience, the **Unified Workspace** unlocks:
   - **Semantic Truth & Skill Routing Trace** (domain, concepts, excluded concepts, routed Skills & engines).
   - **Unified Scene Preview & Inline Editor** (`PATCH /api/v1/universal-creator/jobs/{id}/edit` preserves stable `sceneId`s, automatically re-runs M8.8 validation, and saves a new immutable version without overwriting earlier validated versions).
   - **Unified M8.9 Export Bar** (all 8 formats showing support level & interactivity honesty; download links appear strictly after independent validation passes).
   - **Immutable Versioning** (`GET /versions`, `GET /versions/{id}`, `POST /versions/{id}/duplicate`, `POST /versions/{id}/restore`, `POST /versions/compare`).
