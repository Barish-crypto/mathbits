# M6.8 — Architecture Decision Record

**Date:** 2026-02-10 → **2026-12-10**  
**Decision:** Implement **M6.8 Universal Observability & Autonomous Recovery Engine** as a dedicated, cohesive, SQLite-persisted module under `C:/Project/video/server/src/m68/` wired directly into `M671UnifiedCreateService`, `M6ResourceScheduler`, `UniversalWorkflowEngine`, `UniversalArtifactRegistry`, `UniversalKnowledgeTraceabilityEngine`, `ApiRouter` (`/api/m6/observability/*`), `/create`, and `/m6`.

## Key Architectural Decisions

1. **Single Persistent Store (`reel_factory.db`):** Extend the existing SQLite database (`getDb()`) with dedicated `m68_*` tables (`m68_telemetry_events`, `m68_trace_spans`, `m68_metric_samples`, `m68_structured_logs`, `m68_incidents`, `m68_diagnoses`, `m68_recovery_runs`, `m68_worker_registry`) + bounded JSONL log rotation. Zero new database engines or paid services.
2. **Zero Duplicate Engines:** Reuse M6.1 (`M6JobControlPlane`), M6.2 (`UniversalWorkflowEngine`), M6.3 (`M6ResourceScheduler`), M6.4 (`UniversalArtifactRegistry`), M6.5 (`UniversalKnowledgeTraceabilityEngine`), M6.6 (`MultiJobAutonomousEngine`), M6.7 (`UniversalTemplateEngine`), M6.7.1 (`M671UnifiedCreateService`), `ops/workerHeartbeat.ts`, and `m6/securityGuard.ts`.
3. **Modular Design (`server/src/m68/`):**
   - `types.ts`: All strongly-typed contracts for telemetry, traces, metrics (`MEASURED`/`ESTIMATED`/`UNKNOWN`/`NOT_AVAILABLE`), structured logs, health checks, incidents, 20-class RCA, recovery policies/runs, and resource pressure protection.
   - `telemetryStore.ts`: Append-only `TelemetryEvent` store, distributed trace span manager, structured log store with secret redaction, duplicate suppression, and bounded retention/rotation.
   - `metricsCollector.ts`: Real OS CPU/RAM/disk (`fs.statfsSync` + `os` + `process`), honest GPU `NOT_AVAILABLE`, artifact storage usage, subprocess probe, and per-M4-stage production metrics collector.
   - `healthMonitor.ts`: Bounded, cached, timeout-protected health probes across all 7 M6, 11 M4, and 9 Infrastructure components separating process alive, responsiveness, dependency availability, and verified production capability.
   - `incidentRca.ts`: Full incident lifecycle (`DETECTED`→`CLOSED`, `P0`–`P3`) with recurrence preservation + deterministic 20-category evidence-based Root Cause Analysis engine (`CONFIRMED` strictly requires direct evidence).
   - `recoveryEngine.ts`: 8-precondition bounded autonomous recovery engine with exponential backoff + jitter + cooldown, checkpoint/node-level resume via M6.1/M6.2/M6.4/M6.7.1, stale-attempt rejection, and strict refusal to auto-retry scientific contradictions or mutate historical artifacts.
   - `resourceProtector.ts`: Configurable CPU/RAM/VRAM/Disk/Worker/Render/Inference thresholds integrated with M6.3 `M6ResourceScheduler`, hysteresis + cooldown admission control, concurrency throttling, low-priority checkpoint pause, and expired-lease cleanup.
   - `service.ts` & `index.ts`: Unified `M68ObservabilityRecoveryService` facade + singleton wiring into `M671UnifiedCreateService` and `/api/m6/observability/*`.
4. **Honesty First:** Never fabricate metrics (`null` value + `NOT_AVAILABLE`/`UNKNOWN`), never report recovered before post-recovery verification passes, never weaken QC or bypass scientific blockers.
