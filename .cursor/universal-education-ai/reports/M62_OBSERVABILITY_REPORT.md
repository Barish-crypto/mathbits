# M6.2 Workflow Observability Report (Phase L)

**Source:** `C:/Project/video/server/src/m62/executionStore.ts`, `workflowEngine.ts`

## Measured Runtime Telemetry Tracked

Every workflow execution persists complete real measurements (zero fabricated numbers):
- `execution_id`, `job_id`, `workflow_id`, `workflow_version`, `config_hash`
- Per-node `status`, `execution_mode_used`, `current_attempt`, `attempts[]` (each with `started_at`, `ended_at`, `duration_ms`, `error_category`, `retry_decision`, `artifact_ids`)
- `input_artifact_ids` & `output_artifact_ids`
- Append-only secret-redacted `events.jsonl` (`WORKFLOW_CREATED`, `WORKFLOW_VALIDATED`, `WORKFLOW_STARTED`, `NODE_READY`, `NODE_STARTED`, `NODE_SUCCEEDED`, `NODE_RETRYING`, `NODE_FAILED`, `NODE_SKIPPED`, `NODE_BLOCKED`, `LATE_RESULT_IGNORED`, `CHECKPOINT_SAVED`, `SUBWORKFLOW_STARTED`, `SUBWORKFLOW_FINISHED`, terminal status events)

In Phase O, each live 10-node workflow recorded exactly **49 structured events** and **10 persisted checkpoints** with real measured wall durations (`42,592 ms`, `40,038 ms`, `53,035 ms`).
