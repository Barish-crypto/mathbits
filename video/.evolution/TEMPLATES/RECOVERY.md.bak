# Campaign Template — Interrupted Work Recovery & Safe Resume

## 1. Authoritative Reconciliation (Do Not Trust Stale Checkpoints Blindly)
- Run `UniversalEvolutionManager.resumeFromCheckpoint()` (delegates to `.overhaul/reconcileAndPlanResume()`).
- Inspect actual Git status and compare disk file SHA-256 hashes against recorded checkpoint hashes.

## 2. Conflict & Partial-Work Handling
- Never overwrite newer valid edits on disk with an older checkpoint.
- Reclassify any `VERIFIED` task whose files changed or lacks evidence to `NEEDS_REVIEW`.
- Inspect partially modified files and rerun only interrupted tests before continuing.

## 3. Resume Execution
- Skip authentically `VERIFIED` tasks; do not duplicate completed code.
- Continue from the earliest incomplete dependency, updating atomic checkpoints after each verified unit.

## 4. Final QA & Memory Update
- Run full regression verification + Independent QA (Skill 17), write immutable report, and update `.evolution/`.
