# M6.8 Distributed Tracing Report

## Architecture
End-to-end distributed tracing is implemented in `M68TelemetryStore` (`server/src/m68/telemetryStore.ts`, table `m68_trace_spans`) and integrated into every M6.7.1 Create stage (`server/src/m671/service.ts`).

## Propagated Context Across All 23 Stages
Every stage span records and propagates:
- `trace_id`, `span_id`, `parent_span_id`, `correlation_id`
- `job_id`, `workflow_id`, `node_id`, `stage_name`, `kind`, `attempt`
- Separate `queue_wait_ms` vs `execution_duration_ms`
- `artifact_refs` (M6.4 artifact IDs produced by the stage)
- `status` (`RUNNING | SUCCEEDED | FAILED | BLOCKED | SKIPPED | CANCELLED`) and `error_message`

No spans are invented for skipped or unexecuted stages.

## Live Trace Evidence (Experiment G)
- Create Job: `create-1796851528416-d94f0a` (M6 Job `m6-1796851528411-86b5c4`, Workflow `wfexec-1796851542636-502d8c`)
- Trace ID: `tr-1796851528443-881e65e2c78f`
- Correlation ID: `cor-1796851528443-20db3b04`
- Measured Queue Wait: `4 ms` (strictly separated from execution duration)
- Measured Execution Duration: `43,666 ms` (spanning attempt 1 failure at `RENDER` + attempt 2 checkpoint recovery + final QC + M6.4/M6.5 packaging)

## API & Dashboard Integration
- `GET /api/m6/observability/traces` (filterable by `traceId`, `jobId`, `limit`)
- Displayed in `/m6#m68-observability` (View 5: Workflow Traces) and `/create` (Tab 7: M6.8 Trace & Recovery).

## Honest Limitation
Host-native external agent execution outside the Node.js server process is not directly inspectable without explicit host receipts; M6.8 only creates spans for real executed API/DB/M6/M4/FFmpeg work.
