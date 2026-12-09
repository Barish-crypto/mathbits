# M6.8 Telemetry Report

## Overview
M6.8 implements a unified, SQLite-backed, append-only telemetry store (`server/src/m68/telemetryStore.ts`) shared across M4 and M6 without duplicating M6.1's `M6JobControlPlane` audit store.

## Data Model (`TelemetryEvent`)
Defined in `server/src/m68/types.ts` and persisted to `m68_telemetry_events` in `reel_factory.db`:
- `event_id`, `timestamp`, `event_type`, `severity`, `source_component`, `subsystem`
- Correlation & execution context: `job_id`, `batch_id`, `workflow_execution_id`, `node_execution_id`, `worker_id`, `artifact_id`, `template_id`, `correlation_id`, `trace_id`, `span_id`, `parent_span_id`, `attempt`, `duration`, `outcome`, `attributes`

Supported event types: `STRUCTURED_LOG`, `METRIC`, `TRACE_SPAN`, `JOB_EVENT`, `WORKFLOW_EVENT`, `RESOURCE_OBSERVATION`, `WORKER_HEARTBEAT`, `ARTIFACT_INTEGRITY`, `SCIENTIFIC_VALIDATION`, `RENDER_EVENT`, `QC_EVENT`, `RECOVERY_EVENT`, `INCIDENT_EVENT`.

## Immutability & Hygiene
- Events are append-only (`INSERT`), never overwritten or deleted for historical jobs.
- Sensitive fields in `attributes` are scrubbed via `redactSensitiveObject()` before persistence.
- Indexed on `(job_id, timestamp)`, `(trace_id, timestamp)`, and `(event_type, timestamp)` for fast query lookup.

## Live Verification Evidence
- Verified in `server/src/m68/m68.test.ts` (2/2 telemetry/logging tests pass) and Experiment G (`create-1796851528416-d94f0a`, `trace_id=tr-1796851528443-881e65e2c78f`, `correlation_id=cor-1796851528443-20db3b04`).
- Exposed via `GET /api/m6/observability/overview` and `GET /api/m6/observability/jobs/:id`.
