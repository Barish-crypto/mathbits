# M6.2 Workflow Domain Model Report (Phase B)

**Source:** `C:/Project/video/server/src/m62/types.ts`

## Implemented Strongly Typed Contracts

- **`WorkflowDefinition`**: `id`, `name`, `description`, `version`, `nodes`, `edges`, `input_schema`, `output_schema`, `execution_policy`, `resource_requirements`, `timeout_policy`, `retry_policy`, `validation_rules`, `created_at`, `updated_at`.
- **`WorkflowNode`**: `id`, `name`, `type`, `description`, `handler_key`, `input_contract`, `output_contract`, `dependencies`, `execution_mode`, `timeout_ms`, `retry_policy`, `condition`, `resource_requirements`, `failure_policy`, `validation_policy`, `optional`, `subworkflow`.
- **`WorkflowEdge`**: `id`, `from`, `to`, `dependency_type` (`DATA` | `CONTROL` | `OPTIONAL` | `CONDITIONAL`), `condition`.
- **Node Types (8/8)**: `TASK`, `CONDITION`, `PARALLEL`, `JOIN`, `VALIDATION`, `APPROVAL`, `CHECKPOINT`, `SUBWORKFLOW`.
- **Execution Modes (5/5 with honest capabilities)**:
  - `LOCAL` (`IMPLEMENTED`)
  - `EXTERNAL_FREE_SERVICE` (`IMPLEMENTED` — free Edge-TTS with local SAPI fallback)
  - `MANUAL_APPROVAL` (`IMPLEMENTED` — pauses cleanly in `WAITING`)
  - `SEQUENTIAL_FALLBACK` (`IMPLEMENTED` — bounded single-slot fallback)
  - `HOST_AGENT` (`PARTIAL` — engine explicitly blocks with `PERMANENT` error if invoked without a real injected host bridge/handler; never fabricates live host execution).
- **Workflow States (12/12)**: `CREATED`, `VALIDATING`, `READY`, `RUNNING`, `WAITING`, `PAUSED`, `CANCELLING`, `CANCELLED`, `COMPLETED`, `FAILED`, `BLOCKED`, `PARTIAL`.
- **Node States (10/10)**: `PENDING`, `READY`, `RUNNING`, `WAITING`, `SUCCEEDED`, `FAILED`, `SKIPPED`, `RETRYING`, `CANCELLED`, `BLOCKED`.
