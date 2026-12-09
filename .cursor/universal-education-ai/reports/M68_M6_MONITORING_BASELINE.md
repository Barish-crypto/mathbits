# M6.8 — M6 Operating System Monitoring Baseline

**Date:** 2026-12-10  
**Audited Paths:** `server/src/m6/`, `m62/`, `m64/`, `m65/`, `m66/`, `m67/`, `m671/`

## Current M6 Observability & Recovery Inventory

1. **M6.1 Job Control Plane (`m6/jobControlPlane.ts`):** Persists jobs and append-only audit events (`audit_events.jsonl`), plus file locks. Does **not** propagate `trace_id`/`span_id`/`correlation_id` or structured `TelemetryEvent` records.
2. **M6.2 Workflow Engine (`m62/workflowEngine.ts`):** Persists workflow execution records, node states, checkpoints, and node events in SQLite. Tracks node start/end, but does **not** separate queue wait from execution duration in a unified distributed trace model or trigger automated incident/RCA/recovery workflows.
3. **M6.3 Resource Scheduler (`m6/resourceScheduler.ts`):** Measures live `os.cpus().length`, `os.totalmem()`, `os.freemem()`, `process.memoryUsage().rss`, and reports `gpuAvailable: false`. Has basic `minFreeRamMb` backpressure, but lacks disk capacity monitoring, CPU utilization sampling, hysteresis/cooldown admission control, and expired-lease reaping.
4. **M6.4 Artifact Registry (`m64/universalArtifactRegistry.ts`):** Strong SHA256 physical verification, magic-byte MIME detection, dependency DAG, and stale-downstream impact calculation. Does **not** automatically emit corruption incidents or trigger safe artifact regeneration recovery runs.
5. **M6.5 Knowledge Traceability (`m65/traceabilityEngine.ts`):** Tracks 18 entity types, contradictions, and scientific blockers. Needs direct health probing and incident recording when contradictions block production.
6. **M6.6 Multi-Job & M6.7 Templates:** Persisted in SQLite; exposed individually on `/m6`, not integrated into a unified M6.8 SRE health/incident/recovery view.
7. **Existing `m6/observability.ts` & `m6/recoveryEngine.ts`:** Minimal JSONL logger and startup stale-lock sweep only — no SQLite-indexed log search, no incident state machine, no evidence-based RCA, no exponential-backoff bounded recovery with post-recovery verification.
