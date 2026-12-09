# M6.8 Checkpoint & Partial Recovery Report

## Implementation
Implemented in `M68AutonomousRecoveryEngine.validateCheckpointForResume()` (`server/src/m68/recoveryEngine.ts`) integrated with M6.1 `M6JobControlPlane`, M6.2 `UniversalWorkflowEngine`, M6.4 `UniversalArtifactRegistry`, M6.5 `UniversalKnowledgeTraceabilityEngine`, and M6.7 `UniversalTemplateEngine`.

## Eight Pre-Resume Validation Checks
Before resuming any job or node:
1. `job_state_ok` — verifies M6.1 job exists and is neither `CANCELLED` nor `COMPLETED`.
2. `workflow_checkpoint_ok` — verifies M6.2 execution exists, is not `CANCELLED`, and collects `SUCCEEDED` upstream node checkpoints.
3. `artifact_hashes_ok` — runs M6.4 `verifyArtifact()` SHA256 integrity checks across all persisted job artifacts.
4. `dependency_versions_ok` — validates monotonic artifact versions (`>= 1`).
5. `knowledge_fresh_ok` — runs M6.5 `evaluateJobTraceability()` and blocks if any claim has `verification_status === "CONTRADICTED"` or `scientific_gate.gate_decision === "BLOCKED"`.
6. `template_version_ok` — validates persisted template version consistency.
7. `resource_available_ok` — checks measured free RAM & disk before resuming.
8. `idempotency_ok` — verifies replay safety and registers attempt number for stale-result rejection.

## Live Evidence
- **Experiment C (`C_CHECKPOINT_RESUME`)**:
  - Verified visualization checkpoint artifact `uart-1796851526878-4ebf7b3b` (`sha256: 689398b0457d6e682c060d4bdf0271f7bce339b6d2751a8cb8449dc7a4f98774`).
  - Downstream `AUDIO` interrupted → M6.8 resumed `["AUDIO", "TIMELINE", "RENDER", "QUALITY_CONTROL"]` while preserving `["RESEARCH", "SCIENTIFIC_VALIDATION", "SCRIPT", "STORYBOARD", "VISUALIZATION"]` with `upstream_regenerated: false` and identical post-resume SHA256.
- **Experiment G (`G_CREATE_E2E_RECOVERY`)**:
  - Create job `create-1796851528416-d94f0a` failed at `RENDER` on attempt 1 → M6.8 recovery `rec-1796851542546-b21aee96` preserved all 16 verified upstream stages (`CREATE_VALIDATION`..`TIMELINE`), regenerated `RENDER`, re-ran QC, and verified final MP4 SHA256.
