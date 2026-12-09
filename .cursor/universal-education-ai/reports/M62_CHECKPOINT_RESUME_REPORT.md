# M6.2 Checkpoint & Resume Report (Phase I)

**Source:** `C:/Project/video/server/src/m62/workflowEngine.ts` (`persistCheckpoint`, `resumeExecution`), `executionStore.ts`  
**Tests:** `src/m62/m62.test.ts` + Phase O Controlled Pause & Resume Test

## Checkpoint Schema & M6.1 Integration

Every completed node writes a persistent `WorkflowCheckpointRecord` (`checkpoints.json`) containing:
`checkpoint_id`, `workflow_id`, `workflow_version`, `execution_id`, `job_id`, `node_id`, `node_status`, `input_artifact_refs`, `output_artifact_refs`, `config_hash`, `attempt_number`, `completed_at`, and mirrors `wf:<nodeId>` into M6.1 `M6JobControlPlane.addCheckpoint()`.

## Resume Verification Procedure

1. Loads persisted `execution.json` from disk.
2. Verifies `workflow_version` and SHA256 `config_hash`; if incompatibly changed, marks execution **`BLOCKED`** without corrupting state.
3. For every `SUCCEEDED` node with `output_artifact_ids`, runs `M6ArtifactRegistry.verifyArtifact(id)` (recomputes SHA256 on disk). If corrupted, resets node cleanly to `PENDING` (`current_attempt = 0`) instead of reusing corrupted bytes.
4. Skips verified completed nodes (zero redundant re-execution) and resumes only remaining runnable nodes.

## Evidence

- Unit test verified: normal resume skipped `s1` (`counts.s1 === 1`); tampering `s1` artifact blob on disk forced clean rerun (`counts.s1 === 3`); bumping workflow to `2.0.0` marked resume `BLOCKED`.
- Live Phase O Controlled Resume Test (`jobId: m6-1796826028273-6cce38`, `executionId: wfexec-1796826028275-d620ea`): paused after `research_plan` (`PAUSED`) → resumed to `COMPLETED` with `resumedTopicUnderstandingAttempts === 1`.
