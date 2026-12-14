# Architectural & Change Decisions

### ADR-001 (2026-12-11) — Reuse `.overhaul/` Recovery Engine Inside Evolution Manager
- **Decision:** `UniversalEvolutionManager` composes `DurableOverhaulStateManager` (`server/src/overhaul/overhaulStateManager.ts`) instead of implementing a second checkpoint/recovery layer.
- **Rationale:** Zero duplicated state files, single source of truth for atomic JSON writes, file SHA-256 reconciliation, and cross-session resume instructions.

### ADR-002 (2026-12-11) — Never Create M9 or Duplicate Create Pipelines
- **Decision:** All future overhauls and maintenance campaigns modify existing M1–M8.11 modules in place and wire M7.1–M7.5 intelligence into M8.10/M8.11 rather than building a parallel pipeline.
- **Rationale:** Preserves backward compatibility, existing 115+ regression tests, and single One-Click Create UX.
