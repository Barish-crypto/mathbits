# M6.8 Incident Management Report

## Implementation
Implemented in `M68IncidentRcaEngine` (`server/src/m68/incidentRca.ts`, table `m68_incidents`).

## Lifecycle & Severity Model
- Lifecycle statuses: `DETECTED -> TRIAGED -> INVESTIGATING -> MITIGATING -> RECOVERING -> RESOLVED -> CLOSED`.
- Severities: `P0` (system-wide critical), `P1` (major outage/integrity/scientific blocker), `P2` (partial degradation/recoverable stage), `P3` (minor).
- Fields persisted: `incident_id`, `fingerprint`, `severity`, `status`, `category`, `title`, `affected_jobs`, `affected_workflows`, `affected_workers`, `affected_artifacts`, `first_observed`, `last_observed`, `occurrence_count`, `evidence[]`, `suspected_cause`, `confirmed_cause`, `mitigation`, `recovery_action`, `resolution_evidence`, `diagnosis_id`.

## Correlation Without Recurrence Suppression
- Open incidents matching `(category, job_id, worker_id, artifact_id)` correlate to avoid fragmented triage while **never suppressing recurrences**: `occurrence_count` increments, `last_observed` updates, affected IDs merge, and every new timestamped evidence entry is appended.
- Closed/resolved incidents are never mutated when a new recurrence appears; a fresh incident is opened instead.

## RBAC & Operator Actions
- `GET /api/m6/observability/incidents` lists persisted incidents and diagnoses with severity/status/category/job filters.
- `POST /api/m6/observability/incidents/:id/transition` supports operator transitions and enforces RBAC (`viewer` role receives HTTP 403).

## Live Evidence
- Exp A: `inc-1796851525386-f5a8dcde` (`P1`, `WORKER_CRASH`, `DETECTED -> RECOVERING -> RESOLVED`)
- Exp B: `inc-1796851525965-80762863` (`P1`, `FFMPEG_FAILURE`, `RESOLVED`)
- Exp E: `inc-1796851527818-39c6e8d2` (`P1`, `ARTIFACT_CORRUPTION`, `RESOLVED`)
- Exp F: `inc-1796851528283-e16358c6` (`P1`, `SCIENTIFIC_CONTRADICTION`, preserved `DETECTED` — never falsely resolved)
- Exp G: `inc-1796851542515-80bc8298` (`P2`, `FFMPEG_FAILURE`, `RESOLVED` after verified Create recovery)
