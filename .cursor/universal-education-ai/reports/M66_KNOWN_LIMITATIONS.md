# M6.6 Known Limitations

**Version:** M6.6  
**Date:** 2026-12-09

1. **Single-Host Local CPU Execution (`gpu_available: false`):** The current workstation has no CUDA/GPU worker pool (`gpu_workers: 0` honestly enforced). Multi-node distributed clustering (e.g., cross-machine Redis/Postgres workers) is out of scope for local-first M6.6.
2. **In-Process Worker Execution Loop:** `MultiJobAutonomousEngine` persists dispatch leases, allocations, batches, and attempt fences durably in SQLite, while worker runners execute inside the local Node process with per-job `AbortController` isolation and bounded FFmpeg/TTS child processes.
3. **M6.3 Separate Package Not Present Prior to M6.6:** As audited in `M66_AUDIT_REPORT.md`, prior milestones placed resource scheduling inside `video/server/src/m6/resourceScheduler.ts` rather than a separate `src/m63/` folder. M6.6 wraps `M6ResourceScheduler` cleanly with persistent SQLite allocations without duplicating or breaking it.
4. **Human Approval Remains External:** Sessions entering `REQUIRES_APPROVAL` and scientific reviews (`human_review_status: "NOT_VERIFIED"`) wait for explicit human operator action; automated checks never fabricate human sign-off.
5. **Pre-existing Skipped Test in `video/server`:** `1` pre-existing skipped test from prior milestones remains untouched (`1,381` total / `1,380` pass / `0` fail / `1` skip).
6. **M6.6 Scope Boundary:** Stopped cleanly after M6.6. No M6.7+, no deployment, no publishing, and no `git push`.
