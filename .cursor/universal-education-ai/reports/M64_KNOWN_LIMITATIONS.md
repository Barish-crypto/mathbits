# M6.4 Known Limitations & Honesty Ledger

**Version:** M6.4  
**Date:** 2026-12-09

| Area | Status | Honest Limitation |
|---|---|---|
| **M6.3 Standalone Intelligent Resource Scheduler** | `PARTIAL` | No dedicated `src/m63/` milestone package existed in the repo at audit time; M6.4 integrates with the real M6.0 `M6ResourceScheduler` (`src/m6/resourceScheduler.ts`) for host free-RAM telemetry and implements verified standalone 5-condition cache validation without inventing non-existent M6.3 APIs. |
| **Local-First Storage Scope** | `IMPLEMENTED` (Local) | Only local CAS filesystem (`LocalFilesystemStorageAdapter`), safe existing project root (`ExistingProjectStorageAdapter`), and local SQLite (`DatabaseSync`) are implemented. Paid cloud object storage (S3/GCS/R2) is intentionally excluded per local-first free rules. |
| **Legacy Flat M6 Artifact Registry** | Coexists | `src/m6/artifactRegistry.ts` (`outputs/m6/artifacts/registry.json`) is preserved untouched so M6.0/M6.1/M6.2 callers and regression tests stay 100% green; M6.4 introduces the SQLite-backed `UniversalArtifactRegistry` additively under `/api/m6/registry/*`. |
| **Image Color Profile Depth** | Header-Level | Built-in image probing extracts exact PNG/JPEG/GIF/BMP dimensions and basic color space (`rgb`, `rgba`, `ycbcr`, `grayscale`); ICC embedded profile parsing is not inferred when absent. |
| **Human Approval Workflow** | Manual Action | Artifacts default to `approval_status: "NOT_APPROVED"`; human approval requires an explicit authenticated non-viewer `set_approval` action and is never auto-granted by automated QC. |
| **M6.5+ Boundary** | Out of Scope | Deployment, publishing, multi-node distributed replication, and M6.5+ milestones are intentionally omitted per M6.4 stop boundary. |
