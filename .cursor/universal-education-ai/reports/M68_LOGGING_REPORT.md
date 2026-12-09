# M6.8 Structured Logging Report

## Implementation
Implemented in `M68TelemetryStore` (`server/src/m68/telemetryStore.ts`, table `m68_structured_logs` + rotated JSONL files under `server/outputs/m68_logs/`).

## Capabilities Delivered
- Levels: `DEBUG`, `INFO`, `WARN`, `ERROR`, `CRITICAL`.
- Multi-dimension search (`GET /api/m6/observability/logs` & `searchLogs()`):
  - `job_id`, `workflow_id`, `node_id`, `worker_id`, `artifact_id`, `trace_id`, `component`, `error_category`, `level`, `since`, `until`, free-text `q`, and bounded `limit`.
- Secret Redaction (`redactSensitiveText`, `redactSensitiveObject`, `serializeSafeError`):
  - Scrubs `Bearer ...` tokens, JWT strings, `sk-...` API keys, `api_key=...`, `password=...`, `secret=...`, `token=...`, `access_token`, and sensitive nested JSON keys before both DB write and JSONL file write.
- Duplicate suppression window: collapses identical noisy bursts within a short window while incrementing `duplicate_count` without dropping distinct events.
- Log rotation & bounded storage:
  - Rotates JSONL files when size exceeds `maxLogFileBytes` across bounded rotated generations (`maxRotatedFiles`).
  - `enforceLogRetention(maxNonAuditOverride?)` caps non-audit DB rows while **strictly preserving all `is_audit = 1` audit and security records**.

## Verification
- Unit tests in `server/src/m68/m68.test.ts` verified Bearer JWT redaction, `sk-proj-...` redaction, password redaction, nested object secret scrubbing, multi-field search, and audit-preserving retention pruning (`maxNonAuditOverride=0` pruned non-audit logs while retaining `is_audit=true`).
