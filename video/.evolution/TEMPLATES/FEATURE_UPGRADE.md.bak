# Campaign Template — Capability / Feature Upgrade (No M9)

## 1. Audit & Compatibility Check
- Verify existing M1–M8.11 modules can be extended cleanly without duplicating orchestrators, routes, schemas, or UI pages.
- Run `analyzeChangeImpact()` and verify DB migration / schema compatibility needs.

## 2. Scope & Honest Capability Registration
- Define measurable acceptance criteria and honest capability status (`IMPLEMENTED | PARTIAL | EXPERIMENTAL | UNSUPPORTED`).
- Preserve free/local-first constraints and graceful degradation.

## 3. Implementation, Checkpointing & Verification
- Implement incrementally with atomic `.overhaul/` checkpoints.
- Add unit, integration, contract, and security tests covering new behavior + run full regression slice.
- Perform Independent QA (Skill 17) and real runtime verification.

## 4. Final Report & Registry Sync
- Write immutable campaign report and update `CAPABILITY_REGISTRY.json`, `ARCHITECTURE_REGISTRY.json`, and `CHANGE_DECISIONS.md`.
