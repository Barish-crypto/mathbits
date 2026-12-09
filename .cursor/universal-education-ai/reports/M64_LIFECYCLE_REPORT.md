# M6.4 Artifact Lifecycle Report (Phase I)

**Source:** `C:/Project/video/server/src/m64/registry.ts` (`VALID_LIFECYCLE_TRANSITIONS`, `transitionLifecycle`, `deleteArtifactSafely`)

## Enforced 8-State Lifecycle Machine

States: `CREATED` · `REGISTERED` · `VALIDATING` · `VALID` · `INVALID` · `ARCHIVED` · `DELETION_PENDING` · `DELETED`.

Storage classes supported: `temporary`, `validated`, `production`, `final_deliverable`, `archived`.

## Safety Rules Verified

- Illegal transitions (e.g., mutating a `DELETED` artifact) are rejected with explicit errors.
- Deletion of referenced artifacts (`activeDependents.length > 0`) is rejected with HTTP `409` unless policy explicitly passes `allowReferenced: true`.
- Immutable metadata & audit history (`m64_artifact_audit`) are preserved after `DELETED`.
- External user/project files (`external_protected = true`) are **never** unlinked on disk during registry deletion (verified in `m64.test.ts`: `fs.existsSync(srtPath) === true` after `deleteArtifactSafely`).
